'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { getAuthSession } from '@/lib/api'
import { Sidebar } from './sidebar'
import { DashboardHeader } from './dashboard-header'

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [ready, setReady] = useState(false)
  const [teacherName, setTeacherName] = useState('Teacher')

  useEffect(() => {
    const { token, username } = getAuthSession()
    if (!token) {
      router.replace('/')
      return
    }
    setTeacherName(username || 'Teacher')
    setReady(true)
  }, [router])

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-sm text-muted-foreground">
        Loading workspace…
      </div>
    )
  }

  return (
    <div className="min-h-screen p-3 sm:p-4 lg:flex lg:gap-6">
      {open && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-30 bg-foreground/40 lg:hidden"
        />
      )}
      <Sidebar
        open={open}
        onClose={() => setOpen(false)}
        teacherName={teacherName}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-5 pt-1 lg:pr-2">
        <DashboardHeader
          onMenu={() => setOpen(true)}
          teacherName={teacherName}
        />
        {children}
      </div>
    </div>
  )
}
