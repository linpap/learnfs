import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

// Called daily by Vercel Cron (vercel.json). Supabase pauses idle free
// projects, and this one also backs study-ai and study-python.
export async function GET() {
  const { error } = await createAdminClient()
    .from('learnfs_user_premium')
    .select('user_id')
    .limit(1)

  if (error) {
    console.error('Keep-alive failed:', error)
    return NextResponse.json({ ok: false }, { status: 500 })
  }

  return NextResponse.json({ ok: true, at: new Date().toISOString() })
}
