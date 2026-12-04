-- OPTIONAL migration: run only in the Webilang Supabase SQL editor as an administrator.
-- The allowlist must be populated by an administrator with the teacher's verified auth.users UUID.
-- Do not allow browser users to add themselves to the allowlist.
begin;
create table if not exists public.pedagogical_teachers (
 user_id uuid primary key references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
alter table public.pedagogical_teachers enable row level security;
revoke all on public.pedagogical_teachers from anon, authenticated;
grant select on public.pedagogical_teachers to authenticated;
drop policy if exists pedagogy_teacher_self_read on public.pedagogical_teachers;
create policy pedagogy_teacher_self_read on public.pedagogical_teachers for select to authenticated using (user_id = auth.uid());
create table if not exists public.pedagogical_rules (
 id uuid primary key default gen_random_uuid(),
 teacher_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 context text not null check (char_length(context) between 1 and 500),
 signal text not null check (char_length(signal) between 1 and 300),
 response text not null check (char_length(response) between 1 and 700),
 rationale text not null check (char_length(rationale) between 1 and 700),
 status text not null default 'draft' check (status in ('draft','approved','revoked')),
 created_at timestamptz not null default now(),
 approved_at timestamptz,
 check ((status = 'approved' and approved_at is not null) or status <> 'approved')
);
alter table public.pedagogical_rules enable row level security;
revoke all on public.pedagogical_rules from anon, authenticated;
grant select,insert,update,delete on public.pedagogical_rules to authenticated;
drop policy if exists pedagogy_own_rules on public.pedagogical_rules;
create policy pedagogy_own_rules on public.pedagogical_rules for all to authenticated
using (teacher_id=auth.uid() and exists(select 1 from public.pedagogical_teachers t where t.user_id=auth.uid()))
with check (teacher_id=auth.uid() and exists(select 1 from public.pedagogical_teachers t where t.user_id=auth.uid()));
commit;
-- Then, as an administrator, verify the intended teacher's UUID in Auth > Users.
-- insert into public.pedagogical_teachers(user_id) values ('VERIFIED-TEACHER-UUID'::uuid);
-- Client cloud sync is intentionally not enabled until the migration and authorization are verified.
