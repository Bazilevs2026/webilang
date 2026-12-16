-- Independent Lukas invitation pilot. Apply after private AI lesson migrations.
begin;
create table if not exists public.webilang_lukas_invites (
 id uuid primary key default gen_random_uuid(),
 teacher_id uuid not null references auth.users(id),
 email text not null,
 topic text not null check(char_length(topic) between 1 and 120),
 brief text not null check(char_length(brief)<=2500),
 module text not null check(module='art-value'),
 level text not null check(level in ('A1','A2','B1','B2','C1','C2')),
 minutes integer not null check(minutes=21),
 starts_at timestamptz,
 timezone text not null,
 created_at timestamptz not null default now(),
 student_id uuid references auth.users(id),
 session_id uuid unique,
 expires_at timestamptz,
 ended_at timestamptz,
 calls integer not null default 0,
 joins integer not null default 0,
 video_tokens integer not null default 0,
 realtime_tokens integer not null default 0
);
alter table public.webilang_lukas_invites enable row level security;
revoke all on public.webilang_lukas_invites from public,anon,authenticated;
create or replace function public.webilang_lukas_schedule(p_email text,p_topic text,p_brief text,p_level text,p_start timestamptz,p_timezone text)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); result uuid;
begin
 if uid is null or not exists(select 1 from public.webilang_admins where user_id=uid) then raise exception 'Administrator required'; end if;
 if p_email is null or char_length(p_email)>254 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'Invalid email'; end if;
 if p_start is not null and (p_start<now() or p_start>now()+interval '60 days') then raise exception 'Invalid start time'; end if;
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=p_timezone) then raise exception 'Invalid timezone'; end if;
 perform pg_catalog.pg_advisory_xact_lock(1947390283);
 if (select count(*) from public.webilang_lukas_invites where teacher_id=uid and created_at>now()-interval '1 day')>=20 then raise exception 'Daily invitation limit'; end if;
 insert into public.webilang_lukas_invites(teacher_id,email,topic,brief,module,level,minutes,starts_at,timezone)
 values(uid,lower(trim(p_email)),p_topic,p_brief,'art-value',p_level,21,p_start,p_timezone) returning id into result;
 return result;
end;$$;
create or replace function public.webilang_lukas_access(p_id uuid,p_activate boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); b public.webilang_lukas_invites; mail text;
begin
 select lower(email) into mail from auth.users where id=uid and email_confirmed_at is not null;
 select * into b from public.webilang_lukas_invites where id=p_id for update;
 if not found or uid is null or mail is null or mail<>b.email then return jsonb_build_object('status','denied'); end if;
 if b.session_id is not null then return jsonb_build_object('status','used'); end if;
 if now()>coalesce(b.starts_at+interval '15 minutes',b.created_at+interval '24 hours') then return jsonb_build_object('status','expired'); end if;
 if b.starts_at is not null and now()<b.starts_at then return jsonb_build_object('status','waiting','startsAt',b.starts_at,'topic',b.topic); end if;
 if not p_activate then return jsonb_build_object('status','ready','topic',b.topic); end if;
 perform pg_catalog.pg_advisory_xact_lock(1947390284);
 if exists(select 1 from public.webilang_lukas_invites where student_id=uid and ended_at is null and expires_at>now()) then return jsonb_build_object('status','busy'); end if;
 if (select count(*) from public.webilang_lukas_invites where expires_at>now()-interval '1 day' and session_id is not null)>=10 then return jsonb_build_object('status','capacity'); end if;
 update public.webilang_lukas_invites set student_id=uid,session_id=gen_random_uuid(),expires_at=now()+interval '24 minutes' where id=b.id returning * into b;
 return jsonb_build_object('status','active','id',b.session_id,'owner',uid,'expires',floor(extract(epoch from b.expires_at))::bigint,'topic',b.topic,'brief',b.brief,'level',b.level,'module',b.module,'minutes',b.minutes);
end;$$;
create or replace function public.webilang_lukas_consume(p_id uuid,p_action text)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 if p_action not in ('kostyaJoin','kostyaReply','kostyaTranscribe','kostyaSpeech','lukasVideoToken','lukasRealtimeSession') then return false; end if;
 update public.webilang_lukas_invites set calls=calls+1,joins=joins+case when p_action='kostyaJoin' then 1 else 0 end,video_tokens=video_tokens+case when p_action='lukasVideoToken' then 1 else 0 end,realtime_tokens=realtime_tokens+case when p_action='lukasRealtimeSession' then 1 else 0 end
 where session_id=p_id and student_id=auth.uid() and ended_at is null and expires_at>now() and calls<126
 and (p_action<>'kostyaJoin' or joins<1)
 and (p_action='kostyaJoin' or joins=1)
 and (p_action<>'lukasVideoToken' or video_tokens<1)
 and (p_action<>'lukasRealtimeSession' or realtime_tokens<1)
 returning id into touched;
 return touched is not null;
end;$$;
create or replace function public.webilang_lukas_end(p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 update public.webilang_lukas_invites set ended_at=coalesce(ended_at,now()) where session_id=p_id and student_id=auth.uid() returning id into touched;
 return touched is not null;
end;$$;
revoke all on function public.webilang_lukas_schedule(text,text,text,text,timestamptz,text),public.webilang_lukas_access(uuid,boolean),public.webilang_lukas_consume(uuid,text),public.webilang_lukas_end(uuid) from public,anon,authenticated;
grant execute on function public.webilang_lukas_schedule(text,text,text,text,timestamptz,text),public.webilang_lukas_access(uuid,boolean),public.webilang_lukas_consume(uuid,text),public.webilang_lukas_end(uuid) to authenticated;
commit;
