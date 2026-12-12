'use client'

import { useEffect, useState } from 'react'
import { History } from 'lucide-react'
import { DashboardShell } from '@/components/biosign/dashboard-shell'
import {
  apiFetch,
  type AttendanceAuditItem,
  type ClassItem,
  type HeadcountAuditItem,
  type SessionItem,
} from '@/lib/api'

export default function AuditPage() {
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null)
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(
    null,
  )
  const [decisionAudit, setDecisionAudit] = useState<AttendanceAuditItem[]>([])
  const [headcountAudit, setHeadcountAudit] = useState<HeadcountAuditItem[]>(
    [],
  )
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function loadAudit(classId: number, sessionId: number) {
    setLoading(true)
    try {
      const [decisions, headcounts] = await Promise.all([
        apiFetch<AttendanceAuditItem[]>(
          `/api/classes/${classId}/sessions/${sessionId}/attendance/audit`,
        ),
        apiFetch<HeadcountAuditItem[]>(
          `/api/classes/${classId}/sessions/${sessionId}/headcount/history`,
        ),
      ])
      setDecisionAudit(decisions)
      setHeadcountAudit(headcounts)
      setError('')
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load audit logs.',
      )
    } finally {
      setLoading(false)
    }
  }

  async function loadSessionsForClass(classId: number) {
    try {
      const list = await apiFetch<SessionItem[]>(
        `/api/classes/${classId}/sessions`,
      )
      setSessions(list)
      if (list.length > 0) {
        setSelectedSessionId(list[0].id)
        await loadAudit(classId, list[0].id)
      } else {
        setSelectedSessionId(null)
        setDecisionAudit([])
        setHeadcountAudit([])
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load sessions.',
      )
    }
  }

  useEffect(() => {
    apiFetch<ClassItem[]>('/api/classes')
      .then((list) => {
        setClasses(list)
        if (list.length > 0) {
          setSelectedClassId(list[0].id)
          loadSessionsForClass(list[0].id)
        }
      })
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : 'Unable to load classes.',
        )
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <DashboardShell>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-wider text-primary uppercase">
              Compliance &amp; Logs
            </p>
            <h2 className="text-xl font-bold">Audit History</h2>
            <p className="text-sm text-muted-foreground">
              Append-only log of attendance finalization decisions and teacher
              headcount confirmations.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <select
              aria-label="Select class"
              value={selectedClassId ?? ''}
              onChange={(e) => {
                const cid = Number(e.target.value)
                setSelectedClassId(cid)
                loadSessionsForClass(cid)
              }}
              className="h-11 rounded-xl border border-input bg-background px-3 text-sm font-medium outline-none focus:border-ring"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Select session"
              value={selectedSessionId ?? ''}
              disabled={sessions.length === 0}
              onChange={(e) => {
                const sid = Number(e.target.value)
                setSelectedSessionId(sid)
                if (selectedClassId) loadAudit(selectedClassId, sid)
              }}
              className="h-11 rounded-xl border border-input bg-background px-3 text-sm font-medium outline-none focus:border-ring disabled:opacity-50"
            >
              {sessions.length === 0 ? (
                <option value="">No sessions</option>
              ) : (
                sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    Code {s.code} ({s.status}) —{' '}
                    {new Date(s.created_at).toLocaleDateString()}
                  </option>
                ))
              )}
            </select>
          </div>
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

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading audit logs…</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
            <div className="mb-3 flex items-center gap-2">
              <History className="size-4 text-primary" aria-hidden="true" />
              <h3 className="font-bold">Attendance Decision Audit</h3>
            </div>
            {decisionAudit.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No attendance decisions recorded for this session.
              </p>
            ) : (
              <div className="space-y-2.5 text-sm">
                {decisionAudit.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl border border-border bg-muted/30 p-3"
                  >
                    <p className="font-semibold">
                      {a.student_name} ({a.roll_number})
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {a.previous_status || 'Not finalized'} →{' '}
                      <span className="font-semibold text-foreground">
                        {a.new_status}
                      </span>
                    </p>
                    <p className="mt-1 text-xs">
                      Reason: {a.reason || 'Standard finalization'}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      By {a.teacher} · {new Date(a.changed_at).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
            <div className="mb-3 flex items-center gap-2">
              <History className="size-4 text-primary" aria-hidden="true" />
              <h3 className="font-bold">Headcount Confirmation Audit</h3>
            </div>
            {headcountAudit.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No headcount confirmations recorded for this session.
              </p>
            ) : (
              <div className="space-y-2.5 text-sm">
                {headcountAudit.map((h, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-border bg-muted/30 p-3"
                  >
                    <p className="font-semibold">
                      {h.previous_count ?? 'Unset'} → {h.confirmed_count}
                    </p>
                    <p className="mt-1 text-xs">{h.reason}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {new Date(h.recorded_at).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </DashboardShell>
  )
}
