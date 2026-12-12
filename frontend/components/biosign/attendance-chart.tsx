import type { DashboardStats } from '@/lib/dashboard-data'

export function AttendanceChart({ stats }: { stats: DashboardStats }) {
  const total = stats.present + stats.absent
  const rate = total ? (stats.present / total) * 100 : 0
  const r = 44
  const c = 2 * Math.PI * r
  const presentLen = (rate / 100) * c
  const absentLen = total ? c - presentLen : 0

  const legend = [
    { label: 'Present', value: stats.present, color: 'bg-present' },
    { label: 'Absent', value: stats.absent, color: 'bg-absent' },
    { label: 'Finalized', value: total, color: 'bg-muted-foreground/50' },
  ]

  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
      <h2 className="mb-4 font-bold">Today&apos;s Attendance</h2>
      <div className="flex flex-wrap items-center justify-center gap-6 sm:justify-between">
        <div
          className="relative size-36 shrink-0"
          role="img"
          aria-label={total ? `${rate.toFixed(1)} percent present` : "No finalized attendance data"}
        >
          <svg viewBox="0 0 120 120" className="size-full -rotate-90">
            <circle cx="60" cy="60" r={r} fill="none" strokeWidth="12" className="stroke-muted" />
            <circle
              cx="60" cy="60" r={r} fill="none" strokeWidth="12"
              strokeDasharray={`${absentLen} ${c}`}
              strokeDashoffset={-presentLen}
              className="stroke-absent"
            />
            <circle
              cx="60" cy="60" r={r} fill="none" strokeWidth="12" strokeLinecap="butt"
              strokeDasharray={`${presentLen} ${c}`}
              className="stroke-present"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center leading-tight">
            <span className="text-2xl font-bold">{total ? `${rate.toFixed(1)}%` : 'N/A'}</span>
            <span className="text-xs text-muted-foreground">{total ? "Present" : "No data"}</span>
          </div>
        </div>

        <ul className="flex min-w-40 flex-1 flex-col gap-3 text-sm">
          {legend.map(({ label, value, color }) => (
            <li key={label} className="flex items-center gap-2">
              <span className={`size-2.5 rounded-full ${color}`} aria-hidden="true" />
              <span className="font-medium">{label}</span>
              <span className="ml-auto font-semibold tabular-nums">{value}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Based on today&apos;s finalized decisions only.</p>
    </section>
  )
}
