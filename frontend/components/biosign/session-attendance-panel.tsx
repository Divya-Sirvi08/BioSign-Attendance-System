'use client'

import { useEffect, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  Camera,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  MapPin,
  QrCode,
  RefreshCw,
  Square,
  Users,
} from 'lucide-react'
import {
  API_BASE,
  apiFetch,
  getAuthSession,
  mediaUrl,
  type AttendanceAuditItem,
  type AttendanceRow,
  type HeadcountAuditItem,
  type SessionItem,
  type WorkflowState,
} from '@/lib/api'

export function SessionAttendanceCard({
  classId,
  session,
  isArchived = false,
  defaultOpen = false,
  onSessionUpdated,
}: {
  classId: number
  session: SessionItem
  isArchived?: boolean
  defaultOpen?: boolean
  onSessionUpdated: () => Promise<void> | void
}) {
  const [open, setOpen] = useState(defaultOpen)
  const [rows, setRows] = useState<AttendanceRow[]>([])
  const [workflow, setWorkflow] = useState<WorkflowState | null>(null)
  const [audit, setAudit] = useState<AttendanceAuditItem[]>([])
  const [showAudit, setShowAudit] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reasons, setReasons] = useState<Record<number, string>>({})
  const [reasonFor, setReasonFor] = useState<number | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const [qrUrl, setQrUrl] = useState('')
  const [qrLoading, setQrLoading] = useState(false)

  const [headcountOpen, setHeadcountOpen] = useState(false)
  const [headcountVal, setHeadcountVal] = useState(
    session.confirmed_count !== null && session.confirmed_count !== undefined
      ? String(session.confirmed_count)
      : '',
  )
  const [headcountReason, setHeadcountReason] = useState('')
  const [headcountHistory, setHeadcountHistory] = useState<
    HeadcountAuditItem[] | null
  >(null)
  const [savingHeadcount, setSavingHeadcount] = useState(false)
  const [closing, setClosing] = useState(false)
  const [archiving, setArchiving] = useState(false)

  const endpoint = `/api/classes/${classId}/sessions/${session.id}/attendance`
  const estimatedCount =
    session.estimated_headcount ??
    Math.max(session.face_count || 0, session.person_count || 0)
  const isLocked =
    isArchived ||
    workflow?.archived ||
    session.status === 'finalized' ||
    workflow?.status === 'finalized'

  useEffect(() => {
    return () => {
      if (qrUrl) URL.revokeObjectURL(qrUrl)
    }
  }, [qrUrl])

  async function loadWorkflow() {
    try {
      const wf = await apiFetch<WorkflowState>(`${endpoint}/workflow`)
      setWorkflow(wf)
    } catch {
      // Ignore if workflow endpoint isn't available yet
    }
  }

  async function loadAttendance() {
    const data = await apiFetch<AttendanceRow[]>(endpoint)
    setRows(data)
    setLastUpdated(new Date())
    await loadWorkflow()
  }

  async function loadAudit() {
    const data = await apiFetch<AttendanceAuditItem[]>(`${endpoint}/audit`)
    setAudit(data)
  }

  useEffect(() => {
    if (!open) return
    let active = true

    async function refresh() {
      try {
        const [data, wf] = await Promise.all([
          apiFetch<AttendanceRow[]>(endpoint),
          apiFetch<WorkflowState>(`${endpoint}/workflow`).catch(() => null),
        ])
        if (!active) return
        setRows(data)
        if (wf) setWorkflow(wf)
        setLastUpdated(new Date())
        setError('')
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Unable to load attendance',
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    setLoading(true)
    refresh()
    const timer = setInterval(refresh, 10000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [open, endpoint])

  async function decide(row: AttendanceRow, status: 'present' | 'absent') {
    const reason = (reasons[row.student_id] || '').trim()
    const requiresReason =
      row.final_status !== 'not_finalized' ||
      (status === 'absent' && row.status === 'submitted') ||
      (status === 'present' && row.status !== 'submitted')

    if (requiresReason && reason.length < 5) {
      setReasonFor(row.student_id)
      setError(
        'Enter a reason of at least 5 characters for this exception or correction.',
      )
      return
    }

    if (
      !window.confirm(
        `Mark ${row.name} (${row.roll_number}) ${status.toUpperCase()}? This will be recorded in the audit log.`,
      )
    ) {
      return
    }

    setBusyId(row.student_id)
    setError('')
    setNotice('')
    try {
      await apiFetch(`${endpoint}/decision`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: row.student_id,
          final_status: status,
          reason,
        }),
      })
      await loadAttendance()
      if (showAudit) await loadAudit()
      setReasons((prev) => ({ ...prev, [row.student_id]: '' }))
      setReasonFor(null)
      setNotice(`${row.name} marked ${status}. Audit history updated.`)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not save attendance.',
      )
    } finally {
      setBusyId(null)
    }
  }

  async function handleBulkFinalize() {
    if (
      !window.confirm(
        'Finalize all pending verified submissions as Present?',
      )
    ) {
      return
    }
    setBusyId(-1)
    setError('')
    setNotice('')
    try {
      const res = await apiFetch<{ count: number }>(`${endpoint}/bulk`, {
        method: 'POST',
      })
      await loadAttendance()
      if (showAudit) await loadAudit()
      setNotice(`${res.count} submissions finalized as present.`)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to bulk finalize.',
      )
    } finally {
      setBusyId(null)
    }
  }

  async function handleWorkflowAction(
    action: 'close' | 'absent' | 'finalize' | 'reopen',
  ) {
    let reason = ''
    if (
      action === 'reopen' ||
      (action === 'finalize' && workflow?.difference)
    ) {
      reason =
        window.prompt('Enter justification (minimum 5 characters)') || ''
      if (reason.trim().length < 5) return
    }
    if (!window.confirm(`Confirm ${action}?`)) return
    setBusyId(-1)
    setError('')
    setNotice('')
    try {
      const next = await apiFetch<WorkflowState>(
        `${endpoint}/workflow/${action}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason }),
        },
      )
      setWorkflow(next)
      await loadAttendance()
      await onSessionUpdated()
      setNotice(`Session updated (${action}).`)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Unable to ${action} session.`,
      )
    } finally {
      setBusyId(null)
    }
  }

  async function toggleAudit() {
    if (showAudit) {
      setShowAudit(false)
      return
    }
    try {
      await loadAudit()
      setShowAudit(true)
      setError('')
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load audit history.',
      )
    }
  }

  async function handleToggleQR() {
    if (qrUrl) {
      URL.revokeObjectURL(qrUrl)
      setQrUrl('')
      return
    }
    setQrLoading(true)
    setError('')
    try {
      const { token } = getAuthSession()
      const res = await fetch(
        `${API_BASE}/api/classes/${classId}/sessions/${session.id}/qr`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        },
      )
      if (!res.ok) throw new Error('QR code unavailable')
      const blob = await res.blob()
      setQrUrl(URL.createObjectURL(blob))
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load QR code.',
      )
    } finally {
      setQrLoading(false)
    }
  }

  async function handleArchiveToggle(targetArchived: boolean) {
    const reason = window.prompt(
      targetArchived
        ? 'Reason for archiving session from active view'
        : 'Reason for restoring session',
    )
    if (!reason?.trim()) return
    setArchiving(true)
    setError('')
    try {
      await apiFetch(
        `/api/classes/${classId}/sessions/${session.id}/visibility`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            archived: targetArchived,
            reason: reason.trim(),
          }),
        },
      )
      await onSessionUpdated()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update session visibility.',
      )
    } finally {
      setArchiving(false)
    }
  }

  async function saveHeadcount() {
    const count = Number(
      headcountVal !== ''
        ? headcountVal
        : (session.confirmed_count ?? estimatedCount),
    )
    const reason =
      headcountReason.trim() || 'Teacher visually verified classroom headcount'
    setSavingHeadcount(true)
    setError('')
    setNotice('')
    try {
      await apiFetch(`/api/classes/${classId}/sessions/${session.id}/headcount`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count, reason }),
      })
      setNotice('Teacher headcount saved with audit record.')
      await loadWorkflow()
      await onSessionUpdated()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save headcount.',
      )
    } finally {
      setSavingHeadcount(false)
    }
  }

  async function fetchHeadcountHistory() {
    try {
      const records = await apiFetch<HeadcountAuditItem[]>(
        `/api/classes/${classId}/sessions/${session.id}/headcount/history`,
      )
      setHeadcountHistory(records)
      setError('')
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load headcount history.',
      )
    }
  }

  async function handleCloseSession() {
    setClosing(true)
    setError('')
    try {
      await apiFetch(`/api/classes/${classId}/sessions/${session.id}/close`, {
        method: 'POST',
      })
      await loadWorkflow()
      await onSessionUpdated()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to close session.',
      )
    } finally {
      setClosing(false)
    }
  }

  const submitted = rows.filter((r) => r.status === 'submitted').length
  const present = rows.filter((r) => r.final_status === 'present').length
  const absent = rows.filter((r) => r.final_status === 'absent').length
  const pending = rows.length - present - absent
  const filteredRows = rows.filter((r) => {
    const matchesQuery = `${r.name} ${r.roll_number}`
      .toLowerCase()
      .includes(query.toLowerCase())
    const matchesStatus =
      statusFilter === 'all' ||
      r.status === statusFilter ||
      r.final_status === statusFilter
    return matchesQuery && matchesStatus
  })

  return (
    <article className="rounded-2xl border border-border bg-card p-5 shadow-soft">
      <div className="grid gap-5 md:grid-cols-[260px_1fr]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={mediaUrl(session.annotated_image_url || session.image_url)}
          alt="Classroom photograph with detection boxes"
          className="h-52 w-full rounded-xl border border-border bg-muted object-contain"
        />

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-xl font-bold text-primary">
                Code: {session.code}
              </span>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                  session.status === 'active'
                    ? 'bg-tint-3 text-present'
                    : session.status === 'finalized'
                      ? 'bg-tint-1 text-primary'
                      : session.status === 'closed'
                        ? 'bg-muted text-muted-foreground'
                        : 'bg-tint-2 text-secondary'
                }`}
              >
                {session.status}
              </span>
              <span className="text-xs text-muted-foreground">
                {new Date(session.created_at).toLocaleString()}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {session.status === 'active' && (
                <button
                  type="button"
                  disabled={closing}
                  onClick={handleCloseSession}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive transition hover:bg-destructive/15 disabled:opacity-60"
                >
                  <Square className="size-3.5" aria-hidden="true" />
                  {closing ? 'Closing…' : 'Close session'}
                </button>
              )}
              <button
                type="button"
                disabled={archiving || (session.status === 'active' && !isArchived)}
                onClick={() => handleArchiveToggle(!isArchived)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground transition hover:bg-accent disabled:opacity-50"
              >
                {isArchived ? (
                  <>
                    <ArchiveRestore className="size-3.5" aria-hidden="true" />
                    Restore
                  </>
                ) : (
                  <>
                    <Archive className="size-3.5" aria-hidden="true" />
                    Archive
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
            <p className="flex items-center gap-2">
              <Camera className="size-4 text-primary" aria-hidden="true" />
              {session.face_count} faces ·{' '}
              {session.person_count === null || session.person_count === undefined
                ? 'Bodies N/A'
                : `${session.person_count} people`}
            </p>
            <p className="flex items-center gap-2 font-semibold text-foreground">
              <Users className="size-4 text-primary" aria-hidden="true" />
              Estimated headcount: {estimatedCount}
            </p>
            <p className="flex items-center gap-2">
              <Clock className="size-4 text-primary" aria-hidden="true" />
              Expires: {new Date(session.expires_at).toLocaleString()}
            </p>
            <p className="flex items-center gap-2">
              <MapPin className="size-4 text-primary" aria-hidden="true" />
              Radius: {session.radius_m} m
            </p>
          </div>

          <p className="rounded-xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            Detector: {session.detection_method || 'Original Phase 2'}. Green
            boxes = faces; blue = people. These counts must not be added
            together.
          </p>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-soft transition hover:opacity-90"
            >
              <ClipboardList className="size-4" aria-hidden="true" />
              {open ? 'Hide attendance' : 'Manage attendance'}
            </button>
            <button
              type="button"
              onClick={handleToggleQR}
              disabled={qrLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground transition hover:bg-accent"
            >
              <QrCode className="size-3.5 text-primary" aria-hidden="true" />
              {qrLoading ? 'Loading QR…' : qrUrl ? 'Hide QR' : 'Show QR code'}
            </button>
            <button
              type="button"
              onClick={() => setHeadcountOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-muted/50 px-3.5 py-2 text-xs font-semibold text-foreground transition hover:bg-accent"
            >
              Headcount confirmation
              {headcountOpen ? (
                <ChevronUp className="size-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="size-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          {qrUrl && (
            <div className="mt-2 flex flex-wrap items-center gap-4 rounded-xl border border-border bg-muted/30 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrUrl}
                alt={`QR code for session ${session.code}`}
                className="size-28 rounded-lg bg-white p-1.5"
              />
              <p className="text-xs text-muted-foreground">
                Scan with a QR reader to view code{' '}
                <strong className="font-mono text-foreground">
                  {session.code}
                </strong>
                , then enter it in the student portal.
              </p>
            </div>
          )}
        </div>
      </div>

      {headcountOpen && (
        <div className="mt-4 rounded-xl border border-border bg-muted/30 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-xs font-semibold">
              Teacher-confirmed headcount
              <input
                type="number"
                min={0}
                max={500}
                disabled={isLocked}
                value={headcountVal}
                placeholder="Enter actual count"
                onChange={(e) => setHeadcountVal(e.target.value)}
                className="h-10 rounded-xl border border-input bg-card px-3 text-sm font-normal outline-none focus:border-ring disabled:opacity-60"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-semibold">
              Reason for confirmation / correction
              <input
                disabled={isLocked}
                value={headcountReason}
                placeholder="e.g. Visually verified in classroom"
                onChange={(e) => setHeadcountReason(e.target.value)}
                className="h-10 rounded-xl border border-input bg-card px-3 text-sm font-normal outline-none focus:border-ring disabled:opacity-60"
              />
            </label>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={savingHeadcount || isLocked}
              onClick={saveHeadcount}
              className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
            >
              {savingHeadcount ? 'Saving…' : 'Save confirmed count'}
            </button>
            <button
              type="button"
              onClick={fetchHeadcountHistory}
              className="rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground transition hover:bg-accent"
            >
              View headcount history
            </button>
            {session.confirmed_count !== null &&
              session.confirmed_count !== undefined && (
                <span className="text-xs font-semibold text-primary">
                  Confirmed: {session.confirmed_count}
                </span>
              )}
          </div>
          {headcountHistory && (
            <div className="mt-3 max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-border bg-card p-3 text-xs">
              {headcountHistory.length === 0 ? (
                <p className="text-muted-foreground">No confirmations yet.</p>
              ) : (
                headcountHistory.map((item, idx) => (
                  <p key={idx}>
                    <span className="font-medium">
                      {new Date(item.recorded_at).toLocaleString()}
                    </span>
                    : {item.previous_count ?? 'Unset'} → {item.confirmed_count}{' '}
                    ({item.reason})
                  </p>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {open && (
        <div className="mt-5 border-t border-border pt-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold">Session Attendance &amp; Workflow</h3>
              <p className="text-xs text-muted-foreground">
                Auto-refresh every 10 seconds
                {lastUpdated
                  ? ` · Last updated ${lastUpdated.toLocaleTimeString()}`
                  : ''}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={toggleAudit}
                className="rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold hover:bg-accent"
              >
                {showAudit ? 'Hide decision history' : 'View decision history'}
              </button>
              <button
                type="button"
                onClick={() =>
                  loadAttendance().catch((err) =>
                    setError(
                      err instanceof Error ? err.message : 'Refresh failed',
                    ),
                  )
                }
                className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold hover:bg-accent"
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Refresh
              </button>
            </div>
          </div>

          <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted/30 p-3">
            <button
              type="button"
              disabled={
                isLocked ||
                busyId !== null ||
                !rows.some(
                  (r) =>
                    r.status === 'submitted' &&
                    r.final_status === 'not_finalized',
                )
              }
              onClick={handleBulkFinalize}
              className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              Finalize All Present
            </button>
            {workflow && (
              <>
                <button
                  type="button"
                  disabled={
                    busyId !== null ||
                    workflow.archived ||
                    workflow.status !== 'active'
                  }
                  onClick={() => handleWorkflowAction('close')}
                  className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold hover:bg-accent disabled:opacity-50"
                >
                  End submissions
                </button>
                <button
                  type="button"
                  disabled={
                    busyId !== null ||
                    workflow.archived ||
                    ['active', 'finalized'].includes(workflow.status)
                  }
                  onClick={() => handleWorkflowAction('absent')}
                  className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold hover:bg-accent disabled:opacity-50"
                >
                  Mark remaining absent
                </button>
                <button
                  type="button"
                  disabled={
                    busyId !== null ||
                    workflow.archived ||
                    ['active', 'finalized'].includes(workflow.status) ||
                    pending > 0 ||
                    workflow.confirmed === null
                  }
                  onClick={() => handleWorkflowAction('finalize')}
                  className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  Finalize session
                </button>
                {workflow.status === 'finalized' && (
                  <button
                    type="button"
                    disabled={workflow.archived || busyId !== null}
                    onClick={() => handleWorkflowAction('reopen')}
                    className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold hover:bg-accent disabled:opacity-50"
                  >
                    Reopen session
                  </button>
                )}
              </>
            )}

            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or roll no."
              className="ml-auto h-8 min-w-40 rounded-lg border border-input bg-card px-2.5 text-xs outline-none focus:border-ring"
            />
            <select
              aria-label="Filter status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 rounded-lg border border-input bg-card px-2 text-xs outline-none focus:border-ring"
            >
              {[
                'all',
                'submitted',
                'not_submitted',
                'present',
                'absent',
                'not_finalized',
              ].map((v) => (
                <option key={v} value={v}>
                  {v.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </div>

          {loading && (
            <p className="mb-3 text-sm text-muted-foreground">
              Loading attendance…
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="mb-3 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {error}
            </p>
          )}
          {notice && (
            <p
              role="status"
              className="mb-3 rounded-xl bg-tint-3 px-3 py-2 text-xs font-medium text-present"
            >
              {notice}
            </p>
          )}

          <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {[
              ['Roster', rows.length],
              ['Submitted', submitted],
              ['Present', present],
              ['Absent', absent],
              ['Not finalized', pending],
            ].map(([label, val]) => (
              <div
                key={String(label)}
                className="rounded-xl border border-border bg-muted/30 px-3 py-2.5"
              >
                <p className="text-lg font-bold tabular-nums text-primary">
                  {val}
                </p>
                <p className="text-xs text-muted-foreground">{label}</p>
              </div>
            ))}
          </div>

          {workflow && (
            <div
              role="status"
              className="mb-4 rounded-xl border border-border bg-tint-1/60 p-3 text-xs"
            >
              <p className="font-bold text-foreground">
                {workflow.confirmed === null
                  ? 'Awaiting headcount confirmation'
                  : workflow.difference === 0
                    ? 'Headcount matched'
                    : `Headcount discrepancy: ${Math.abs(workflow.difference ?? 0)}`}
              </p>
              <p className="mt-0.5 text-muted-foreground">
                Estimated: {workflow.estimated} · Confirmed:{' '}
                {workflow.confirmed ?? 'Pending'} · Present: {present} ·
                Pending: {pending} · Session:{' '}
                {workflow.status === 'finalized'
                  ? 'Finalized'
                  : workflow.status === 'active'
                    ? 'Active'
                    : 'Awaiting review'}
              </p>
              {workflow.history.length > 0 && (
                <details className="mt-2">
                  <summary className="cursor-pointer font-semibold text-primary">
                    Session workflow audit ({workflow.history.length})
                  </summary>
                  <div className="mt-1.5 space-y-1">
                    {workflow.history.map((h, idx) => (
                      <p key={idx}>
                        <strong className="capitalize">{h.action}</strong>:{' '}
                        {h.reason} · {new Date(h.date).toLocaleString()}
                      </p>
                    ))}
                  </div>
                </details>
              )}
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[44rem] text-left text-xs">
              <thead>
                <tr className="bg-muted/60 text-muted-foreground">
                  <th className="px-3 py-2.5 font-semibold">Roll no.</th>
                  <th className="px-3 py-2.5 font-semibold">Student</th>
                  <th className="px-3 py-2.5 font-semibold">Submission</th>
                  <th className="px-3 py-2.5 font-semibold">Final status</th>
                  <th className="px-3 py-2.5 font-semibold">Teacher decision</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((r) => (
                  <tr
                    key={r.student_id}
                    className="border-t border-border align-top"
                  >
                    <td className="px-3 py-3 font-mono">{r.roll_number}</td>
                    <td className="px-3 py-3 font-medium">{r.name}</td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 font-semibold capitalize ${
                          r.status === 'submitted'
                            ? 'bg-tint-3 text-present'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {r.status.replaceAll('_', ' ')}
                      </span>
                      {r.submitted_at && (
                        <span className="mt-1 block text-[11px] text-muted-foreground">
                          {new Date(r.submitted_at).toLocaleString()}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 font-semibold capitalize ${
                          r.final_status === 'present'
                            ? 'bg-tint-3 text-present'
                            : r.final_status === 'absent'
                              ? 'bg-tint-2 text-destructive'
                              : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {r.final_status.replaceAll('_', ' ')}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {r.final_status === 'not_finalized' ? (
                          r.status === 'submitted' ? (
                            <>
                              <button
                                type="button"
                                disabled={busyId !== null || isLocked}
                                onClick={() => decide(r, 'present')}
                                className="rounded-lg bg-primary px-2.5 py-1.5 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                              >
                                Finalize present
                              </button>
                              <button
                                type="button"
                                disabled={busyId !== null || isLocked}
                                onClick={() =>
                                  setReasonFor(
                                    reasonFor === r.student_id
                                      ? null
                                      : r.student_id,
                                  )
                                }
                                className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-semibold hover:bg-accent disabled:opacity-50"
                              >
                                Mark absent
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={busyId !== null || isLocked}
                                onClick={() =>
                                  setReasonFor(
                                    reasonFor === r.student_id
                                      ? null
                                      : r.student_id,
                                  )
                                }
                                className="rounded-lg bg-primary px-2.5 py-1.5 font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                              >
                                Mark present
                              </button>
                              <button
                                type="button"
                                disabled={busyId !== null || isLocked}
                                onClick={() => decide(r, 'absent')}
                                className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-semibold hover:bg-accent disabled:opacity-50"
                              >
                                Mark absent
                              </button>
                            </>
                          )
                        ) : (
                          <button
                            type="button"
                            disabled={busyId !== null || isLocked}
                            onClick={() =>
                              setReasonFor(
                                reasonFor === r.student_id ? null : r.student_id,
                              )
                            }
                            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-semibold hover:bg-accent disabled:opacity-50"
                          >
                            Change decision
                          </button>
                        )}
                      </div>

                      {reasonFor === r.student_id && !isLocked && (
                        <div className="mt-2 rounded-xl border border-border bg-muted/40 p-2.5">
                          <label className="block text-[11px] font-semibold">
                            Reason for exception or correction
                            <input
                              placeholder="Reason (minimum 5 characters)"
                              maxLength={1000}
                              value={reasons[r.student_id] || ''}
                              onChange={(e) =>
                                setReasons((prev) => ({
                                  ...prev,
                                  [r.student_id]: e.target.value,
                                }))
                              }
                              className="mt-1 h-8 w-full rounded-lg border border-input bg-card px-2 text-xs font-normal outline-none focus:border-ring"
                            />
                          </label>
                          <div className="mt-2 flex gap-1.5">
                            <button
                              type="button"
                              disabled={busyId !== null}
                              onClick={() =>
                                decide(
                                  r,
                                  r.final_status === 'not_finalized'
                                    ? r.status === 'submitted'
                                      ? 'absent'
                                      : 'present'
                                    : r.final_status === 'present'
                                      ? 'absent'
                                      : 'present',
                                )
                              }
                              className="rounded-lg bg-primary px-2.5 py-1 font-semibold text-primary-foreground"
                            >
                              Confirm{' '}
                              {r.final_status === 'not_finalized'
                                ? r.status === 'submitted'
                                  ? 'absent'
                                  : 'present'
                                : r.final_status === 'present'
                                  ? 'absent'
                                  : 'present'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setReasonFor(null)}
                              className="rounded-lg border border-border bg-card px-2.5 py-1 font-semibold"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {filteredRows.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-3 py-6 text-center text-muted-foreground"
                    >
                      No matching students in this roster.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {showAudit && (
            <div className="mt-4 rounded-xl border border-border bg-muted/30 p-3.5 text-xs">
              <h4 className="mb-2 font-bold">Attendance decision audit</h4>
              {audit.length === 0 ? (
                <p className="text-muted-foreground">
                  No teacher decisions yet.
                </p>
              ) : (
                <div className="max-h-52 space-y-1.5 overflow-y-auto">
                  {audit.map((a) => (
                    <p key={a.id} className="border-b border-border pb-1.5">
                      <strong>
                        {a.student_name} ({a.roll_number})
                      </strong>
                      : {a.previous_status || 'Not finalized'} → {a.new_status}.{' '}
                      Reason: {a.reason || 'Standard finalization'}. By{' '}
                      {a.teacher}, {new Date(a.changed_at).toLocaleString()}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  )
}
