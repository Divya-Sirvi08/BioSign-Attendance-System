'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  ScanFace,
  User,
} from 'lucide-react'
import { apiFetch, getAuthSession, saveAuthSession } from '@/lib/api'

export function LoginCard() {
  const router = useRouter()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showForgotNote, setShowForgotNote] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const { token } = getAuthSession()
    if (token) {
      router.replace('/dashboard')
    }
  }, [router])

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const trimmed = username.trim()
    if (!trimmed || !password) {
      setError('Enter your username and password.')
      return
    }

    setError('')
    setNotice('')
    setBusy(true)
    try {
      const res = await apiFetch<{ access_token: string; username: string }>(
        '/api/login',
        {
          method: 'POST',
          auth: false,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: trimmed, password }),
        },
      )
      saveAuthSession(res.access_token, res.username, remember)
      router.push('/dashboard')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.')
    } finally {
      setBusy(false)
    }
  }

  const field =
    'flex h-12 items-center gap-3 rounded-xl border border-input bg-card px-4 text-muted-foreground focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30'
  const input =
    'h-full w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground'

  return (
    <form
      onSubmit={handleLogin}
      className="w-full max-w-sm rounded-3xl border border-border bg-card/90 p-6 shadow-soft backdrop-blur sm:p-8"
    >
      <h2 className="mb-2 text-center text-xl font-bold">
        Teacher Login
      </h2>
      <p className="mb-6 text-center text-xs text-muted-foreground">
        Sign in with your BioSign teacher credentials.
      </p>

      <div className="flex flex-col gap-4">
        <label className={field}>
          <User className="size-4 shrink-0" aria-hidden="true" />
          <span className="sr-only">Username</span>
          <input
            name="username"
            type="text"
            autoComplete="username"
            placeholder="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className={input}
            disabled={busy}
          />
        </label>

        <label className={field}>
          <Lock className="size-4 shrink-0" aria-hidden="true" />
          <span className="sr-only">Password</span>
          <input
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={input}
            disabled={busy}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="rounded-md p-1 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            {showPassword ? (
              <EyeOff className="size-4" aria-hidden="true" />
            ) : (
              <Eye className="size-4" aria-hidden="true" />
            )}
          </button>
        </label>


      </div>

      <>
        <div className="mt-4 flex items-center justify-between text-sm">
          <label className="flex cursor-pointer items-center gap-2 text-muted-foreground">
            <input
              name="remember"
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="size-4 rounded border-input accent-primary"
            />
            Remember me
          </label>
          <button
            type="button"
            onClick={() => setShowForgotNote((v) => !v)}
            className="font-medium text-primary hover:underline"
          >
            Forgot password?
          </button>
        </div>
      </>

      {showForgotNote && (
        <p className="mt-3 rounded-xl bg-muted/70 px-3 py-2 text-xs text-muted-foreground">
          Teacher passwords can be reset locally using{' '}
          <code className="font-mono font-semibold text-foreground">
            python reset_password.py
          </code>
           (from the backend directory).
        </p>
      )}

      {notice && (
        <p
          role="status"
          className="mt-4 rounded-xl bg-tint-3 px-3 py-2 text-xs font-medium text-present"
        >
          {notice}
        </p>
      )}

      {error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-soft transition hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {busy ? 'Signing in…' : 'Login'}
        <ArrowRight className="size-4" aria-hidden="true" />
      </button>

      <div className="mt-5 border-t border-border pt-4 text-center">
        <Link
          href="/student"
          className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
        >
          <ScanFace className="size-4" aria-hidden="true" />
          Student? Mark attendance with code
        </Link>
      </div>
    </form>
  )
}
