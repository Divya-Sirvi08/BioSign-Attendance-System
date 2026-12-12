export type DashboardStats = {
  classes: number
  students: number
  present: number
  absent: number
}

export type SessionRow = {
  id: string
  classId: number
  className: string
  headcount: number
  date: string
  present: number
  total: number
  status: string
}

export const emptyStats: DashboardStats = {
  classes: 0,
  students: 0,
  present: 0,
  absent: 0,
}
