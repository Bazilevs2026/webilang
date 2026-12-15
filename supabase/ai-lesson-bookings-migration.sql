-- Student-booked supervised Lukas pilot. Run once in the Webilang Supabase SQL Editor.
begin;
create table if not exists public.webilang_ai_bookings (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references auth.users(id) on delete cascade,
 student_name text not null check (char_length(student_name) between 1 and 100),
 level text not null check (level in ('A1','A2','B1','B2','C1','C2')),
 module text not null check (module in ('art-lab','jobs','happiness','gender-roles','video-games','free')),
 focus text not null check (focus in ('reading','watching','speaking','language','teacher-choice')),
 request text not null default '' check (char_length(request)<=500),
 starts_at timestamptz not null,
 timezone text not null check (char_length(timezone) between 1 and 100),
 minutes integer not null default 30 check (minutes=30),
 status text not null default 'requested' check (status in ('requested','approved','declined','cancelled','completed')),
 teacher_id uuid references auth.users(id),
 invite_url text,
 invite_published_at timestamptz,
 created_at timestamptz not null default now()
);
create index if not exists webilang_booking_student_date on public.webilang_ai_bookings(student_id,starts_at);
create index if not exists webilang_booking_status_date on public.webilang_ai_bookings(status,starts_at);
alter table public.webilang_ai_bookings enable row level security;
revoke all on public.webilang_ai_bookings from public,anon,authenticated;
grant select on public.webilang_ai_bookings to authenticated;
drop policy if exists "Read own bookings or administrator" on public.webilang_ai_bookings;
create policy "Read own bookings or administrator" on public.webilang_ai_bookings for select to authenticated using (
 student_id=auth.uid() or exists(select 1 from public.webilang_admins a where a.user_id=auth.uid())
);
create or replace function public.webilang_booking_request(p_module text,p_focus text,p_request text,p_start timestamptz,p_timezone text)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); who text; lvl text; new_id uuid;
begin
 if uid is null then raise exception 'Sign in first'; end if;
 select display_name,english_level into who,lvl from public.student_profiles where user_id=uid;
 if not found then raise exception 'Complete your Webilang student profile first'; end if;
 if p_start is null or p_start<now()+interval '10 minutes' or p_start>now()+interval '60 days' then raise exception 'Choose a time 10 minutes to 60 days in the future'; end if;
 if p_timezone is null or not exists(select 1 from pg_catalog.pg_timezone_names where name=p_timezone) then raise exception 'Invalid time zone'; end if;
 perform pg_catalog.pg_advisory_xact_lock(1947390282);
 if (select count(*) from public.webilang_ai_bookings where student_id=uid and status in ('requested','approved') and starts_at>now())>=3 then raise exception 'Pilot limit: three upcoming requests or bookings'; end if;
 if exists(select 1 from public.webilang_ai_bookings where student_id=uid and status in ('requested','approved') and starts_at<p_start+interval '30 minutes' and starts_at+interval '30 minutes'>p_start) then raise exception 'You already have an overlapping request'; end if;
 insert into public.webilang_ai_bookings(student_id,student_name,level,module,focus,request,starts_at,timezone)
 values(uid,left(coalesce(nullif(trim(who),''),'Student'),100),case when lvl in ('A1','A2','B1','B2','C1','C2') then lvl else 'B1' end,p_module,p_focus,left(coalesce(p_request,''),500),p_start,p_timezone) returning id into new_id;
 return new_id;
end;$$;
create or replace function public.webilang_booking_student_cancel(p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 update public.webilang_ai_bookings set status='cancelled',invite_url=null,invite_published_at=null where id=p_id and student_id=auth.uid() and status in ('requested','approved') and starts_at>now() returning id into touched;
 return touched is not null;
end;$$;
create or replace function public.webilang_booking_admin_action(p_id uuid,p_action text,p_link text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); b public.webilang_ai_bookings; touched uuid;
begin
 if uid is null or not exists(select 1 from public.webilang_admins where user_id=uid) then raise exception 'Administrator access required'; end if;
 perform pg_catalog.pg_advisory_xact_lock(1947390282);
 select * into b from public.webilang_ai_bookings where id=p_id for update;
 if not found then return false; end if;
 if p_action='approve' and b.status='requested' and b.starts_at>now() then
  if exists(select 1 from public.webilang_ai_bookings where id<>p_id and status='approved' and starts_at<b.starts_at+interval '30 minutes' and starts_at+interval '30 minutes'>b.starts_at) then raise exception 'Lukas already has an approved lesson at this time'; end if;
  update public.webilang_ai_bookings set status='approved',teacher_id=uid where id=p_id returning id into touched;
 elsif p_action='decline' and b.status='requested' then
  update public.webilang_ai_bookings set status='declined',teacher_id=uid where id=p_id returning id into touched;
 elsif p_action='cancel' and b.status='approved' and b.teacher_id=uid then
  update public.webilang_ai_bookings set status='cancelled',invite_url=null,invite_published_at=null where id=p_id returning id into touched;
 elsif p_action='complete' and b.status='approved' and b.teacher_id=uid and b.starts_at<=now() then
  update public.webilang_ai_bookings set status='completed',invite_url=null,invite_published_at=null where id=p_id returning id into touched;
 elsif p_action='publish' and b.status='approved' and b.teacher_id=uid and b.starts_at<=now()+interval '20 hours' and b.starts_at+interval '30 minutes'>now() then
  if p_link is null or char_length(p_link)>4000 or p_link !~ '^https://(webilang-git-test-qwen-webilang[.]vercel[.]app|webilang[.]vercel[.]app)/(join[?]i=[A-Za-z0-9_-]+|webilang-global/webilang-classroom[.]html[?]invite=[A-Za-z0-9_.-]+)(&[^[:space:]#]*)?$' then raise exception 'Paste a real Webilang student invitation link'; end if;
  update public.webilang_ai_bookings set invite_url=p_link,invite_published_at=now() where id=p_id returning id into touched;
 end if;
 return touched is not null;
end;$$;
revoke all on function public.webilang_booking_request(text,text,text,timestamptz,text) from public,anon,authenticated;
revoke all on function public.webilang_booking_student_cancel(uuid) from public,anon,authenticated;
revoke all on function public.webilang_booking_admin_action(uuid,text,text) from public,anon,authenticated;
grant execute on function public.webilang_booking_request(text,text,text,timestamptz,text) to authenticated;
grant execute on function public.webilang_booking_student_cancel(uuid) to authenticated;
grant execute on function public.webilang_booking_admin_action(uuid,text,text) to authenticated;
commit;
