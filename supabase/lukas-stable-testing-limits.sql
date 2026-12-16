-- Lukas Direct: practical testing capacity, preserving per-session token and expiry restrictions.
-- Apply once in the existing Webilang Supabase SQL Editor.
begin;
create or replace function public.webilang_lukas_schedule(p_email text,p_topic text,p_brief text,p_level text,p_start timestamptz,p_timezone text)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); result uuid;
begin
 if uid is null or not exists(select 1 from public.webilang_admins where user_id=uid) then raise exception 'Administrator required'; end if;
 if p_email is null or char_length(p_email)>254 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'Invalid email'; end if;
 if p_start is not null and (p_start<now() or p_start>now()+interval '60 days') then raise exception 'Invalid start time'; end if;
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=p_timezone) then raise exception 'Invalid timezone'; end if;
 perform pg_catalog.pg_advisory_xact_lock(1947390283);
 if (select count(*) from public.webilang_lukas_invites where teacher_id=uid and created_at>now()-interval '1 day') >=100 then raise exception 'Daily invitation limit (100 invitations per teacher per 24 hours)'; end if;
 insert into public.webilang_lukas_invites(teacher_id,email,topic,brief,module,level,minutes,starts_at,timezone)
 values(uid,lower(trim(p_email)),p_topic,p_brief,'art-value',p_level,21,p_start,p_timezone) returning id into result;
 return result;
end;$$;
create or replace function public.webilang_lukas_guest_access(p_id uuid,p_activate boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.webilang_lukas_invites;
begin
 select * into b from public.webilang_lukas_invites where id=p_id for update;
 if not found then return jsonb_build_object('status','denied'); end if;
 if b.session_id is not null then return jsonb_build_object('status','used'); end if;
 if now()>coalesce(b.starts_at+interval '15 minutes',b.created_at+interval '24 hours') then return jsonb_build_object('status','expired'); end if;
 if b.starts_at is not null and now()<b.starts_at then return jsonb_build_object('status','waiting','startsAt',b.starts_at,'topic',b.topic); end if;
 if not p_activate then return jsonb_build_object('status','ready','topic',b.topic); end if;
 perform pg_catalog.pg_advisory_xact_lock(1947390284);
 -- Bound total attempts separately from sessions which requested both media tokens.
 if (select count(*) from public.webilang_lukas_invites where teacher_id=b.teacher_id and expires_at>now()-interval '1 day' and session_id is not null)>=100 then
 return jsonb_build_object('status','capacity','retryAt',(select min(expires_at)+interval '1 day' from public.webilang_lukas_invites where teacher_id=b.teacher_id and expires_at>now()-interval '1 day' and session_id is not null)); end if;
 if (select count(*) from public.webilang_lukas_invites where teacher_id=b.teacher_id and expires_at>now()-interval '1 day' and video_tokens>0 and realtime_tokens>0)>=50 then
 return jsonb_build_object('status','capacity','retryAt',(select min(expires_at)+interval '1 day' from public.webilang_lukas_invites where teacher_id=b.teacher_id and expires_at>now()-interval '1 day' and video_tokens>0 and realtime_tokens>0)); end if;
 if (select count(*) from public.webilang_lukas_invites where teacher_id=b.teacher_id and session_id is not null and ended_at is null and expires_at>now())>=5 then return jsonb_build_object('status','busy'); end if;
 update public.webilang_lukas_invites set session_id=gen_random_uuid(),expires_at=now()+interval '24 minutes' where id=b.id returning * into b;
 return jsonb_build_object('status','active','id',b.session_id,'expires',floor(extract(epoch from b.expires_at))::bigint,'topic',b.topic,'brief',b.brief,'level',b.level,'module',b.module,'minutes',b.minutes);
end;$$;
commit;
