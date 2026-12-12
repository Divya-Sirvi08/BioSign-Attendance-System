export const API_BASE = process.env.NEXT_PUBLIC_API_URL || ''

const TOKEN_KEY = 'biosign_token'
const USERNAME_KEY = 'biosign_username'

export const GESTURES = [
  ['v_sign', 'V sign'],
  ['fist', 'Fist'],
  ['thumbs_up', 'Thumbs up'],
  ['open_palm', 'Open palm'],
] as const

export type GestureId = (typeof GESTURES)[number][0]

export function gestureLabel(value: string | null | undefined): string {
  return GESTURES.find(([id]) => id === value)?.[1] ?? 'Not assigned'
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function getAuthSession(): { token: string; username: string } {
  if (typeof window === 'undefined') return { token: '', username: '' }
  const token =
    sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || ''
  const username =
    sessionStorage.getItem(USERNAME_KEY) || localStorage.getItem(USERNAME_KEY) || ''
  return { token, username }
}

export function saveAuthSession(token: string, username: string, remember = false) {
  if (typeof window === 'undefined') return
  sessionStorage.setItem(TOKEN_KEY, token)
  sessionStorage.setItem(USERNAME_KEY, username)
  if (remember) {
    localStorage.setItem(TOKEN_KEY, token)
    localStorage.setItem(USERNAME_KEY, username)
  } else {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USERNAME_KEY)
  }
}

export function clearAuthSession() {
  if (typeof window === 'undefined') return
  sessionStorage.removeItem(TOKEN_KEY)
  sessionStorage.removeItem(USERNAME_KEY)
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USERNAME_KEY)
}

export function mediaUrl(path: string | null | undefined): string {
  if (!path) return ''
  return `${API_BASE}${path}`
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { auth?: boolean } = {},
): Promise<T> {
  const { auth = true, headers: extraHeaders, ...rest } = options
  const headers = new Headers(extraHeaders)
  if (auth) {
    const { token } = getAuthSession()
    if (token) {
      headers.set('Authorization', `Bearer ${token}`)
    }
  }
  const response = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers,
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const detail =
      typeof data?.detail === 'string'
        ? data.detail
        : Array.isArray(data?.detail)
          ? data.detail.map((d: { msg?: string }) => d.msg).filter(Boolean).join(', ')
          : data === null && response.status >= 500
            ? 'Cannot reach the BioSign backend at http://127.0.0.1:8000. Start uvicorn in backend/ and try again.'
            : 'Request failed'
    if (response.status === 401 && auth) {
      clearAuthSession()
    }
    throw new ApiError(detail || 'Request failed', response.status)
  }
  return (data ?? {}) as T
}

export function getCurrentPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Location services are not supported by this browser.'))
      return
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 20000,
      maximumAge: 0,
    })
  })
}

export type ClassItem = {
  id: number
  name: string
  subject?: string | null
  student_count: number
}

export type StudentItem = {
  id: number
  roll_number: string
  name: string
  archived: boolean
  gesture: string | null
  photo_url: string | null
}

export type SessionItem = {
  id: number
  class_id: number
  code: string
  created_at: string
  expires_at: string
  radius_m: number
  face_count: number
  image_url: string
  status: 'active' | 'expired' | 'closed' | 'finalized' | string
  estimated_headcount?: number
  person_count: number | null
  confirmed_count: number | null
  detection_method: string | null
  annotated_image_url: string | null
}

export type VisibilityEvent = {
  session_id: number
  archived: boolean
  reason: string
  teacher: string
  changed_at: string
}

export type WorkflowState = {
  status: string
  archived: boolean
  present: number
  absent: number
  pending: number
  confirmed: number | null
  estimated: number
  difference: number | null
  history: Array<{
    action: string
    reason: string
    date: string
  }>
}

export type ReportRow = AttendanceRow & {
  session_id: number
  date: string
  estimated_headcount: number
}

export type HeadcountAuditItem = {
  previous_count: number | null
  confirmed_count: number
  reason: string
  recorded_at: string
}

export type AttendanceRow = {
  student_id: number
  roll_number: string
  name: string
  status: 'submitted' | 'not_submitted' | string
  submitted_at: string | null
  final_status: 'present' | 'absent' | 'not_finalized' | string
  decided_at: string | null
}

export type AttendanceAuditItem = {
  id: number
  student_id: number
  roll_number: string
  student_name: string
  teacher: string
  previous_status: string | null
  new_status: string
  reason: string
  changed_at: string
}
