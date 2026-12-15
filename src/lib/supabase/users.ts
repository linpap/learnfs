import { createAdminClient } from './admin'

export interface UserRow {
  id: string
  email: string
  created_at: string
}

/** All registered users, newest first. Server-side only (service role). */
export async function listAllUsers(): Promise<UserRow[]> {
  const admin = createAdminClient()
  const users: UserRow[] = []

  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw error
    users.push(...data.users.map((u) => ({ id: u.id, email: u.email || '', created_at: u.created_at })))
    if (data.users.length < 1000) break
  }

  return users.sort((a, b) => b.created_at.localeCompare(a.created_at))
}
