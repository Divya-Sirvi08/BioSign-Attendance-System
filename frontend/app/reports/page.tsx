'use client'

import { useEffect, useState } from 'react'
import { Download, Palette, RefreshCw } from 'lucide-react'
import { DashboardShell } from '@/components/biosign/dashboard-shell'
import { useTheme } from '@/components/biosign/theme-provider'
import {
  apiFetch,
  getAuthSession,
  type ClassItem,
  type ReportRow,
  type SessionItem,
} from '@/lib/api'

export default function ReportsPage() {
  const { theme } = useTheme()
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null)
  const [rows, setRows] = useState<ReportRow[]>([])
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [analyticsMonth, setAnalyticsMonth] = useState('')
  const [mode, setMode] = useState<'monthly' | 'whole'>('monthly')
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7))
  const [format, setFormat] = useState<'pdf' | 'xlsx' | 'csv'>('pdf')
  const [loading, setLoading] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')

  async function loadReport(classId: number) {
    setLoading(true)
    setError('')
    try {
      const [reportData, sessionList] = await Promise.all([
        apiFetch<ReportRow[]>(`/api/classes/${classId}/report`),
        apiFetch<SessionItem[]>(`/api/classes/${classId}/sessions`),
      ])
      setRows(reportData)
      setSessions(sessionList)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load analytics.',
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    apiFetch<ClassItem[]>('/api/classes')
      .then((list) => {
        setClasses(list)
        if (list.length > 0) {
          setSelectedClassId(list[0].id)
          loadReport(list[0].id)
        }
      })
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : 'Unable to load classes.',
        )
      })
  }, [])

  async function handleDownload() {
    if (!selectedClassId) return
    setDownloading(true)
    setError('')
    try {
      const { token } = getAuthSession()
      const params = new URLSearchParams({
        mode,
        theme,
      })
      if (mode === 'monthly') params.set('month', month)

      const res = await fetch(`/api/classes/${selectedClassId}/export/${format}?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.detail || 'Export failed')
      }
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement('a')
      a.href = url
      a.download = `biosign-${mode}-${
        mode === 'monthly' ? month : 'all'
      }-${theme}.${format}`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.')
    } finally {
      setDownloading(false)
    }
  }

  const filtered = rows.filter((r) => {
    if (!analyticsMonth) return true
    const ist = new Date(new Date(r.date).getTime() + 19800000)
    return ist.toISOString().slice(0, 7) === analyticsMonth
  })
  const finalized = filtered.filter((r) =>
    ['present', 'absent'].includes(r.final_status),
  )
  const present = finalized.filter((r) => r.final_status === 'present').length
  const absent = finalized.length - present
  const rate = finalized.length
    ? Math.round((1000 * present) / finalized.length) / 10
    : null
  const finalizationRate = filtered.length
    ? Math.round((1000 * finalized.length) / filtered.length) / 10
    : 0

  const periodSessionIds = new Set(filtered.map((r) => r.session_id))
  const periodSessions = sessions.filter((s) => periodSessionIds.has(s.id))
  const estCounts = periodSessions.map(
    (s) =>
      s.estimated_headcount ??
      Math.max(s.face_count || 0, s.person_count || 0),
  )
  const avgEstHeadcount = estCounts.length
    ? (estCounts.reduce((a, b) => a + b, 0) / estCounts.length).toFixed(1)
    : 'N/A'
  const confCounts = periodSessions
    .map((s) => s.confirmed_count)
    .filter((v): v is number => v !== null && v !== undefined)
  const avgConfirmedHeadcount = confCounts.length
    ? (confCounts.reduce((a, b) => a + b, 0) / confCounts.length).toFixed(1)
    : 'N/A'

  const studentGroups = Object.values(
    filtered.reduce<
      Record<
        number,
        { name: string; roll: string; p: number; a: number; pending: number }
      >
    >((acc, r) => {
      if (!acc[r.student_id]) {
        acc[r.student_id] = {
          name: r.name,
          roll: r.roll_number,
          p: 0,
          a: 0,
          pending: 0,
        }
      }
      if (r.final_status === 'present') acc[r.student_id].p++
      else if (r.final_status === 'absent') acc[r.student_id].a++
      else acc[r.student_id].pending++
      return acc
    }, {}),
  )

  const eligibleCount = studentGroups.filter(
    (g) => g.p + g.a > 0 && (100 * g.p) / (g.p + g.a) >= 85,
  ).length
  const atRiskCount = studentGroups.filter(
    (g) => g.p + g.a > 0 && (100 * g.p) / (g.p + g.a) < 85,
  ).length

  const kpiCards = [
    { label: 'Sessions Conducted', value: String(periodSessionIds.size) },
    { label: 'Students Tracked', value: String(studentGroups.length) },
    {
      label: 'Class Attendance %',
      value: rate === null ? 'N/A' : `${rate}%`,
    },
    { label: 'Finalization Rate', value: `${finalizationRate}%` },
    { label: 'Eligible (>= 85%)', value: String(eligibleCount) },
    { label: 'At Risk (< 85%)', value: String(atRiskCount) },
    { label: 'Avg Est. Headcount', value: avgEstHeadcount },
    { label: 'Avg Confirmed Headcount', value: avgConfirmedHeadcount },
  ]

  return (
    <DashboardShell>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-wider text-primary uppercase">
              Analytics &amp; Export
            </p>
            <h2 className="text-xl font-bold">Attendance Reports</h2>
            <p className="text-sm text-muted-foreground">
              Review finalized attendance KPIs and export themed monthly or
              whole registers (PDF, Excel, CSV).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Select class"
              value={selectedClassId ?? ''}
              onChange={(e) => {
                const id = Number(e.target.value)
                setSelectedClassId(id)
                loadReport(id)
              }}
              className="h-11 rounded-xl border border-input bg-background px-3 text-sm font-medium outline-none focus:border-ring"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="month"
              aria-label="Filter analytics by month"
              value={analyticsMonth}
              onChange={(e) => setAnalyticsMonth(e.target.value)}
              className="h-11 rounded-xl border border-input bg-background px-3 text-sm outline-none focus:border-ring"
            />
            {analyticsMonth && (
              <button
                type="button"
                onClick={() => setAnalyticsMonth('')}
                className="h-11 rounded-xl border border-border bg-card px-3 text-xs font-semibold hover:bg-accent"
              >
                All months
              </button>
            )}
            {selectedClassId && (
              <button
                type="button"
                onClick={() => loadReport(selectedClassId)}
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

      {selectedClassId && (
        <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold">Download Attendance Register</h3>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-tint-1 px-3 py-1 text-xs font-semibold text-primary">
              <Palette className="size-3.5" aria-hidden="true" />
              Report theme:{' '}
              {theme === 'lavender'
                ? 'Lavender Elegance'
                : 'Eucalyptus Breeze'}
            </span>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold">
              Report type
              <select
                value={mode}
                onChange={(e) =>
                  setMode(e.target.value === 'whole' ? 'whole' : 'monthly')
                }
                className="h-10 rounded-xl border border-input bg-background px-3 text-sm font-normal outline-none focus:border-ring"
              >
                <option value="monthly">Monthly attendance register</option>
                <option value="whole">Whole attendance report</option>
              </select>
            </label>
            {mode === 'monthly' && (
              <label className="flex flex-col gap-1 text-xs font-semibold">
                Month
                <input
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="h-10 rounded-xl border border-input bg-background px-3 text-sm font-normal outline-none focus:border-ring"
                />
              </label>
            )}
            <label className="flex flex-col gap-1 text-xs font-semibold">
              Format
              <select
                value={format}
                onChange={(e) =>
                  setFormat(e.target.value as 'pdf' | 'xlsx' | 'csv')
                }
                className="h-10 rounded-xl border border-input bg-background px-3 text-sm font-normal outline-none focus:border-ring"
              >
                <option value="pdf">PDF</option>
                <option value="xlsx">Excel (.xlsx)</option>
                <option value="csv">CSV</option>
              </select>
            </label>
            <button
              type="button"
              disabled={downloading || (mode === 'monthly' && !month)}
              onClick={handleDownload}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-soft transition hover:opacity-90 disabled:opacity-60"
            >
              <Download className="size-4" aria-hidden="true" />
              {downloading
                ? 'Generating…'
                : `Download ${mode === 'monthly' ? 'monthly' : 'whole'} report`}
            </button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Includes the KPI summary block and matches your active theme.
            Totals count sessions; unfinalized records are excluded from
            attendance percentages.
          </p>
        </section>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading analytics…</p>
      ) : (
        <>
          <section
            aria-label="Report KPIs"
            className="grid grid-cols-2 gap-3 sm:grid-cols-4"
          >
            {kpiCards.map((k) => (
              <div
                key={k.label}
                className="rounded-2xl border border-border bg-card p-4 shadow-soft"
              >
                <p className="text-xl font-bold tabular-nums text-primary">
                  {k.value}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {k.label}
                </p>
              </div>
            ))}
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
              <h3 className="mb-3 font-bold">
                Finalized Attendance Overview
              </h3>
              <div className="flex flex-wrap items-center gap-6">
                <div
                  className="flex size-32 items-center justify-center rounded-full"
                  style={{
                    background:
                      rate === null
                        ? 'var(--muted)'
                        : `conic-gradient(var(--present) ${rate}%, var(--absent) 0)`,
                  }}
                >
                  <div className="flex size-24 flex-col items-center justify-center rounded-full bg-card">
                    <span className="text-xl font-bold">
                      {rate === null ? 'N/A' : `${rate}%`}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Present
                    </span>
                  </div>
                </div>
                <div className="space-y-1.5 text-sm">
                  <p>
                    Present: <strong className="text-present">{present}</strong>
                  </p>
                  <p>
                    Absent: <strong className="text-absent">{absent}</strong>
                  </p>
                  <p>
                    Pending:{' '}
                    <strong>{filtered.length - finalized.length}</strong>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {finalized.length} of {filtered.length} records finalized
                  </p>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
              <h3 className="mb-3 font-bold">Per-Student Summary</h3>
              {studentGroups.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No attendance records match this filter.
                </p>
              ) : (
                <div className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
                  {studentGroups.map((g, idx) => {
                    const total = g.p + g.a
                    const pct = total ? Math.round((100 * g.p) / total) : null
                    return (
                      <div
                        key={idx}
                        className="rounded-xl border border-border bg-muted/30 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-sm">
                            {g.name} ({g.roll})
                          </strong>
                          <span
                            className={`font-bold ${
                              pct !== null && pct < 85
                                ? 'text-destructive'
                                : 'text-present'
                            }`}
                          >
                            {pct === null ? 'N/A' : `${pct}%`}
                            {pct !== null && pct < 85 ? ' · Below 85%' : ''}
                          </span>
                        </div>
                        <p className="mt-1 text-muted-foreground">
                          {g.p} present · {g.a} absent · {g.pending} pending
                        </p>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </DashboardShell>
  )
}
