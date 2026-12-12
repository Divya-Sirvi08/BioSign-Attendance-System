'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Archive,
  BarChart3,
  ClipboardCheck,
  GraduationCap,
  History,
  LayoutDashboard,
  LogOut,
  ScanFace,
  Settings,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { clearAuthSession } from '@/lib/api'
import { Logo } from './logo'

const items = [
  { label: 'Dashboard', icon: LayoutDashboard, href: '/dashboard' },
  { label: 'Classes', icon: GraduationCap, href: '/classes' },
  { label: 'Students', icon: Users, href: '/students' },
  { label: 'Attendance', icon: ClipboardCheck, href: '/attendance' },
  { label: 'Reports', icon: BarChart3, href: '/reports' },
  { label: 'Archives', icon: Archive, href: '/archives' },
  { label: 'Verification', icon: ScanFace, href: '/verification' },
  { label: 'Audit History', icon: History, href: '/audit' },
  { label: 'Settings', icon: Settings, href: '/settings' },
]

export function Sidebar({
  open,
  onClose,
  teacherName = 'Teacher',
}: {
  open: boolean
  onClose: () => void
  teacherName?: string
}) {
  const pathname = usePathname()
  const router = useRouter()

  function handleLogout() {
    clearAuthSession()
    onClose()
    router.replace('/')
  }

  return (
    <aside
      className={`bg-sidebar-gradient fixed inset-y-3 left-3 z-40 flex w-64 flex-col rounded-3xl p-5 text-sidebar-foreground shadow-soft transition-transform duration-300 lg:sticky lg:top-4 lg:inset-y-auto lg:left-auto lg:z-auto lg:h-[calc(100vh-2rem)] lg:w-64 lg:shrink-0 lg:translate-x-0 xl:w-72 ${
        open ? 'translate-x-0' : '-translate-x-[110%]'
      }`}
    >
      <div className="mb-8 flex items-center justify-between">
        <Logo markClassName="text-sidebar-foreground" className="text-white" />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation"
          className="rounded-lg p-1 hover:bg-sidebar-accent lg:hidden"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Main" className="flex flex-col gap-1">
        {items.map(({ label, icon: Icon, href }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`)
          return (
            <Link
              key={label}
              href={href}
              onClick={onClose}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground shadow-sm'
                  : 'hover:bg-sidebar-accent/60'
              }`}
            >
              <Icon className="size-[18px]" aria-hidden="true" />
              {label}
            </Link>
          )
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-2">
        <div className="flex items-center gap-3 rounded-2xl bg-sidebar-accent p-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
            <UserRound className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-semibold text-white">
              {teacherName || 'Teacher'}
            </p>
            <p className="text-xs opacity-75">Faculty</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex items-center justify-center gap-2 rounded-xl border border-sidebar-border px-3 py-2 text-xs font-semibold text-sidebar-foreground transition-colors hover:bg-sidebar-accent"
        >
          <LogOut className="size-3.5" aria-hidden="true" />
          Log out
        </button>
      </div>
    </aside>
  )
}
