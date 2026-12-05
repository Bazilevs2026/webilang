-- Stage 1 private AI lesson pilot. Apply once in the Webilang Supabase SQL Editor.
-- No service-role key in the browser or Vercel. All quota changes are atomic.
begin;
create table if not exists public.webilang_ai_lesson_sessions (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references auth.users(id) on delete cascade,
 minutes integer not null check (minutes in (15,30)),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 ended_at timestamptz,
 calls integer not null default 0,
 avatar_joins integer not null default 0
);
create index if not exists webilang_ai_lesson_student_date on public.webilang_ai_lesson_sessions(student_id,created_at);
alter table public.webilang_ai_lesson_sessions enable row level security;
revoke all on public.webilang_ai_lesson_sessions from public,anon,authenticated;
create or replace function public.webilang_ai_lesson_reserve(p_minutes integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); entry public.webilang_ai_lesson_sessions; day_start timestamptz:=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC';
begin
 if uid is null or not exists(select 1 from public.student_profiles where user_id=uid) then
  raise exception 'Complete your Webilang student profile first';
 end if;
 if p_minutes is null or p_minutes not in (15,30) then raise exception 'Choose a 15 or 30 minute lesson'; end if;
 -- Serialize reservation across accounts to enforce a global pilot cap.
 perform pg_catalog.pg_advisory_xact_lock(1947390281);
 if exists(select 1 from public.webilang_ai_lesson_sessions where student_id=uid and ended_at is null and expires_at>now()) then raise exception 'A private AI lesson is already active. End it or wait for its time limit'; end if;
 if (select count(*) from public.webilang_ai_lesson_sessions where student_id=uid and created_at>=day_start)>=2 then raise exception 'Daily limit: two private AI lessons'; end if;
 if (select count(*) from public.webilang_ai_lesson_sessions where created_at>=day_start)>=10 then raise exception 'The daily AI lesson pilot capacity has been reached'; end if;
 insert into public.webilang_ai_lesson_sessions(student_id,minutes,expires_at) values(uid,p_minutes,now()+make_interval(mins=>p_minutes)) returning * into entry;
 return jsonb_build_object('id',entry.id,'owner',uid,'expires',floor(extract(epoch from entry.expires_at))::bigint);
end;$$;
create or replace function public.webilang_ai_lesson_consume(p_id uuid,p_action text)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); touched uuid;
begin
 if uid is null or p_action is null or p_action not in ('kostyaJoin','kostyaReply','kostyaTranscribe','kostyaSpeech') then return false; end if;
 update public.webilang_ai_lesson_sessions set calls=calls+1,avatar_joins=avatar_joins+case when p_action='kostyaJoin' then 1 else 0 end
 where id=p_id and student_id=uid and ended_at is null and expires_at>now()
 and calls<minutes*6 and ((p_action='kostyaJoin' and avatar_joins<1) or (p_action<>'kostyaJoin' and avatar_joins=1))
 returning id into touched;
 return touched is not null;
end;$$;
create or replace function public.webilang_ai_lesson_end(p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 if auth.uid() is null then return false; end if;
 update public.webilang_ai_lesson_sessions set ended_at=coalesce(ended_at,now()) where id=p_id and student_id=auth.uid() returning id into touched;
 return touched is not null;
end;$$;
revoke all on function public.webilang_ai_lesson_reserve(integer) from public,anon,authenticated;
revoke all on function public.webilang_ai_lesson_consume(uuid,text) from public,anon,authenticated;
revoke all on function public.webilang_ai_lesson_end(uuid) from public,anon,authenticated;
grant execute on function public.webilang_ai_lesson_reserve(integer) to authenticated;
grant execute on function public.webilang_ai_lesson_consume(uuid,text) to authenticated;
grant execute on function public.webilang_ai_lesson_end(uuid) to authenticated;
commit;
