'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Camera, CheckCircle2, MapPin, ShieldCheck } from 'lucide-react'
import { Logo } from '@/components/biosign/logo'
import { ThemeToggle } from '@/components/biosign/theme-toggle'
import {
  API_BASE,
  getAuthSession,
  gestureLabel,
  getCurrentPosition,
} from '@/lib/api'

type PreflightResponse = {
  valid: boolean
  class_name: string
  expires_at: string
  message: string
}

type FaceVerifyResponse = {
  status: 'candidate_match' | 'review_required' | string
  verification_token?: string
  message: string
}

type GestureVerifyResponse = {
  status: 'gesture_match' | 'review_required' | string
  consistent_frames?: number
  detected: string | null
  expected: string
  message: string
}

export default function StudentPortalPage() {
  const router = useRouter()
  const [allowed, setAllowed] = useState(false)

  /*useEffect(() => {
    const check = () => {
      const authenticated = Boolean(getAuthSession().token)
      setAllowed(!authenticated)
      if (authenticated) router.replace('/dashboard')
    }
  
    check()
    window.addEventListener('storage', check)
    window.addEventListener('focus', check)
    window.addEventListener('pageshow', check)
    return () => {
      window.removeEventListener('storage', check)
      window.removeEventListener('focus', check)
      window.removeEventListener('pageshow', check)
    }
  }, [router])
  */
 useEffect(() => {
  setAllowed(true)
}, [])

  return allowed ? <StudentAttendanceForm /> : null
}

function StudentAttendanceForm() {
  const [attendanceCode, setAttendanceCode] = useState('')
  const [studentStatus, setStudentStatus] = useState<PreflightResponse | null>(
    null,
  )
  const [studentError, setStudentError] = useState('')
  const [studentBusy, setStudentBusy] = useState(false)

  const [rollClaim, setRollClaim] = useState('')
  const [cameraOpen, setCameraOpen] = useState(false)
  const [faceResult, setFaceResult] = useState<FaceVerifyResponse | null>(null)
  const [faceBusy, setFaceBusy] = useState(false)

  const [gestureOpen, setGestureOpen] = useState(false)
  const [gestureResult, setGestureResult] =
    useState<GestureVerifyResponse | null>(null)
  const [liveGesture, setLiveGesture] = useState('Waiting for camera…')
  const [gestureProgress, setGestureProgress] = useState(0)

  const [submittingAttendance, setSubmittingAttendance] = useState(false)
  const [attendanceResult, setAttendanceResult] = useState<{
    status: string
    message: string
  } | null>(null)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  useEffect(() => {
    if (!cameraOpen && !gestureOpen) return
    let cancelled = false
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.play().catch(() => {})
        }
      })
      .catch((err) => {
        setStudentError(`Camera unavailable: ${err.message}`)
        setCameraOpen(false)
        setGestureOpen(false)
      })
    return () => {
      cancelled = true
      streamRef.current?.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
  }, [cameraOpen, gestureOpen])

  useEffect(() => {
    if (!gestureOpen || faceResult?.status !== 'candidate_match') return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null
    let streak = 0
    let inFlight = false
    setGestureResult(null)
    setGestureProgress(0)
    setLiveGesture('Starting live gesture detection…')

    const run = async () => {
      if (cancelled || inFlight) return
      const video = videoRef.current
      if (!video || !video.videoWidth) {
        timer = setTimeout(run, 500)
        return
      }
      inFlight = true
      try {
        const canvas = document.createElement('canvas')
        const scale = Math.min(1, 480 / video.videoWidth)
        canvas.width = Math.round(video.videoWidth * scale)
        canvas.height = Math.round(video.videoHeight * scale)
        canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/jpeg', 0.72),
        )
        if (!blob) throw new Error('Camera frame could not be captured')
        const position = await getCurrentPosition()
        const form = new FormData()
        form.append('code', attendanceCode)
        form.append('roll_number', rollClaim.trim())
        form.append('latitude', String(position.coords.latitude))
        form.append('longitude', String(position.coords.longitude))
        form.append('accuracy_m', String(position.coords.accuracy))
        form.append('image', blob, 'live-frame.jpg')
        form.append('verification_token', faceResult.verification_token || '')

        const response = await fetch(`${API_BASE}/api/student/verify-gesture`, {
          method: 'POST',
          body: form,
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) {
          throw new Error(data.detail || 'Gesture detection failed')
        }
        if (cancelled) return
        const matched = data.status === 'gesture_match'
        streak = data.consistent_frames ?? (matched ? streak + 1 : 0)
        setGestureProgress(streak)
        setLiveGesture(
          `Detected: ${gestureLabel(data.detected)} · Expected: ${gestureLabel(data.expected)}`,
        )
        if (streak >= 3) {
          setGestureResult(data)
          setGestureOpen(false)
          return
        }
      } catch (err) {
        if (!cancelled) {
          streak = 0
          setGestureProgress(0)
          setLiveGesture(
            `Detection issue: ${err instanceof Error ? err.message : 'Error'}`,
          )
        }
      } finally {
        inFlight = false
      }
      if (!cancelled) timer = setTimeout(run, 650)
    }

    timer = setTimeout(run, 900)
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [gestureOpen, faceResult?.status, faceResult?.verification_token, attendanceCode, rollClaim])

  async function validateStudentCode(e: React.FormEvent) {
    e.preventDefault()
    setStudentError('')
    setStudentStatus(null)
    setFaceResult(null)
    setCameraOpen(false)
    setGestureResult(null)
    setGestureOpen(false)
    setAttendanceResult(null)
    setStudentBusy(true)
    try {
      const position = await getCurrentPosition()
      const response = await fetch(`${API_BASE}/api/student/validate-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: attendanceCode,
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy_m: position.coords.accuracy,
        }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.detail || 'Validation failed')
      setStudentStatus(result)
    } catch (err) {
      setStudentError(
        err instanceof Error ? err.message : 'Unable to verify location.',
      )
    } finally {
      setStudentBusy(false)
    }
  }

  async function captureAndVerify() {
    setStudentError('')
    setFaceResult(null)
    setFaceBusy(true)
    try {
      if (!rollClaim.trim()) throw new Error('Enter your registered roll number')
      const video = videoRef.current
      if (!video || !video.videoWidth) throw new Error('Camera is not ready')
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 800 / video.videoWidth)
      canvas.width = Math.round(video.videoWidth * scale)
      canvas.height = Math.round(video.videoHeight * scale)
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.85),
      )
      if (!blob) throw new Error('Could not capture image')
      const position = await getCurrentPosition()
      const form = new FormData()
      form.append('code', attendanceCode)
      form.append('roll_number', rollClaim.trim())
      form.append('latitude', String(position.coords.latitude))
      form.append('longitude', String(position.coords.longitude))
      form.append('accuracy_m', String(position.coords.accuracy))
      form.append('image', blob, 'capture.jpg')

      const response = await fetch(`${API_BASE}/api/student/verify-face`, {
        method: 'POST',
        body: form,
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(result.detail || 'Face verification failed')
      }
      setFaceResult(result)
      setCameraOpen(false)
      setGestureResult(null)
      setAttendanceResult(null)
    } catch (err) {
      setStudentError(
        err instanceof Error ? err.message : 'Face verification failed.',
      )
    } finally {
      setFaceBusy(false)
    }
  }

  async function submitAttendance() {
    setSubmittingAttendance(true)
    setStudentError('')
    try {
      if (
        !faceResult?.verification_token ||
        gestureResult?.status !== 'gesture_match'
      ) {
        throw new Error('Complete face and gesture verification first')
      }
      const position = await getCurrentPosition()
      const response = await fetch(`${API_BASE}/api/student/submit-attendance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: attendanceCode,
          roll_number: rollClaim.trim(),
          verification_token: faceResult.verification_token,
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy_m: position.coords.accuracy,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data.detail || 'Attendance submission failed')
      }
      setAttendanceResult(data)
    } catch (err) {
      setStudentError(
        err instanceof Error ? err.message : 'Attendance submission failed.',
      )
    } finally {
      setSubmittingAttendance(false)
    }
  }

  return (
    <main className="bg-login-wash min-h-screen p-4 sm:p-8">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between gap-3">
          <Logo />
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-sm font-medium text-primary shadow-soft hover:bg-accent"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Teacher Portal
            </Link>
            <ThemeToggle />
          </div>
        </div>

        <section className="rounded-3xl border border-border bg-card/95 p-6 shadow-soft backdrop-blur sm:p-8">
          <p className="text-xs font-bold tracking-wider text-primary uppercase">
            Student Attendance
          </p>
          <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">
            Check your attendance code
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Enter the 6-digit code provided by your teacher. Location permission
            is required. No student login is needed.
          </p>

          <form onSubmit={validateStudentCode} className="mt-5 space-y-4">
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Six-digit attendance code
              <input
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="000000"
                value={attendanceCode}
                onChange={(e) => {
                  setAttendanceCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                  setStudentStatus(null)
                  setFaceResult(null)
                  setCameraOpen(false)
                  setGestureResult(null)
                  setGestureOpen(false)
                  setAttendanceResult(null)
                  setStudentError('')
                }}
                required
                className="h-12 rounded-xl border border-input bg-background px-4 font-mono text-lg tracking-widest outline-none focus:border-ring"
              />
            </label>
            <button
              type="submit"
              disabled={studentBusy || attendanceCode.length !== 6}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-soft transition hover:opacity-90 disabled:opacity-50"
            >
              <MapPin className="size-4" aria-hidden="true" />
              {studentBusy
                ? 'Checking code and location…'
                : 'Validate code and location'}
            </button>
          </form>

          {studentError && (
            <p
              role="alert"
              className="mt-4 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            >
              {studentError}
            </p>
          )}

          {studentStatus && (
            <div
              role="status"
              className="mt-4 rounded-xl bg-tint-3 p-4 text-sm text-foreground"
            >
              <p className="font-bold text-present">
                Code and location validated
              </p>
              <p className="mt-1">Class: {studentStatus.class_name}</p>
              <p>
                Expires: {new Date(studentStatus.expires_at).toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {studentStatus.message}
              </p>
            </div>
          )}

          {studentStatus && (
            <div className="mt-6 border-t border-border pt-6">
              <h2 className="text-lg font-bold">Face Verification</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Enter your registered roll number and capture your own face.
              </p>

              <label className="mt-3 flex flex-col gap-1.5 text-sm font-semibold">
                Registered roll number
                <input
                  value={rollClaim}
                  onChange={(e) => {
                    setRollClaim(e.target.value)
                    setFaceResult(null)
                    setGestureResult(null)
                  }}
                  placeholder="Your roll number"
                  required
                  className="h-11 rounded-xl border border-input bg-background px-3.5 text-sm font-normal outline-none focus:border-ring"
                />
              </label>

              {!cameraOpen ? (
                <button
                  type="button"
                  onClick={() => {
                    setFaceResult(null)
                    setCameraOpen(true)
                  }}
                  className="mt-3 inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-soft hover:opacity-90"
                >
                  <Camera className="size-4" aria-hidden="true" />
                  Open camera
                </button>
              ) : (
                <div className="mt-4 rounded-2xl bg-foreground/95 p-4 text-background">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="max-h-80 w-full rounded-xl bg-black object-cover"
                  />
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={faceBusy}
                      onClick={captureAndVerify}
                      className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-60"
                    >
                      {faceBusy ? 'Checking face…' : 'Capture and check face'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCameraOpen(false)}
                      className="rounded-xl border border-white/25 px-4 py-2 text-xs font-semibold text-white"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {faceResult && (
                <div
                  role="status"
                  className={`mt-4 rounded-xl p-4 text-sm ${
                    faceResult.status === 'candidate_match'
                      ? 'bg-tint-3 text-foreground'
                      : 'border border-destructive/30 bg-destructive/10 text-destructive'
                  }`}
                >
                  <p className="font-bold">
                    {faceResult.status === 'candidate_match'
                      ? 'Candidate face match'
                      : 'Teacher review required'}
                  </p>
                  <p className="mt-1 text-xs">{faceResult.message}</p>
                </div>
              )}

              {faceResult?.status === 'candidate_match' && (
                <div className="mt-6 border-t border-border pt-6">
                  <h2 className="text-lg font-bold">
                    Supplementary Hand Gesture
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Show your teacher-assigned gesture (V sign, fist, thumbs up,
                    or open palm). The camera checks frames automatically.
                  </p>

                  {!gestureOpen ? (
                    <button
                      type="button"
                      onClick={() => {
                        setGestureResult(null)
                        setGestureProgress(0)
                        setGestureOpen(true)
                      }}
                      className="mt-3 inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-soft hover:opacity-90"
                    >
                      <ShieldCheck className="size-4" aria-hidden="true" />
                      Start live gesture detection
                    </button>
                  ) : (
                    <div className="mt-4 rounded-2xl bg-foreground/95 p-4 text-background">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="max-h-80 w-full rounded-xl bg-black object-cover"
                      />
                      <p role="status" className="mt-2 text-sm font-medium">
                        {liveGesture}
                      </p>
                      <p className="text-xs opacity-80">
                        Consistent matching frames: {gestureProgress} / 3
                      </p>
                      <button
                        type="button"
                        onClick={() => setGestureOpen(false)}
                        className="mt-3 rounded-xl border border-white/25 px-4 py-2 text-xs font-semibold text-white"
                      >
                        Stop detection
                      </button>
                    </div>
                  )}

                  {gestureResult && (
                    <div
                      role="status"
                      className={`mt-4 rounded-xl p-4 text-sm ${
                        gestureResult.status === 'gesture_match'
                          ? 'bg-tint-3 text-foreground'
                          : 'border border-destructive/30 bg-destructive/10 text-destructive'
                      }`}
                    >
                      <p className="font-bold">
                        {gestureResult.status === 'gesture_match'
                          ? 'Gesture matched'
                          : 'Teacher review required'}
                      </p>
                      <p className="mt-1 text-xs">
                        Expected: {gestureLabel(gestureResult.expected)} ·
                        Detected: {gestureLabel(gestureResult.detected)}
                      </p>
                      <p className="mt-1 text-xs">{gestureResult.message}</p>
                    </div>
                  )}

                  {gestureResult?.status === 'gesture_match' &&
                    !attendanceResult && (
                      <button
                        type="button"
                        disabled={submittingAttendance}
                        onClick={submitAttendance}
                        className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-soft hover:opacity-90 disabled:opacity-60"
                      >
                        <CheckCircle2 className="size-4" aria-hidden="true" />
                        {submittingAttendance
                          ? 'Submitting…'
                          : 'Submit Attendance'}
                      </button>
                    )}

                  {attendanceResult && (
                    <div
                      role="status"
                      className="mt-4 rounded-xl bg-tint-3 p-4 text-sm"
                    >
                      <p className="font-bold text-present">
                        Attendance submitted
                      </p>
                      <p className="mt-1 text-xs">{attendanceResult.message}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
