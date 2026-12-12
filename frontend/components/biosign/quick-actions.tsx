import Link from 'next/link'
import { BarChart3, Camera, Layers, UserPlus } from 'lucide-react'

const actions = [
  { label: 'Start Session', icon: Camera, href: '/attendance?action=start', tint: 'bg-tint-2', color: 'text-secondary' },
  { label: 'Add Student', icon: UserPlus, href: '/students?action=add', tint: 'bg-tint-1', color: 'text-primary' },
  { label: 'Create Class', icon: Layers, href: '/classes?action=create', tint: 'bg-tint-4', color: 'text-secondary' },
  { label: 'View Reports', icon: BarChart3, href: '/reports', tint: 'bg-tint-1', color: 'text-primary' },
]

export function QuickActions() {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
      <h2 className="mb-4 font-bold">Quick Actions</h2>
      <div className="grid grid-cols-2 gap-3">
        {actions.map(({ label, icon: Icon, href, tint, color }) => (
          <Link
            key={label}
            href={href}
            className={`flex items-center gap-3 rounded-xl ${tint} px-3 py-3.5 text-sm font-semibold transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-ring`}
          >
            <Icon className={`size-6 shrink-0 ${color}`} aria-hidden="true" />
            {label}
          </Link>
        ))}
      </div>
    </section>
  )
}
