-- Resume an unfinished Lukas Direct session. Apply after lukas-long-term-memory.sql.
-- No Cloudflare, no reset of the original lesson duration or history.
begin;
alter table public.webilang_lukas_invites add column if not exists direct_resume_key uuid;
alter table public.webilang_lukas_invites add column if not exists direct_generation integer not null default 0;
alter table public.webilang_lukas_invites add column if not exists direct_video_generation integer not null default 0;
alter table public.webilang_lukas_invites add column if not exists direct_realtime_generation integer not null default 0;
alter table public.webilang_lukas_invites add column if not exists direct_started_at timestamptz;
alter table public.webilang_lukas_invites add column if not exists direct_deadline timestamptz;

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
 return jsonb_build_object('status','active','id',b.session_id,'expires',floor(extract(epoch from b.expires_at))::bigint,'topic',b.topic,'brief',b.brief,'level',b.level,'settings',b.direct_settings,'memory',coalesce(previous,'[]'::jsonb),'memoryConsented',consented,'generation',b.direct_generation,'resumed',resumed,'started',extract(epoch from b.direct_started_at),'deadline',extract(epoch from b.direct_deadline),'turnBase',turn_base,'currentTurns',current_turns);
end;$$;

create or replace function public.webilang_lukas_direct_consume(p_id uuid,p_generation integer,p_action text)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 if p_action not in ('lukasVideoToken','lukasRealtimeSession') then return false; end if;
 update public.webilang_lukas_invites set calls=calls+1,
 video_tokens=video_tokens+case when p_action='lukasVideoToken' then 1 else 0 end,
 realtime_tokens=realtime_tokens+case when p_action='lukasRealtimeSession' then 1 else 0 end,
 direct_video_generation=case when p_action='lukasVideoToken' then p_generation else direct_video_generation end,
 direct_realtime_generation=case when p_action='lukasRealtimeSession' then p_generation else direct_realtime_generation end
 where session_id=p_id and student_id is null and direct_generation=p_generation and p_generation>0 and ended_at is null and coalesce(direct_deadline,expires_at)>now() and expires_at>now() and calls<126
 and (p_action<>'lukasVideoToken' or direct_video_generation<>p_generation)
 and (p_action<>'lukasRealtimeSession' or direct_realtime_generation<>p_generation)
 returning id into touched;
 return touched is not null;
end;$$;

create or replace function public.webilang_lukas_direct_started(p_id uuid,p_generation integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.webilang_lukas_invites;
begin
 update public.webilang_lukas_invites set direct_started_at=coalesce(direct_started_at,now()),direct_deadline=coalesce(direct_deadline,least(expires_at,now()+interval '21 minutes'))
 where session_id=p_id and direct_generation=p_generation and p_generation>0 and ended_at is null and expires_at>now() and coalesce(direct_deadline,expires_at)>now() returning * into b;
 if not found then return jsonb_build_object('active',false); end if;
 return jsonb_build_object('active',true,'started',extract(epoch from b.direct_started_at),'deadline',extract(epoch from b.direct_deadline));
end;$$;

create or replace function public.webilang_lukas_direct_end(p_id uuid,p_generation integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 update public.webilang_lukas_invites set ended_at=coalesce(ended_at,now()) where session_id=p_id and student_id is null and direct_generation=p_generation and p_generation>0 returning id into touched;
 return touched is not null;
end;$$;

create or replace function public.webilang_lukas_direct_archive(p_id uuid,p_generation integer,p_turns jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare b public.webilang_lukas_invites;
begin
 select * into b from public.webilang_lukas_invites where session_id=p_id and direct_generation=p_generation and p_generation>0 and ended_at is null and expires_at>now() for update;
 if not found then return false; end if;
 return public.webilang_lukas_archive_turns(p_id,p_turns);
end;$$;

revoke all on function public.webilang_lukas_direct_rejoin(uuid,boolean,boolean,boolean,uuid),public.webilang_lukas_direct_consume(uuid,integer,text),public.webilang_lukas_direct_started(uuid,integer),public.webilang_lukas_direct_end(uuid,integer),public.webilang_lukas_direct_archive(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.webilang_lukas_direct_rejoin(uuid,boolean,boolean,boolean,uuid),public.webilang_lukas_direct_consume(uuid,integer,text),public.webilang_lukas_direct_started(uuid,integer),public.webilang_lukas_direct_end(uuid,integer),public.webilang_lukas_direct_archive(uuid,integer,jsonb) to anon,authenticated;
commit;
