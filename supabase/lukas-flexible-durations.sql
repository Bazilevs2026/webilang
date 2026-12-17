-- Apply once after lukas-universal-lessons.sql and lukas-stable-testing-limits.sql.
-- Preserves existing data, 20/21-minute sessions, consent, generation guards and invitation limits.
begin;
alter table public.webilang_lukas_invites drop constraint if exists webilang_lukas_invites_minutes_check;
alter table public.webilang_lukas_invites add constraint webilang_lukas_invites_minutes_check check(minutes in (10,20,21,40,60));
create or replace function public.webilang_lukas_schedule_direct(p_email text,p_topic text,p_brief text,p_level text,p_start timestamptz,p_timezone text,p_settings jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare new_id uuid;
begin
 if p_settings is null or jsonb_typeof(p_settings)<>'object' or octet_length(p_settings::text)>12000 then raise exception 'Invalid direct settings'; end if;
 if p_settings->>'universal'='true' and coalesce(p_settings->>'minutes','20') not in ('10','20','40','60') then raise exception 'Invalid lesson duration'; end if;
 new_id:=public.webilang_lukas_schedule_media(p_email,p_topic,p_brief,p_level,p_start,p_timezone,false,false);
 update public.webilang_lukas_invites set direct_settings=p_settings, minutes=case when p_settings->>'universal'='true' then coalesce((p_settings->>'minutes')::integer,20) else 21 end, module=case when p_settings->>'universal'='true' then p_settings->>'module' else 'art-value' end where id=new_id;
 return new_id;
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
 update public.webilang_lukas_invites set session_id=gen_random_uuid(),expires_at=now()+pg_catalog.make_interval(mins=>case when b.minutes=21 then 24 else b.minutes+4 end) where id=b.id returning * into b;
 return jsonb_build_object('status','active','id',b.session_id,'expires',floor(extract(epoch from b.expires_at))::bigint,'topic',b.topic,'brief',b.brief,'level',b.level,'module',b.module,'minutes',b.minutes);
end;$$;

create or replace function public.webilang_lukas_direct_rejoin(p_id uuid,p_activate boolean,p_memory boolean,p_record boolean,p_key uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.webilang_lukas_invites; result jsonb; previous jsonb:='[]'::jsonb; current_turns jsonb:='[]'::jsonb; turn_base bigint:=0; consented boolean:=false; resumed boolean:=false;
begin
 if p_key is null then return jsonb_build_object('status','denied'); end if;
 select * into b from public.webilang_lukas_invites where id=p_id for update;
 if not found or b.record_video or b.transcribe then return jsonb_build_object('status','denied'); end if;
 if b.session_id is null then
  result:=public.webilang_lukas_direct_access(p_id,p_activate,p_memory,p_record);
  if result->>'status'<>'active' then return result; end if;
  update public.webilang_lukas_invites set direct_resume_key=p_key,direct_generation=1,joins=1,calls=calls+1 where id=p_id returning * into b;
  consented:=coalesce((result->>'memoryConsented')::boolean,false);
  previous:=coalesce(result->'memory','[]'::jsonb);
 else
  if b.ended_at is not null or coalesce(b.direct_deadline,b.expires_at)<=now() then return jsonb_build_object('status','finished'); end if;
  if b.direct_resume_key is distinct from p_key or b.direct_generation<1 then return jsonb_build_object('status','used'); end if;
  if not p_activate then return jsonb_build_object('status','rejoin','topic',b.topic,'memoryOffered',coalesce(b.direct_settings->>'memory'='true',false),'localRecord',coalesce(b.direct_settings->>'localRecord'='true',false),'studentName',coalesce(b.direct_settings->>'studentName',''),'deadline',extract(epoch from coalesce(b.direct_deadline,b.expires_at))); end if;
  if b.direct_settings->>'localRecord'='true' and p_record is not true then return jsonb_build_object('status','consent_required'); end if;
  if b.calls>=126 then return jsonb_build_object('status','capacity'); end if;
  consented:=p_memory is true and coalesce(b.direct_settings->>'memory'='true',false);
  update public.webilang_lukas_invites set direct_generation=direct_generation+1,direct_settings=direct_settings||jsonb_build_object('memoryConsented',consented) where id=p_id returning * into b;
  resumed:=true;
  if consented then select turns into previous from public.webilang_lukas_memory where teacher_id=b.teacher_id and email=b.email; end if;
 end if;
 if consented then
  select coalesce(max(turn_no),0) into turn_base from public.webilang_lukas_turn_archive where session_id=b.session_id;
  select coalesce(jsonb_agg(jsonb_build_object('role',r.role,'content',r.content) order by r.turn_no),'[]'::jsonb) into current_turns
  from (select role,content,turn_no from public.webilang_lukas_turn_archive where session_id=b.session_id order by turn_no desc limit 24) r;
 end if;
 return jsonb_build_object('status','active','id',b.session_id,'expires',floor(extract(epoch from b.expires_at))::bigint,'topic',b.topic,'brief',b.brief,'level',b.level,'minutes',b.minutes,'settings',b.direct_settings,'memory',coalesce(previous,'[]'::jsonb),'memoryConsented',consented,'generation',b.direct_generation,'resumed',resumed,'started',extract(epoch from b.direct_started_at),'deadline',extract(epoch from b.direct_deadline),'turnBase',turn_base,'currentTurns',current_turns);
end;$$;


create or replace function public.webilang_lukas_direct_started(p_id uuid,p_generation integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.webilang_lukas_invites;
begin
 update public.webilang_lukas_invites set direct_started_at=coalesce(direct_started_at,now()),direct_deadline=coalesce(direct_deadline,least(expires_at,now()+pg_catalog.make_interval(mins=>minutes)))
 where session_id=p_id and direct_generation=p_generation and p_generation>0 and ended_at is null and expires_at>now() and coalesce(direct_deadline,expires_at)>now() returning * into b;
 if not found then return jsonb_build_object('active',false); end if;
 return jsonb_build_object('active',true,'started',extract(epoch from b.direct_started_at),'deadline',extract(epoch from b.direct_deadline));
end;$$;

create or replace function public.webilang_lukas_duration_options()
returns jsonb language sql stable set search_path='' as $$ select '[10,20,40,60]'::jsonb; $$;
revoke all on function public.webilang_lukas_duration_options() from public,anon,authenticated;
grant execute on function public.webilang_lukas_duration_options() to anon,authenticated;
commit;
