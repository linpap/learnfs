-- LearnFS lesson progress. user_progress belongs to study-ai, whose lesson
-- numbers overlap with ours.
create table public.learnfs_user_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id integer not null,
  score integer not null check (score between 0 and 100),
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

alter table public.learnfs_user_progress enable row level security;
revoke all on public.learnfs_user_progress from anon, authenticated;
grant select, insert, update on public.learnfs_user_progress to authenticated;
grant all on public.learnfs_user_progress to service_role;

create policy "Users can view own LearnFS progress" on public.learnfs_user_progress
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can add own LearnFS progress" on public.learnfs_user_progress
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update own LearnFS progress" on public.learnfs_user_progress
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

notify pgrst, 'reload schema';
