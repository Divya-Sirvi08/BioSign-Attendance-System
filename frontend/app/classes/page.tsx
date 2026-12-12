'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  ClipboardCheck,
  GraduationCap,
  Pencil,
  Plus,
  Users,
} from 'lucide-react'
import { DashboardShell } from '@/components/biosign/dashboard-shell'
import { apiFetch, type ClassItem } from '@/lib/api'

export default function ClassesPage() {
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [showCreate, setShowCreate] = useState(false)
  const [name, setName] = useState('')
  const [subject, setSubject] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function refresh() {
    try {
      const data = await apiFetch<ClassItem[]>('/api/classes')
      setClasses(data)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load classes.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('action') === 'create') {
      setShowCreate(true)
    }
    refresh()
  }, [])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    setError('')
    try {
      await apiFetch('/api/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), subject: subject.trim() }),
      })
      setName('')
      setSubject('')
      setShowCreate(false)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create class.')
    } finally {
      setBusy(false)
    }
  }

  async function handleEditSubject(c: ClassItem) {
    const next = window.prompt('Subject', c.subject || '')
    if (next === null) return
    setError('')
    try {
      await apiFetch(`/api/classes/${c.id}/subject`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject: next }),
      })
      await refresh()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update subject.',
      )
    }
  }

  return (
    <DashboardShell>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-wider text-primary uppercase">
              Class Management
            </p>
            <h2 className="text-xl font-bold">Your Classrooms</h2>
            <p className="text-sm text-muted-foreground">
              Create classes with subjects and jump directly to student rosters
              or attendance sessions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition hover:opacity-90"
          >
            <Plus className="size-4" aria-hidden="true" />
            {showCreate ? 'Cancel' : 'Create class'}
          </button>
        </div>

        {showCreate && (
          <form
            onSubmit={handleCreate}
            className="mt-4 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row"
          >
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Class name (e.g. CSE A)"
              required
              className="h-11 flex-1 rounded-xl border border-input bg-background px-4 text-sm outline-none focus:border-ring"
            />
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject (e.g. Machine Learning)"
              maxLength={150}
              className="h-11 flex-1 rounded-xl border border-input bg-background px-4 text-sm outline-none focus:border-ring"
            />
            <button
              type="submit"
              disabled={busy}
              className="h-11 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
            >
              {busy ? 'Creating…' : 'Add class'}
            </button>
          </form>
        )}
      </section>

      {error && (
        <p
          role="alert"
          className="rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading classrooms…</p>
      ) : classes.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground shadow-soft">
          No classes yet. Click &ldquo;Create class&rdquo; above to add your
          first classroom.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {classes.map((c) => (
            <div
              key={c.id}
              className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-soft"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-tint-1 text-primary">
                    <GraduationCap className="size-6" aria-hidden="true" />
                  </span>
                  <button
                    type="button"
                    onClick={() => handleEditSubject(c)}
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    <Pencil className="size-3" aria-hidden="true" />
                    Edit subject
                  </button>
                </div>
                <h3 className="mt-4 text-lg font-bold">{c.name}</h3>
                <p className="text-xs font-medium text-primary">
                  {c.subject || 'Subject not assigned'}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {c.student_count} active{' '}
                  {c.student_count === 1 ? 'student' : 'students'}
                </p>
              </div>
              <div className="mt-5 flex flex-wrap gap-2 border-t border-border pt-4">
                <Link
                  href={`/attendance?classId=${c.id}`}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition hover:opacity-90"
                >
                  <ClipboardCheck className="size-3.5" aria-hidden="true" />
                  Sessions
                </Link>
                <Link
                  href={`/students?classId=${c.id}`}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-border bg-muted/50 px-3 py-2 text-xs font-semibold text-foreground transition hover:bg-accent"
                >
                  <Users className="size-3.5" aria-hidden="true" />
                  Students
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardShell>
  )
}
