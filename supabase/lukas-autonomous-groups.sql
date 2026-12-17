-- Autonomous Lukas group pilot: private invitations and a single learner-hosted AI runtime.
-- Run after the existing Webilang admin table is available.
begin;
create table if not exists public.webilang_lukas_groups(
 id uuid primary key default gen_random_uuid(),
 teacher_id uuid not null references auth.users(id),
 topic text not null check(char_length(topic) between 1 and 120),
 brief text not null check(char_length(brief)<=2500),
 module text not null,
 level text not null check(level in ('A1','A2','B1','B2','C1','C2')),
 language text not null check(language in ('en','ru')),
 minutes integer not null check(minutes in (10,20,40,60)),
 starts_at timestamptz,
 created_at timestamptz not null default now(),
 timezone text not null,
 meeting_id text not null unique,
 coordinator uuid,
 host_id text,
 expires_at timestamptz,
 ended_at timestamptz,
 calls integer not null default 0,
 bot_tokens integer not null default 0,
 video_tokens integer not null default 0,
 realtime_tokens integer not null default 0
);
create table if not exists public.webilang_lukas_group_members(
 invite uuid primary key default gen_random_uuid(),
 group_id uuid not null references public.webilang_lukas_groups(id) on delete cascade,
 email text not null,
 claimed_at timestamptz,
 claim_key uuid,
 unique(group_id,email)
);
alter table public.webilang_lukas_groups enable row level security;
alter table public.webilang_lukas_group_members enable row level security;
revoke all on public.webilang_lukas_groups,public.webilang_lukas_group_members from public,anon,authenticated;
create or replace function public.webilang_lukas_group_supported()
returns boolean language sql stable set search_path='' as $$select true$$;
create or replace function public.webilang_lukas_group_schedule(p_emails text[],p_topic text,p_brief text,p_module text,p_level text,p_language text,p_minutes integer,p_start timestamptz,p_timezone text,p_meeting text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); gid uuid; member_email text; member_invite uuid; result jsonb:='[]'::jsonb;
begin
 if uid is null or not exists(select 1 from public.webilang_admins where user_id=uid) then raise exception 'Administrator required';end if;
 if p_emails is null or cardinality(p_emails) not between 2 and 5 or (select count(distinct lower(trim(x))) from unnest(p_emails) x)<>cardinality(p_emails) then raise exception 'Choose 2–5 distinct recipients';end if;
 if exists(select 1 from unnest(p_emails) x where x is null or char_length(x)>254 or x !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') then raise exception 'Invalid recipient';end if;
 if p_start is not null and (p_start<now() or p_start>now()+interval '60 days') then raise exception 'Invalid start';end if;
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=p_timezone) then raise exception 'Invalid time zone';end if;
 if p_meeting is null or p_meeting !~ '^[a-zA-Z0-9_-]{1,120}$' then raise exception 'Invalid meeting';end if;
 if p_module not in ('jobs','video-games','gender-roles','art-lab','art-value','happiness','russian-transport','russian-introductions','free') then raise exception 'Invalid module';end if;
 perform pg_catalog.pg_advisory_xact_lock(1947390285);
 if (select count(*) from public.webilang_lukas_groups where teacher_id=uid and created_at>now()-interval '1 day')>=10 then raise exception 'Daily group limit';end if;
 insert into public.webilang_lukas_groups(teacher_id,topic,brief,module,level,language,minutes,starts_at,timezone,meeting_id)
 values(uid,p_topic,p_brief,p_module,p_level,p_language,p_minutes,p_start,p_timezone,p_meeting) returning id into gid;
 foreach member_email in array p_emails loop
 insert into public.webilang_lukas_group_members(group_id,email) values(gid,lower(trim(member_email))) returning webilang_lukas_group_members.invite into member_invite;
 result:=result||jsonb_build_array(jsonb_build_object('email',lower(trim(member_email)),'invite',member_invite));
 end loop;
 return result;
end;$$;
create or replace function public.webilang_lukas_group_access(p_invite uuid,p_activate boolean,p_consent boolean,p_key uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare g public.webilang_lukas_groups; m public.webilang_lukas_group_members; n integer;
begin
 select * into m from public.webilang_lukas_group_members where invite=p_invite;
 if not found then return jsonb_build_object('status','denied');end if;
 select * into g from public.webilang_lukas_groups where id=m.group_id for update;
 select * into m from public.webilang_lukas_group_members where invite=p_invite for update;
 if g.ended_at is not null or (g.expires_at is not null and g.expires_at<=now()) then return jsonb_build_object('status','finished');end if;
 if g.starts_at is not null and now()<g.starts_at then return jsonb_build_object('status','waiting','startsAt',g.starts_at,'topic',g.topic);end if;
 if g.expires_at is null and now()>coalesce(g.starts_at+interval '15 minutes',g.created_at+interval '24 hours') then return jsonb_build_object('status','expired');end if;
 if not p_activate then return jsonb_build_object('status',case when m.claimed_at is not null then 'joined' when g.coordinator is not null and g.host_id is null then 'starting' else 'ready' end,'topic',g.topic,'minutes',g.minutes,'expiresAt',extract(epoch from g.expires_at)*1000);end if;
 if not coalesce(p_consent,false) or p_key is null then return jsonb_build_object('status','consent_required');end if;
 if m.claimed_at is not null then return jsonb_build_object('status','used');end if;
 if g.coordinator is not null and g.host_id is null then return jsonb_build_object('status','starting');end if;
 if g.coordinator is null then
  perform pg_catalog.pg_advisory_xact_lock(1947390286);
  if (select count(*) from public.webilang_lukas_groups where teacher_id=g.teacher_id and expires_at>now() and ended_at is null)>=2 then return jsonb_build_object('status','capacity');end if;
  update public.webilang_lukas_groups set coordinator=p_invite,expires_at=now()+make_interval(mins=>g.minutes+4) where id=g.id returning * into g;
 end if;
 update public.webilang_lukas_group_members set claimed_at=now(),claim_key=p_key where invite=p_invite;
 select count(*) into n from public.webilang_lukas_group_members where group_id=g.id;
 return jsonb_build_object('status','active','group',g.id,'coordinator',g.coordinator=p_invite,'meeting',g.meeting_id,'host',g.host_id,'expires',floor(extract(epoch from g.expires_at))::bigint,'topic',g.topic,'brief',g.brief,'module',g.module,'language',g.language,'level',g.level,'minutes',g.minutes,'size',n);
end;$$;
create or replace function public.webilang_lukas_group_attach(p_invite uuid,p_key uuid,p_host text)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 if p_host is null or p_host !~ '^[a-zA-Z0-9_-]{1,120}$' then return false;end if;
 update public.webilang_lukas_groups g set host_id=p_host from public.webilang_lukas_group_members m where m.invite=p_invite and m.claim_key=p_key and m.group_id=g.id and g.coordinator=m.invite and g.host_id is null and g.ended_at is null and g.expires_at>now() returning g.id into touched;
 return touched is not null;
end;$$;
create or replace function public.webilang_lukas_group_release(p_invite uuid,p_key uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare g public.webilang_lukas_groups; m public.webilang_lukas_group_members;
begin
 select * into m from public.webilang_lukas_group_members where invite=p_invite and claim_key=p_key;
 if not found then return false;end if;
 select * into g from public.webilang_lukas_groups where id=m.group_id for update;
 if g.coordinator=p_invite then
  if g.host_id is not null then return false;end if;
  update public.webilang_lukas_groups set coordinator=null,expires_at=null where id=g.id;
 end if;
 update public.webilang_lukas_group_members set claimed_at=null,claim_key=null where invite=p_invite and claim_key=p_key;
 return found;
end;$$;
create or replace function public.webilang_lukas_group_consume(p_id uuid,p_invite uuid,p_key uuid,p_action text)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 if p_action not in ('kostyaJoin','lukasVideoToken','lukasRealtimeSession') then return false;end if;
 update public.webilang_lukas_groups g set calls=calls+1,bot_tokens=bot_tokens+case when p_action='kostyaJoin' then 1 else 0 end,video_tokens=video_tokens+case when p_action='lukasVideoToken' then 1 else 0 end,realtime_tokens=realtime_tokens+case when p_action='lukasRealtimeSession' then 1 else 0 end
 from public.webilang_lukas_group_members m
 where g.id=p_id and g.coordinator=p_invite and m.invite=p_invite and m.group_id=g.id and m.claim_key=p_key and g.host_id is not null and g.ended_at is null and g.expires_at>now() and g.calls<3
 and (p_action='kostyaJoin' and g.bot_tokens=0 or p_action='lukasVideoToken' and g.bot_tokens=1 and g.video_tokens=0 or p_action='lukasRealtimeSession' and g.bot_tokens=1 and g.realtime_tokens=0)
 returning g.id into touched;
 return touched is not null;
end;$$;
create or replace function public.webilang_lukas_group_end(p_id uuid,p_invite uuid,p_key uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 update public.webilang_lukas_groups g set ended_at=coalesce(ended_at,now()) from public.webilang_lukas_group_members m where g.id=p_id and g.coordinator=p_invite and m.invite=p_invite and m.group_id=g.id and m.claim_key=p_key returning g.id into touched;
 return touched is not null;
end;$$;
revoke all on function public.webilang_lukas_group_supported(),public.webilang_lukas_group_schedule(text[],text,text,text,text,text,integer,timestamptz,text,text),public.webilang_lukas_group_access(uuid,boolean,boolean,uuid),public.webilang_lukas_group_attach(uuid,uuid,text),public.webilang_lukas_group_release(uuid,uuid),public.webilang_lukas_group_consume(uuid,uuid,uuid,text),public.webilang_lukas_group_end(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.webilang_lukas_group_schedule(text[],text,text,text,text,text,integer,timestamptz,text,text) to authenticated;
grant execute on function public.webilang_lukas_group_supported(),public.webilang_lukas_group_access(uuid,boolean,boolean,uuid),public.webilang_lukas_group_attach(uuid,uuid,text),public.webilang_lukas_group_release(uuid,uuid),public.webilang_lukas_group_consume(uuid,uuid,uuid,text),public.webilang_lukas_group_end(uuid,uuid,uuid) to anon,authenticated;
commit;
