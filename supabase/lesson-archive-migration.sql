-- Run once in the existing Webilang Supabase SQL Editor.
-- Private saved lessons. No public links, no service-role key in the browser.
begin;
create table if not exists public.webilang_saved_lessons (
 id uuid primary key default gen_random_uuid(),
 teacher_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 source_key text not null check (char_length(source_key) between 1 and 200),
 topic text not null check (char_length(topic) between 1 and 160),
 lesson_date timestamptz not null default now(),
 transcript text check (octet_length(transcript) <= 2097152),
 created_at timestamptz not null default now(),
 unique(teacher_id,source_key)
);
alter table public.webilang_saved_lessons enable row level security;
revoke all on public.webilang_saved_lessons from anon, authenticated;
grant select,insert,update,delete on public.webilang_saved_lessons to authenticated;
drop policy if exists webilang_saved_lessons_owner on public.webilang_saved_lessons;
create policy webilang_saved_lessons_owner on public.webilang_saved_lessons for all to authenticated
using (teacher_id=auth.uid() and exists(select 1 from public.webilang_admins a where a.user_id=auth.uid()))
with check (teacher_id=auth.uid() and exists(select 1 from public.webilang_admins a where a.user_id=auth.uid()));
insert into storage.buckets(id,name,public,allowed_mime_types)
values ('webilang-lesson-videos','webilang-lesson-videos',false,array['video/mp4','video/webm','video/quicktime'])
on conflict(id) do nothing;
-- Scope every storage operation to the owner's folder and an existing owned lesson.
drop policy if exists webilang_lesson_video_owner on storage.objects;
create policy webilang_lesson_video_owner on storage.objects for all to authenticated
using (bucket_id='webilang-lesson-videos' and (storage.foldername(name))[1]=auth.uid()::text
 and exists(select 1 from public.webilang_saved_lessons l where l.teacher_id=auth.uid() and l.id::text=(storage.foldername(name))[2]))
with check (bucket_id='webilang-lesson-videos' and (storage.foldername(name))[1]=auth.uid()::text
 and exists(select 1 from public.webilang_saved_lessons l where l.teacher_id=auth.uid() and l.id::text=(storage.foldername(name))[2])
 and exists(select 1 from public.webilang_admins a where a.user_id=auth.uid()));
commit;
