-- Teach AI: private, teacher-owned classroom teaching preferences.
-- Run once in the Webilang project SQL Editor. Uses existing webilang_admins allowlist.
begin;
create table if not exists public.webilang_classroom_teaching_rules (
 id uuid primary key default gen_random_uuid(),
 teacher_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 scope text not null check (scope in ('all','chaz','kostya','nova')),
 instruction text not null check (char_length(btrim(instruction)) between 1 and 400),
 enabled boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists webilang_teaching_rules_owner on public.webilang_classroom_teaching_rules(teacher_id,updated_at desc);
alter table public.webilang_classroom_teaching_rules enable row level security;
revoke all on public.webilang_classroom_teaching_rules from public,anon,authenticated;
grant select,insert,update,delete on public.webilang_classroom_teaching_rules to authenticated;
drop policy if exists teaching_rule_owner on public.webilang_classroom_teaching_rules;
create policy teaching_rule_owner on public.webilang_classroom_teaching_rules for all to authenticated
using (teacher_id=auth.uid() and exists(select 1 from public.webilang_admins a where a.user_id=auth.uid()))
with check (teacher_id=auth.uid() and exists(select 1 from public.webilang_admins a where a.user_id=auth.uid()));
commit;
