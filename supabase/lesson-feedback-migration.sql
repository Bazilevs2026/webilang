-- Run once in Webilang Supabase SQL Editor. Private student feedback inbox.
begin;
create table if not exists public.webilang_lesson_feedback (
 id uuid primary key default gen_random_uuid(),
 teacher_id uuid not null references auth.users(id) on delete cascade,
 student_id uuid not null references auth.users(id) on delete cascade,
 topic text not null check (char_length(topic) between 1 and 160),
 feedback text not null check (char_length(feedback) between 1 and 24000),
 created_at timestamptz not null default now()
);
alter table public.webilang_lesson_feedback enable row level security;
revoke all on public.webilang_lesson_feedback from anon, authenticated;
grant select, delete on public.webilang_lesson_feedback to authenticated;
drop policy if exists lesson_feedback_read on public.webilang_lesson_feedback;
create policy lesson_feedback_read on public.webilang_lesson_feedback for select to authenticated
using (student_id=auth.uid() or (teacher_id=auth.uid() and exists(select 1 from public.webilang_admins a where a.user_id=auth.uid())));
drop policy if exists lesson_feedback_delete on public.webilang_lesson_feedback;
create policy lesson_feedback_delete on public.webilang_lesson_feedback for delete to authenticated
using (student_id=auth.uid() or (teacher_id=auth.uid() and exists(select 1 from public.webilang_admins a where a.user_id=auth.uid())));
create or replace function public.webilang_send_lesson_feedback(p_email text,p_topic text,p_feedback text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare recipient uuid; sender uuid := auth.uid(); entry uuid;
begin
 if sender is null or not exists(select 1 from public.webilang_admins a where a.user_id=sender) then
  raise exception 'Teacher authorization required';
 end if;
 if p_email is null or char_length(p_email)>320 or p_topic is null or char_length(trim(p_topic)) not between 1 and 160 or p_feedback is null or char_length(trim(p_feedback)) not between 1 and 24000 then
  raise exception 'Invalid feedback details';
 end if;
 select u.id into recipient from auth.users u where lower(u.email)=lower(trim(p_email)) and u.email_confirmed_at is not null limit 1;
 if recipient is null then raise exception 'No verified Webilang account for this email'; end if;
 insert into public.webilang_lesson_feedback(teacher_id,student_id,topic,feedback) values(sender,recipient,trim(p_topic),trim(p_feedback)) returning id into entry;
 return entry;
end;
$$;
revoke all on function public.webilang_send_lesson_feedback(text,text,text) from public, anon, authenticated;
grant execute on function public.webilang_send_lesson_feedback(text,text,text) to authenticated;
commit;
