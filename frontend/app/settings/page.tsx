'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, LogOut, Palette } from 'lucide-react'
import { DashboardShell } from '@/components/biosign/dashboard-shell'
import { useTheme } from '@/components/biosign/theme-provider'
import { apiFetch, clearAuthSession, getAuthSession } from '@/lib/api'

export default function SettingsPage() {
  const router = useRouter()
  const { theme, toggleTheme } = useTheme()
  const [username, setUsername] = useState('')
  const [apiStatus, setApiStatus] = useState<'checking' | 'ok' | 'error'>(
    'checking',
  )

  useEffect(() => {
    setUsername(getAuthSession().username)
    apiFetch('/api/classes')
      .then(() => setApiStatus('ok'))
      .catch(() => setApiStatus('error'))
  }, [])

  function handleLogout() {
    clearAuthSession()
    router.replace('/')
  }

  return (
    <DashboardShell>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
        <p className="text-xs font-bold tracking-wider text-primary uppercase">
          Workspace Preferences
        </p>
        <h2 className="text-xl font-bold">Settings</h2>
        <p className="text-sm text-muted-foreground">
          Switch between themes and review your active BioSign session.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-muted/30 p-4">
            <div className="flex items-center gap-2 font-semibold">
              <Palette className="size-4 text-primary" aria-hidden="true" />
              Visual Theme
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Active theme:{' '}
              <strong className="text-foreground">
                {theme === 'lavender' ? 'Lavender Elegance' : 'Eucalyptus Breeze'}
              </strong>
            </p>
            <button
              type="button"
              onClick={toggleTheme}
              className="mt-3 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition hover:opacity-90"
            >
              Switch to{' '}
              {theme === 'lavender' ? 'Eucalyptus Breeze' : 'Lavender Elegance'}
            </button>
          </div>

          <div className="rounded-xl border border-border bg-muted/30 p-4">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2
                className="size-4 text-present"
                aria-hidden="true"
              />
              Account &amp; Backend Status
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Signed in as:{' '}
              <strong className="text-foreground">{username || 'Teacher'}</strong>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Backend API:{' '}
              <strong className="text-foreground">
                {apiStatus === 'checking'
                  ? 'Checking…'
                  : apiStatus === 'ok'
                    ? 'Connected (127.0.0.1:8000)'
                    : 'Unavailable'}
              </strong>
            </p>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-destructive/30 px-4 py-2 text-xs font-semibold text-destructive hover:bg-destructive/10"
            >
              <LogOut className="size-3.5" aria-hidden="true" />
              Log out
            </button>
          </div>
        </div>
      </section>
    </DashboardShell>
  )
}
