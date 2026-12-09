-- Classroom learner continuity. Apply in Supabase SQL Editor.
begin;
create table if not exists public.webilang_classroom_learner_memory (
 teacher_id uuid not null references auth.users(id) on delete cascade,
 profile_key text not null check (char_length(profile_key) between 8 and 100),
 name text not null check (char_length(name) between 1 and 60),
 note text not null default '' check (char_length(note)<=1000),
 previous_lesson text not null default '' check (char_length(previous_lesson)<=1000),
 updated_at timestamptz not null default now(),
 primary key(teacher_id,profile_key)
);
alter table public.webilang_classroom_learner_memory enable row level security;
revoke all on public.webilang_classroom_learner_memory from public,anon,authenticated;
grant select,insert,update,delete on public.webilang_classroom_learner_memory to authenticated;
drop policy if exists classroom_learner_owner on public.webilang_classroom_learner_memory;
create policy classroom_learner_owner on public.webilang_classroom_learner_memory for all to authenticated
using (teacher_id=auth.uid() and exists(select 1 from public.webilang_admins a where a.user_id=auth.uid()))
with check (teacher_id=auth.uid() and exists(select 1 from public.webilang_admins a where a.user_id=auth.uid()));
commit;
