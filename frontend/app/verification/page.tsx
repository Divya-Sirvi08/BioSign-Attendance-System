'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Check, Copy, ExternalLink, ScanFace } from 'lucide-react'
import { DashboardShell } from '@/components/biosign/dashboard-shell'
import { apiFetch, type ClassItem, type SessionItem } from '@/lib/api'

type ActiveSessionInfo = {
  classId: number
  className: string
  session: SessionItem
}

export default function VerificationPage() {
  const [activeSessions, setActiveSessions] = useState<ActiveSessionInfo[]>([])
  const [copiedCode, setCopiedCode] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const classes = await apiFetch<ClassItem[]>('/api/classes')
        const perClass = await Promise.all(
          classes.map(async (cls) => ({
            cls,
            sessions: await apiFetch<SessionItem[]>(
              `/api/classes/${cls.id}/sessions`,
            ),
          })),
        )
        const activeList: ActiveSessionInfo[] = []
        for (const { cls, sessions } of perClass) {
          for (const session of sessions) {
            if (session.status === 'active') {
              activeList.push({ classId: cls.id, className: cls.name, session })
            }
          }
        }
        if (active) setActiveSessions(activeList)
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load active verification sessions.',
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [])

  function copyCode(code: string) {
    navigator.clipboard?.writeText(code).catch(() => {})
    setCopiedCode(code)
    setTimeout(() => setCopiedCode(''), 2000)
  }

  return (
    <DashboardShell>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-wider text-primary uppercase">
              Face &amp; Gesture Verification
            </p>
            <h2 className="text-xl font-bold">Student Verification Portal</h2>
            <p className="text-sm text-muted-foreground">
              Students verify location, face similarity, and their registered
              hand gesture using an active 6-digit code.
            </p>
          </div>
          <Link
            href="/student"
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition hover:opacity-90"
          >
            <ScanFace className="size-4" aria-hidden="true" />
            Open Student Portal
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {error && (
        <p
          role="alert"
          className="rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
        <h3 className="mb-3 font-bold">Active Session Codes</h3>
        {loading ? (
          <p className="text-sm text-muted-foreground">Checking sessions…</p>
        ) : activeSessions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No active sessions right now. Start one from{' '}
            <Link href="/attendance" className="font-semibold text-primary underline">
              Attendance
            </Link>
            .
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {activeSessions.map(({ classId, className, session }) => (
              <div
                key={session.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 p-4"
              >
                <div>
                  <p className="font-bold">{className}</p>
                  <p className="font-mono text-lg font-bold text-primary">
                    {session.code}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Expires {new Date(session.expires_at).toLocaleTimeString()} ·{' '}
                    {session.radius_m} m
                  </p>
                </div>
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => copyCode(session.code)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold hover:bg-accent"
                  >
                    {copiedCode === session.code ? (
                      <>
                        <Check className="size-3.5 text-present" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="size-3.5" aria-hidden="true" />
                        Copy code
                      </>
                    )}
                  </button>
                  <Link
                    href={`/attendance?classId=${classId}&sessionId=${session.id}`}
                    className="text-center text-xs font-medium text-primary hover:underline"
                  >
                    Manage session
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </DashboardShell>
  )
}
