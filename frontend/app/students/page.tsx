'use client'

import { PhotoCapture } from '@/components/biosign/photo-capture'
import { useEffect, useState } from 'react'
import { Camera, Plus, UserPlus } from 'lucide-react'
import { DashboardShell } from '@/components/biosign/dashboard-shell'
import {
  apiFetch,
  GESTURES,
  gestureLabel,
  mediaUrl,
  type ClassItem,
  type StudentItem,
} from '@/lib/api'

export default function StudentsPage() {
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null)
  const [students, setStudents] = useState<StudentItem[]>([])
  const [showArchived, setShowArchived] = useState(false)
  const [showAdd, setShowAdd] = useState(false)

  const [roll, setRoll] = useState('')
  const [name, setName] = useState('')
  const [gesture, setGesture] = useState('v_sign')
  const [photo, setPhoto] = useState<File | null>(null)

  const [editing, setEditing] = useState<StudentItem | null>(null)
  const [editName, setEditName] = useState('')
  const [editRoll, setEditRoll] = useState('')
  const [editGesture, setEditGesture] = useState('v_sign')
  const [editPhoto, setEditPhoto] = useState<File | null>(null)

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function loadStudents(classId: number, archived = showArchived) {
    try {
      const data = await apiFetch<StudentItem[]>(
        `/api/classes/${classId}/students?include_archived=${archived}`,
      )
      setStudents(data)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load students.')
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('action') === 'add') setShowAdd(true)
    const paramId = Number(params.get('classId') || 0)

    apiFetch<ClassItem[]>('/api/classes')
      .then((list) => {
        setClasses(list)
        if (list.length > 0) {
          const initial =
            list.find((c) => c.id === paramId)?.id ?? list[0].id
          setSelectedClassId(initial)
          loadStudents(initial, false)
        }
      })
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : 'Unable to load classes.',
        )
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handleSelectClass(id: number) {
    setSelectedClassId(id)
    setEditing(null)
    loadStudents(id, showArchived)
  }

  async function handleAddStudent(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!selectedClassId) return
    const formEl = e.currentTarget
    setBusy(true)
    setError('')
    setNotice('')
    const form = new FormData()
    form.append('roll_number', roll.trim())
    form.append('name', name.trim())
    form.append('gesture', gesture)
    if (photo) form.append('photo', photo)
    try {
      await apiFetch(`/api/classes/${selectedClassId}/students`, {
        method: 'POST',
        body: form,
      })
      setRoll('')
      setName('')
      setPhoto(null)
      setShowAdd(false)
      formEl.reset()
      setNotice('Student registered successfully.')
      await loadStudents(selectedClassId, showArchived)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add student.')
    } finally {
      setBusy(false)
    }
  }

  function startEdit(s: StudentItem) {
    setEditing(s)
    setEditName(s.name)
    setEditRoll(s.roll_number)
    setEditGesture(s.gesture || 'v_sign')
    setEditPhoto(null)
    setError('')
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedClassId || !editing) return
    setBusy(true)
    setError('')
    setNotice('')
    const form = new FormData()
    form.append('name', editName.trim())
    form.append('roll_number', editRoll.trim())
    form.append('gesture', editGesture)
    if (editPhoto) form.append('photo', editPhoto)
    try {
      await apiFetch(
        `/api/classes/${selectedClassId}/students/${editing.id}`,
        { method: 'PATCH', body: form },
      )
      setEditing(null)
      setNotice('Student details updated.')
      await loadStudents(selectedClassId, showArchived)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update student.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function changeStatus(
    s: StudentItem,
    action: 'archive' | 'restore' | 'delete',
  ) {
    if (!selectedClassId) return
    const prompt =
      action === 'delete'
        ? `Permanently delete ${s.name} (${s.roll_number}) and their reference photo? This cannot be undone. Use Archive to preserve records.`
        : `${action === 'archive' ? 'Archive' : 'Restore'} ${s.name}?`
    if (!window.confirm(prompt)) return

    setError('')
    setNotice('')
    try {
      await apiFetch(
        `/api/classes/${selectedClassId}/students/${s.id}${action === 'delete' ? '' : `/${action}`}`,
        { method: action === 'delete' ? 'DELETE' : 'POST' },
      )
      setNotice(`Student ${action} successful.`)
      await loadStudents(selectedClassId, showArchived)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Unable to ${action} student.`,
      )
    }
  }

  return (
    <DashboardShell>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-wider text-primary uppercase">
              Student Roster
            </p>
            <h2 className="text-xl font-bold">Manage Students</h2>
            <p className="text-sm text-muted-foreground">
              Register students with a reference photograph and assigned hand
              gesture.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Select class"
              value={selectedClassId ?? ''}
              onChange={(e) => handleSelectClass(Number(e.target.value))}
              className="h-11 rounded-xl border border-input bg-background px-3 text-sm font-medium outline-none focus:border-ring"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.student_count})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!selectedClassId}
              onClick={() => setShowAdd((v) => !v)}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-soft transition hover:opacity-90 disabled:opacity-50"
            >
              <UserPlus className="size-4" aria-hidden="true" />
              {showAdd ? 'Cancel' : 'Add student'}
            </button>
          </div>
        </div>

        {showAdd && selectedClassId && (
          <form
            onSubmit={handleAddStudent}
            className="mt-5 grid gap-4 border-t border-border pt-5 sm:grid-cols-2"
          >
            <label className="flex flex-col gap-1.5 text-xs font-semibold">
              Roll number
              <input
                value={roll}
                onChange={(e) => setRoll(e.target.value)}
                required
                className="h-10 rounded-xl border border-input bg-background px-3 text-sm font-normal outline-none focus:border-ring"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-semibold">
              Full name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="h-10 rounded-xl border border-input bg-background px-3 text-sm font-normal outline-none focus:border-ring"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-semibold">
              Registered gesture
              <select
                value={gesture}
                onChange={(e) => setGesture(e.target.value)}
                className="h-10 rounded-xl border border-input bg-background px-3 text-sm font-normal outline-none focus:border-ring"
              >
                {GESTURES.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-col gap-1.5 text-xs font-semibold">
              Profile photograph (optional)
              <PhotoCapture value={photo} onChange={setPhoto} />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
              >
                <Plus className="size-4" aria-hidden="true" />
                {busy ? 'Saving…' : 'Save student'}
              </button>
            </div>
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
      {notice && (
        <p
          role="status"
          className="rounded-2xl bg-tint-3 px-4 py-3 text-sm font-medium text-present"
        >
          {notice}
        </p>
      )}

      {editing && (
        <form
          onSubmit={handleSaveEdit}
          className="grid gap-4 rounded-2xl border border-border bg-card p-5 shadow-soft sm:grid-cols-2"
        >
          <h3 className="text-lg font-bold sm:col-span-2">
            Edit {editing.name}
          </h3>
          <label className="flex flex-col gap-1.5 text-xs font-semibold">
            Full name
            <input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
              className="h-10 rounded-xl border border-input bg-background px-3 text-sm font-normal outline-none focus:border-ring"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-semibold">
            Roll number
            <input
              value={editRoll}
              onChange={(e) => setEditRoll(e.target.value)}
              required
              className="h-10 rounded-xl border border-input bg-background px-3 text-sm font-normal outline-none focus:border-ring"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-semibold">
            Registered gesture
            <select
              value={editGesture}
              onChange={(e) => setEditGesture(e.target.value)}
              className="h-10 rounded-xl border border-input bg-background px-3 text-sm font-normal outline-none focus:border-ring"
            >
              {GESTURES.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-col gap-1.5 text-xs font-semibold">
            Replace reference photograph (optional)
            <PhotoCapture value={editPhoto} onChange={setEditPhoto} />
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
            >
              Save changes
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="flex items-center justify-between">
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => {
              const checked = e.target.checked
              setShowArchived(checked)
              if (selectedClassId) loadStudents(selectedClassId, checked)
            }}
            className="size-4 accent-primary"
          />
          Show archived students
        </label>
        <span className="text-xs text-muted-foreground">
          {students.length} {students.length === 1 ? 'student' : 'students'}
        </span>
      </div>

      {classes.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground shadow-soft">
          Create a class first in the Classes section before adding students.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {students.map((s) => (
            <div
              key={s.id}
              className="flex gap-4 rounded-2xl border border-border bg-card p-4 shadow-soft"
            >
              {s.photo_url ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={mediaUrl(s.photo_url)}
                  alt={s.name}
                  className="h-24 w-20 shrink-0 rounded-xl bg-muted object-cover"
                />
              ) : (
                <div className="flex h-24 w-20 shrink-0 items-center justify-center rounded-xl bg-tint-1 text-primary">
                  <Camera className="size-6" aria-hidden="true" />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{s.name}</p>
                <p className="text-xs text-muted-foreground">
                  Roll no. {s.roll_number}
                </p>
                <p className="text-xs text-muted-foreground">
                  Gesture: {gestureLabel(s.gesture)}
                </p>
                {s.archived && (
                  <span className="mt-1 inline-block rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold">
                    Archived
                  </span>
                )}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => startEdit(s)}
                    className="rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-semibold hover:bg-accent"
                  >
                    Edit
                  </button>
                  {s.archived ? (
                    <button
                      type="button"
                      onClick={() => changeStatus(s, 'restore')}
                      className="rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-semibold hover:bg-accent"
                    >
                      Restore
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => changeStatus(s, 'archive')}
                      className="rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-semibold hover:bg-accent"
                    >
                      Archive
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => changeStatus(s, 'delete')}
                    className="rounded-lg border border-destructive/30 px-2.5 py-1 text-xs font-semibold text-destructive hover:bg-destructive/10"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardShell>
  )
}
