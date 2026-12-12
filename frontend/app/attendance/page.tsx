'use client'

import { PhotoCapture } from '@/components/biosign/photo-capture'
import { useEffect, useState } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import { DashboardShell } from '@/components/biosign/dashboard-shell'
import { SessionAttendanceCard } from '@/components/biosign/session-attendance-panel'
import {
  apiFetch,
  getCurrentPosition,
  type ClassItem,
  type SessionItem,
  type VisibilityEvent,
} from '@/lib/api'

export default function AttendancePage() {
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null)
  const [focusSessionId, setFocusSessionId] = useState<number | null>(null)
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [visibility, setVisibility] = useState<VisibilityEvent[]>([])
  const [sessionDate, setSessionDate] = useState('')
  const [sessionMode, setSessionMode] = useState<'recent' | 'all'>('recent')
  const [showSetup, setShowSetup] = useState(false)

  const [classPhoto, setClassPhoto] = useState<File | null>(null)
  const [duration, setDuration] = useState('5')
  const [radius, setRadius] = useState('300')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function loadSessions(classId: number) {
    try {
      const [data, events] = await Promise.all([
        apiFetch<SessionItem[]>(`/api/classes/${classId}/sessions`),
        apiFetch<VisibilityEvent[]>(`/api/classes/${classId}/visibility`),
      ])
      setSessions(data)
      setVisibility(events)
      setError('')
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load sessions.',
      )
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('action') === 'start') setShowSetup(true)
    const paramClass = Number(params.get('classId') || 0)
    const paramSession = Number(params.get('sessionId') || 0)
    if (paramSession) setFocusSessionId(paramSession)

    apiFetch<ClassItem[]>('/api/classes')
      .then((list) => {
        setClasses(list)
        if (list.length > 0) {
          const initial =
            list.find((c) => c.id === paramClass)?.id ?? list[0].id
          setSelectedClassId(initial)
          loadSessions(initial)
        }
      })
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : 'Unable to load classes.',
        )
      })
  }, [])

  async function handleStartSession(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!selectedClassId) return
    if (!classPhoto) {
      setError('Select a classroom photograph first.')
      return
    }
    const formEl = e.currentTarget
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const position = await getCurrentPosition()
      const form = new FormData()
      form.append('image', classPhoto)
      form.append('duration_minutes', duration)
      form.append('radius_m', radius)
      form.append('latitude', String(position.coords.latitude))
      form.append('longitude', String(position.coords.longitude))
      form.append('location_accuracy_m', String(position.coords.accuracy))

      const result = await apiFetch<SessionItem>(
        `/api/classes/${selectedClassId}/sessions`,
        { method: 'POST', body: form },
      )
      setSessionMode('recent')
      setSessionDate('')
      setNotice(
        `Session ${result.code} created. Face count: ${result.face_count}.`,
      )
      setClassPhoto(null)
      setShowSetup(false)
      formEl.reset()
      await loadSessions(selectedClassId)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not create session.',
      )
    } finally {
      setBusy(false)
    }
  }

  const archivedMap = new Map(
    visibility.map((v) => [v.session_id, v.archived]),
  )
  const visibleSessions = sessions
    .filter((s) => !archivedMap.get(s.id))
    .filter((s) => {
      if (!sessionDate) return true
      const dt = new Date(s.created_at)
      const localDate = new Date(
        dt.getTime() - dt.getTimezoneOffset() * 60000,
      )
        .toISOString()
        .slice(0, 10)
      return localDate === sessionDate
    })
  const displayedSessions =
    sessionDate || sessionMode === 'all' || focusSessionId
      ? visibleSessions
      : visibleSessions.slice(0, 3)

  return (
    <DashboardShell>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-wider text-primary uppercase">
              Attendance Sessions
            </p>
            <h2 className="text-xl font-bold">Session Setup &amp; Review</h2>
            <p className="text-sm text-muted-foreground">
              Upload a classroom photograph, generate QR/code, reconcile
              headcounts, and finalize attendance.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Select class"
              value={selectedClassId ?? ''}
              onChange={(e) => {
                const id = Number(e.target.value)
                setSelectedClassId(id)
                setFocusSessionId(null)
                loadSessions(id)
              }}
              className="h-11 rounded-xl border border-input bg-background px-3 text-sm font-medium outline-none focus:border-ring"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!selectedClassId}
              onClick={() => setShowSetup((v) => !v)}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-soft transition hover:opacity-90 disabled:opacity-50"
            >
              <Plus className="size-4" aria-hidden="true" />
              {showSetup ? 'Cancel' : 'New session'}
            </button>
            {selectedClassId && (
              <button
                type="button"
                onClick={() => loadSessions(selectedClassId)}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-sm font-semibold hover:bg-accent"
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                Refresh
              </button>
            )}
          </div>
        </div>

        {showSetup && selectedClassId && (
          <form
            onSubmit={handleStartSession}
            className="mt-5 grid gap-4 border-t border-border pt-5 sm:grid-cols-3"
          >
            <div className="flex flex-col gap-1.5 text-xs font-semibold">
              Classroom photograph
              <PhotoCapture value={classPhoto} onChange={setClassPhoto} />
            </div>
            <label className="flex flex-col gap-1.5 text-xs font-semibold">
              Code validity
              <select
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="h-10 rounded-xl border border-input bg-background px-3 text-sm font-normal outline-none focus:border-ring"
              >
                <option value="2">2 minutes</option>
                <option value="5">5 minutes</option>
                <option value="10">10 minutes</option>
                <option value="15">15 minutes</option>
                <option value="30">30 minutes</option>
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-semibold">
              Allowed radius
              <select
                value={radius}
                onChange={(e) => setRadius(e.target.value)}
                className="h-10 rounded-xl border border-input bg-background px-3 text-sm font-normal outline-none focus:border-ring"
              >
                <option value="300">300 metres</option>
                <option value="400">400 metres</option>
                <option value="500">500 metres</option>
                <option value="600">600 metres</option>
              </select>
            </label>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition hover:opacity-90 disabled:opacity-60"
              >
                {busy
                  ? 'Detecting faces and generating code…'
                  : 'Generate attendance code'}
              </button>
              <p className="mt-2 text-xs text-muted-foreground">
                Location permission is required. Indoor GPS accuracy may exceed
                the chosen radius.
              </p>
            </div>
          </form>
        )}
      </section>

      {selectedClassId && sessions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            Filter by date
            <input
              type="date"
              value={sessionDate}
              onChange={(e) => {
                setSessionDate(e.target.value)
                setFocusSessionId(null)
              }}
              className="h-9 rounded-xl border border-input bg-card px-3 text-xs font-normal text-foreground outline-none focus:border-ring"
            />
          </label>
          {sessionDate && (
            <button
              type="button"
              onClick={() => setSessionDate('')}
              className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-semibold hover:bg-accent"
            >
              Clear date
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSessionDate('')
              setFocusSessionId(null)
              setSessionMode((m) => (m === 'all' ? 'recent' : 'all'))
            }}
            className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-semibold hover:bg-accent"
          >
            {sessionMode === 'all' ? 'Show latest 3' : `View all (${visibleSessions.length})`}
          </button>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-2xl bg-tint-3 px-4 py-3 text-sm font-medium text-present"
        >
          {notice}
        </p>
      )}

      {classes.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground shadow-soft">
          No classes found. Create a class first to start an attendance session.
        </div>
      ) : displayedSessions.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground shadow-soft">
          No visible sessions match this filter.
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {displayedSessions.map((s) => (
            <SessionAttendanceCard
              key={s.id}
              classId={selectedClassId!}
              session={s}
              defaultOpen={focusSessionId === s.id}
              onSessionUpdated={() => loadSessions(selectedClassId!)}
            />
          ))}
        </div>
      )}
    </DashboardShell>
  )
}
