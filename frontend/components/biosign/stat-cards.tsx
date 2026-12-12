import { CircleCheckBig, Gauge, GraduationCap, Users } from 'lucide-react'
import type { DashboardStats } from '@/lib/dashboard-data'

export function StatCards({ stats }: { stats: DashboardStats }) {
  const rate = (stats.present + stats.absent) ? (stats.present / (stats.present + stats.absent)) * 100 : 0

  const cards = [
    { label: 'Classes', value: String(stats.classes), icon: GraduationCap, tint: 'bg-tint-1', color: 'text-primary' },
    { label: 'Students', value: String(stats.students), icon: Users, tint: 'bg-tint-2', color: 'text-secondary' },
    { label: 'Present records today', value: String(stats.present), icon: CircleCheckBig, tint: 'bg-tint-3', color: 'text-present' },
    { label: 'Attendance today', value: (stats.present + stats.absent) ? `${rate.toFixed(1)}%` : 'N/A', icon: Gauge, tint: 'bg-tint-4', color: 'text-secondary' },
  ]

  return (
    <section aria-label="Summary" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      {cards.map(({ label, value, icon: Icon, tint, color }) => (
        <div
          key={label}
          className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft"
        >
          <span className={`flex size-12 shrink-0 items-center justify-center rounded-full ${tint} ${color}`}>
            <Icon className="size-6" aria-hidden="true" />
          </span>
          <div className="leading-tight">
            <p className="text-2xl font-bold">{value}</p>
            <p className="text-sm text-muted-foreground">{label}</p>
          </div>
        </div>
      ))}
    </section>
  )
}
