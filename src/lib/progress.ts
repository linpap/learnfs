import { createClient } from '@/lib/supabase/client';

const TABLE = 'learnfs_user_progress';
const LOCAL_KEY = 'learnfs-progress';

type LocalProgress = Record<string, { score: number; completedAt: string }>;

function readLocal(): LocalProgress {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}');
  } catch {
    return {};
  }
}

/** Completed lessons: from the account when signed in, otherwise this browser. */
export async function loadCompletedLessons(userId?: string): Promise<Record<number, boolean>> {
  const supabase = createClient();
  let ids = Object.keys(readLocal()).map(Number);

  if (userId && supabase) {
    const { data, error } = await supabase.from(TABLE).select('lesson_id').eq('user_id', userId);
    if (error) console.error('Failed to load progress:', error);
    ids = ids.concat((data || []).map((row: { lesson_id: number }) => row.lesson_id));
  }
  return Object.fromEntries(ids.map((id) => [id, true]));
}

export async function saveLessonCompleted(lessonId: number, score: number, userId?: string) {
  const supabase = createClient();
  const completedAt = new Date().toISOString();

  if (userId && supabase) {
    const { error } = await supabase
      .from(TABLE)
      .upsert({ user_id: userId, lesson_id: lessonId, score, completed_at: completedAt });
    if (!error) return;
    console.error('Failed to save progress, keeping it in this browser:', error);
  }
  localStorage.setItem(LOCAL_KEY, JSON.stringify({ ...readLocal(), [lessonId]: { score, completedAt } }));
}

/** Moves progress made before signing in to the account. */
export async function migrateLocalProgress(userId: string) {
  const supabase = createClient();
  const entries = Object.entries(readLocal());
  if (!supabase || entries.length === 0) return;

  const { error } = await supabase.from(TABLE).upsert(
    entries.map(([lessonId, p]) => ({
      user_id: userId,
      lesson_id: Number(lessonId),
      score: p.score,
      completed_at: p.completedAt,
    })),
    { ignoreDuplicates: true }
  );
  if (error) {
    console.error('Failed to migrate local progress:', error);
    return;
  }
  localStorage.removeItem(LOCAL_KEY);
}
