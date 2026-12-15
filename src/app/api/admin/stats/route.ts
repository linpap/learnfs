import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { listAllUsers } from '@/lib/supabase/users'

const ADMIN_EMAILS = ['linpap@gmail.com']

export async function GET() {
  const supabase = await createClient()

  // Verify user is authenticated
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Verify user is admin
  const userEmail = user.email?.toLowerCase() || ''
  if (!ADMIN_EMAILS.includes(userEmail)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  try {
    const users = await listAllUsers()
    const totalUsers = users.length

    // Get premium users count
    const { count: premiumUsers, error } = await createAdminClient()
      .from('learnfs_user_premium')
      .select('*', { count: 'exact', head: true })
      .eq('is_active', true)
      .or(`subscription_end.is.null,subscription_end.gt.${new Date().toISOString()}`)

    if (error) throw error

    // Get users who signed up this month
    const startOfMonth = new Date()
    startOfMonth.setDate(1)
    startOfMonth.setHours(0, 0, 0, 0)

    const thisMonthSignups = users.filter((u) => new Date(u.created_at) >= startOfMonth).length

    // Get recent signups (last 5)
    const recentUsers = users.slice(0, 5)

    return NextResponse.json({
      totalUsers: totalUsers || 0,
      premiumUsers: premiumUsers || 0,
      freeUsers: (totalUsers || 0) - (premiumUsers || 0),
      thisMonthSignups: thisMonthSignups || 0,
      recentUsers: recentUsers || [],
    })
  } catch (error) {
    console.error('Admin stats error:', error)
    return NextResponse.json({ error: 'Failed to fetch stats' }, { status: 500 })
  }
}
