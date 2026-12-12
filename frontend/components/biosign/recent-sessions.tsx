import Link from 'next/link'
import { ArrowRight, Check, Clock, Lock } from 'lucide-react'
import type { SessionRow } from '@/lib/dashboard-data'

export function RecentSessions({ sessions }: { sessions: SessionRow[] }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-bold">Recent Sessions</h2>
        <Link
          href="/attendance"
          className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          View All <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
      {sessions.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          No attendance sessions created yet. Start one from Attendance or Classes.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-left text-sm">
            <thead>
              <tr className="bg-muted/60 text-xs text-muted-foreground">
                <th className="rounded-l-lg px-3 py-2 font-medium">Class</th>
                <th className="px-3 py-2 font-medium">Estimated headcount</th>
                <th className="px-3 py-2 font-medium">Date</th>
                <th className="px-3 py-2 font-medium">Present / Roster</th>
                <th className="rounded-r-lg px-3 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => {
                const isActive = s.status === 'active'
                const isClosed = s.status === 'closed'
                return (
                  <tr
                    key={`${s.classId}-${s.id}`}
                    className="border-b border-border last:border-0 hover:bg-muted/30"
                  >
                    <td className="px-3 py-3 font-medium">
                      <Link
                        href={`/attendance?classId=${s.classId}&sessionId=${s.id}`}
                        className="text-primary hover:underline"
                      >
                        {s.className}
                      </Link>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs font-semibold">
                      {s.headcount}
                    </td>
                    <td className="px-3 py-3">{s.date}</td>
                    <td className="px-3 py-3 tabular-nums">
                      {s.present} / {s.total}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium capitalize ${
                          isActive
                            ? 'bg-tint-3 text-present'
                            : isClosed
                              ? 'bg-muted text-muted-foreground'
                              : 'bg-tint-2 text-secondary'
                        }`}
                      >
                        {isActive ? (
                          <Check className="size-3" aria-hidden="true" />
                        ) : isClosed ? (
                          <Lock className="size-3" aria-hidden="true" />
                        ) : (
                          <Clock className="size-3" aria-hidden="true" />
                        )}
                        {s.status}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
