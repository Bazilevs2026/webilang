-- Webilang student-specific history derived from privately saved transcripts.
-- Run once in Supabase SQL Editor. Existing lessons and learner notes remain unchanged.
begin;
create table if not exists public.webilang_lesson_learning_history (
 teacher_id uuid not null references auth.users(id) on delete cascade,
 lesson_id uuid not null references public.webilang_saved_lessons(id) on delete cascade,
 profile_key text not null,
 speaker text not null check (char_length(speaker) between 1 and 120),
 summary text not null check (char_length(summary) between 1 and 1000),
 created_at timestamptz not null default now(),
 primary key (teacher_id, lesson_id, profile_key),
 foreign key (teacher_id, profile_key) references public.webilang_classroom_learner_memory(teacher_id, profile_key) on delete cascade
);
create index if not exists webilang_lesson_history_profile_idx on public.webilang_lesson_learning_history(teacher_id,profile_key,created_at desc);
alter table public.webilang_lesson_learning_history enable row level security;
revoke all on public.webilang_lesson_learning_history from public, anon;
grant select,insert,update,delete on public.webilang_lesson_learning_history to authenticated;
drop policy if exists "Teacher owns reviewed lesson history" on public.webilang_lesson_learning_history;
create policy "Teacher owns reviewed lesson history" on public.webilang_lesson_learning_history
 for all to authenticated
 using (teacher_id=auth.uid() and exists(select 1 from public.webilang_admins a where a.user_id=auth.uid()))
 with check (teacher_id=auth.uid() and exists(select 1 from public.webilang_admins a where a.user_id=auth.uid())
 and exists(select 1 from public.webilang_saved_lessons l where l.id=lesson_id and l.teacher_id=auth.uid() and l.transcript is not null)
 and exists(select 1 from public.webilang_classroom_learner_memory m where m.teacher_id=auth.uid() and m.profile_key=webilang_lesson_learning_history.profile_key));
commit;
