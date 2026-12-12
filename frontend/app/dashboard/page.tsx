'use client'

import { useEffect, useState } from 'react'
import { DashboardShell } from '@/components/biosign/dashboard-shell'
import { StatCards } from '@/components/biosign/stat-cards'
import { AttendanceChart } from '@/components/biosign/attendance-chart'
import { QuickActions } from '@/components/biosign/quick-actions'
import { RecentSessions } from '@/components/biosign/recent-sessions'
import {
  apiFetch,
  type AttendanceRow,
  type ClassItem,
  type SessionItem,
  type VisibilityEvent,
} from '@/lib/api'
import {
  emptyStats,
  type DashboardStats,
  type SessionRow,
} from '@/lib/dashboard-data'

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats>(emptyStats)
  const [sessions, setSessions] = useState<SessionRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function loadDashboard() {
      try {
        const classList = await apiFetch<ClassItem[]>('/api/classes')
        const totalStudents = classList.reduce(
          (sum, c) => sum + c.student_count,
          0,
        )

        const classSessions = await Promise.all(
          classList.map(async (cls) => {
            const [list, events] = await Promise.all([
              apiFetch<SessionItem[]>(`/api/classes/${cls.id}/sessions`),
              apiFetch<VisibilityEvent[]>(`/api/classes/${cls.id}/visibility`),
            ])
            const archivedMap = new Map(
              events.map((v) => [v.session_id, v.archived]),
            )
            const visible = list.filter((s) => !archivedMap.get(s.id))
            return { cls, list: visible }
          }),
        )

        const allRecent: Array<{ cls: ClassItem; session: SessionItem }> = []
        for (const { cls, list } of classSessions) {
          for (const session of list) {
            allRecent.push({ cls, session })
          }
        }
        allRecent.sort((a, b) => b.session.id - a.session.id)
        const topSessions = allRecent.slice(0, 3)

        const neededMap = new Map<
          string,
          { classId: number; sessionId: number }
        >()
        for (const { cls, session } of topSessions) {
          neededMap.set(`${cls.id}-${session.id}`, {
            classId: cls.id,
            sessionId: session.id,
          })
        }

        const attendanceByKey = new Map<string, AttendanceRow[]>()
        await Promise.all(
          Array.from(neededMap.entries()).map(
            async ([key, { classId, sessionId }]) => {
              const rows = await apiFetch<AttendanceRow[]>(
                `/api/classes/${classId}/sessions/${sessionId}/attendance`,
              )
              attendanceByKey.set(key, rows)
            },
          ),
        )

        const reports = await Promise.all(classList.map(cls => apiFetch<Array<AttendanceRow & { date: string }>>(`/api/classes/${cls.id}/report`)))
        const today = new Date().toDateString()
        const todayRows = reports.flat().filter(r => new Date(r.date).toDateString() === today)
        const presentToday = todayRows.filter(r => r.final_status === 'present').length
        const absentToday = todayRows.filter(r => r.final_status === 'absent').length

        const sessionRows: SessionRow[] = topSessions.map(({ cls, session }) => {
          const rows = attendanceByKey.get(`${cls.id}-${session.id}`) || []
          const present = rows.filter(
            (r) => r.final_status === 'present',
          ).length
          const total = rows.length || cls.student_count
          return {
            id: String(session.id),
            classId: cls.id,
            className: cls.name,
            headcount: Math.max(session.face_count || 0, session.person_count || 0),
            date: new Date(session.created_at).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            }),
            present,
            total,
            status: session.status,
          }
        })

        if (!active) return
        setStats({
          classes: classList.length,
          students: totalStudents,
          present: presentToday,
          absent: absentToday,
        })
        setSessions(sessionRows)
        setError('')
      } catch (err) {
        if (!active) return
        setError(
          err instanceof Error ? err.message : 'Failed to load dashboard data.',
        )
      } finally {
        if (active) setLoading(false)
      }
    }

    loadDashboard()
    return () => {
      active = false
    }
  }, [])

  return (
    <DashboardShell>
      {error && (
        <p
          role="alert"
          className="rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      <StatCards stats={stats} />
      <div className="grid gap-4 xl:grid-cols-2">
        <AttendanceChart stats={stats} />
        <QuickActions />
      </div>
      {loading ? (
        <section className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground shadow-soft">
          Loading recent attendance sessions…
        </section>
      ) : (
        <RecentSessions sessions={sessions} />
      )}
    </DashboardShell>
  )
}
