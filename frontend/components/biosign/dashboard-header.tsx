'use client'

import { CalendarDays, Menu } from 'lucide-react'
import { ThemeToggle } from './theme-toggle'

const today = new Date().toLocaleDateString('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good Morning' : h < 18 ? 'Good Afternoon' : 'Good Evening'
}

export function DashboardHeader({
  onMenu,
  teacherName = 'Teacher',
}: {
  onMenu: () => void
  teacherName?: string
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onMenu}
          aria-label="Open navigation"
          className="flex size-10 items-center justify-center rounded-full border border-border bg-card text-primary shadow-soft lg:hidden"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
        <div>
          <h1 className="text-xl font-bold sm:text-2xl" suppressHydrationWarning>
            {greeting()}, {teacherName || 'Teacher'}!
          </h1>
          <p className="text-sm text-muted-foreground">
            Here&apos;s what&apos;s happening with your classes today.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <div
          className="flex h-10 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium shadow-soft"
          suppressHydrationWarning
        >
          <CalendarDays className="size-4 text-primary" aria-hidden="true" />
          {today}
        </div>
        <ThemeToggle />
      </div>
    </header>
  )
}
