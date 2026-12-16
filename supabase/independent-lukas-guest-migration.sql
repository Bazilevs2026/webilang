-- Apply after independent-lukas-migration.sql. Existing unused invitation UUIDs become bearer credentials.
begin;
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
 if (select count(*) from public.webilang_lukas_invites where expires_at>now()-interval '1 day' and session_id is not null)>=10 then return jsonb_build_object('status','capacity'); end if;
 update public.webilang_lukas_invites set session_id=gen_random_uuid(),expires_at=now()+interval '24 minutes' where id=b.id returning * into b;
 return jsonb_build_object('status','active','id',b.session_id,'expires',floor(extract(epoch from b.expires_at))::bigint,'topic',b.topic,'brief',b.brief,'level',b.level,'module',b.module,'minutes',b.minutes);
end;$$;
create or replace function public.webilang_lukas_guest_consume(p_id uuid,p_action text)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 if p_action is null or p_action not in ('kostyaJoin','kostyaReply','kostyaTranscribe','kostyaSpeech','lukasVideoToken','lukasRealtimeSession') then return false; end if;
 update public.webilang_lukas_invites set calls=calls+1,joins=joins+case when p_action='kostyaJoin' then 1 else 0 end,video_tokens=video_tokens+case when p_action='lukasVideoToken' then 1 else 0 end,realtime_tokens=realtime_tokens+case when p_action='lukasRealtimeSession' then 1 else 0 end
 where session_id=p_id and student_id is null and ended_at is null and expires_at>now() and calls<126
 and (p_action<>'kostyaJoin' or joins<1)
 and (p_action='kostyaJoin' or joins=1)
 and (p_action<>'lukasVideoToken' or video_tokens<1)
 and (p_action<>'lukasRealtimeSession' or realtime_tokens<1)
 returning id into touched;
 return touched is not null;
end;$$;
create or replace function public.webilang_lukas_guest_end(p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 update public.webilang_lukas_invites set ended_at=coalesce(ended_at,now()) where session_id=p_id and student_id is null returning id into touched;
 return touched is not null;
end;$$;
revoke all on function public.webilang_lukas_guest_access(uuid,boolean),public.webilang_lukas_guest_consume(uuid,text),public.webilang_lukas_guest_end(uuid) from public,anon,authenticated;
grant execute on function public.webilang_lukas_guest_access(uuid,boolean),public.webilang_lukas_guest_consume(uuid,text),public.webilang_lukas_guest_end(uuid) to anon,authenticated;
commit;
