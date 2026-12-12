'use client'

import { useEffect, useState } from 'react'
import { Archive, RefreshCw } from 'lucide-react'
import { DashboardShell } from '@/components/biosign/dashboard-shell'
import { SessionAttendanceCard } from '@/components/biosign/session-attendance-panel'
import {
  apiFetch,
  type ClassItem,
  type SessionItem,
  type VisibilityEvent,
} from '@/lib/api'

export default function ArchivesPage() {
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null)
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [visibility, setVisibility] = useState<VisibilityEvent[]>([])
  const [error, setError] = useState('')

  async function load(classId: number) {
    try {
      const [sessionList, events] = await Promise.all([
        apiFetch<SessionItem[]>(`/api/classes/${classId}/sessions`),
        apiFetch<VisibilityEvent[]>(`/api/classes/${classId}/visibility`),
      ])
      setSessions(sessionList)
      setVisibility(events)
      setError('')
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load archived sessions.',
      )
    }
  }

  useEffect(() => {
    apiFetch<ClassItem[]>('/api/classes')
      .then((list) => {
        setClasses(list)
        if (list.length > 0) {
          setSelectedClassId(list[0].id)
          load(list[0].id)
        }
      })
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : 'Unable to load classes.',
        )
      })
  }, [])

  const archivedMap = new Map(
    visibility.map((v) => [v.session_id, v.archived]),
  )
  const archivedSessions = sessions.filter((s) => archivedMap.get(s.id))

  return (
    <DashboardShell>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-wider text-primary uppercase">
              Archive Management
            </p>
            <h2 className="text-xl font-bold">Archived Sessions</h2>
            <p className="text-sm text-muted-foreground">
              Archived sessions stay preserved for audit and reporting, and can
              be restored at any time.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Select class"
              value={selectedClassId ?? ''}
              onChange={(e) => {
                const id = Number(e.target.value)
                setSelectedClassId(id)
                load(id)
              }}
              className="h-11 rounded-xl border border-input bg-background px-3 text-sm font-medium outline-none focus:border-ring"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {selectedClassId && (
              <button
                type="button"
                onClick={() => load(selectedClassId)}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-sm font-semibold hover:bg-accent"
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                Refresh
              </button>
            )}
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

      {visibility.length > 0 && (
        <details className="rounded-2xl border border-border bg-card p-4 text-xs shadow-soft">
          <summary className="cursor-pointer font-bold text-primary">
            Session archive audit history ({visibility.length})
          </summary>
          <div className="mt-3 max-h-48 space-y-1.5 overflow-y-auto">
            {visibility.map((v, i) => (
              <p key={i} className="border-b border-border pb-1">
                Session #{v.session_id} ·{' '}
                <strong>{v.archived ? 'Archived' : 'Restored'}</strong> ·{' '}
                {v.teacher} · {new Date(v.changed_at).toLocaleString()} ·{' '}
                {v.reason}
              </p>
            ))}
          </div>
        </details>
      )}

      {archivedSessions.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground shadow-soft">
          <Archive className="mx-auto mb-2 size-6 text-primary" aria-hidden="true" />
          No archived sessions for this classroom.
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {archivedSessions.map((s) => (
            <SessionAttendanceCard
              key={s.id}
              classId={selectedClassId!}
              session={s}
              isArchived
              onSessionUpdated={() => load(selectedClassId!)}
            />
          ))}
        </div>
      )}
    </DashboardShell>
  )
}
