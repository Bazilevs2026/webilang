-- Explicit group leave and coordinator recovery, with existing invitation-key checks.
create or replace function public.webilang_lukas_group_access(p_invite uuid,p_activate boolean,p_consent boolean,p_key uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare g public.webilang_lukas_groups; m public.webilang_lukas_group_members; n integer; rejoined boolean:=false;
begin
 select * into m from public.webilang_lukas_group_members where invite=p_invite;
 if not found then return jsonb_build_object('status','denied');end if;
 select * into g from public.webilang_lukas_groups where id=m.group_id for update;
 select * into m from public.webilang_lukas_group_members where invite=p_invite for update;
 if g.ended_at is not null or (g.expires_at is not null and g.expires_at<=now()) then return jsonb_build_object('status','finished');end if;
 if g.starts_at is not null and now()<g.starts_at then return jsonb_build_object('status','waiting','startsAt',g.starts_at,'topic',g.topic);end if;
 if g.expires_at is null and now()>coalesce(g.starts_at+interval '15 minutes',g.created_at+interval '24 hours') then return jsonb_build_object('status','expired');end if;
 if not p_activate then return jsonb_build_object('status',case when m.claimed_at is not null and (g.coordinator<>m.invite or g.host_id is null) and m.claim_key=p_key and m.rejoins<3 then 'rejoin' when m.claimed_at is not null then 'joined' when g.coordinator is not null and g.host_id is null then 'starting' else 'ready' end,'topic',g.topic,'minutes',g.minutes,'expiresAt',extract(epoch from g.expires_at)*1000);end if;
 if not coalesce(p_consent,false) or p_key is null then return jsonb_build_object('status','consent_required');end if;
 if m.claimed_at is not null then
  if m.claim_key is distinct from p_key or m.rejoins>=3 or (g.coordinator=p_invite and g.host_id is not null) then return jsonb_build_object('status','used');end if;
  update public.webilang_lukas_group_members set rejoins=rejoins+1 where invite=p_invite;
  rejoined:=true;
 end if;
 if g.coordinator is not null and g.host_id is null and g.coordinator<>p_invite then return jsonb_build_object('status','starting');end if;
 if g.coordinator is null then
  perform pg_catalog.pg_advisory_xact_lock(1947390286);
  if (select count(*) from public.webilang_lukas_groups where teacher_id=g.teacher_id and expires_at>now() and ended_at is null)>=2 then return jsonb_build_object('status','capacity');end if;
  update public.webilang_lukas_groups set coordinator=p_invite,expires_at=now()+make_interval(mins=>g.minutes+4) where id=g.id returning * into g;
 end if;
 if not rejoined then update public.webilang_lukas_group_members set claimed_at=now(),claim_key=p_key where invite=p_invite;end if;
 select count(*) into n from public.webilang_lukas_group_members where group_id=g.id;
 return jsonb_build_object('status','active','rejoined',rejoined,'group',g.id,'coordinator',g.coordinator=p_invite,'meeting',g.meeting_id,'host',g.host_id,'expires',floor(extract(epoch from g.expires_at))::bigint,'topic',g.topic,'brief',g.brief,'module',g.module,'language',g.language,'level',g.level,'minutes',g.minutes,'size',n);
end;$$;

-- The coordinator may abandon only its own runtime. Keep the group and other students alive.
create or replace function public.webilang_lukas_group_detach(p_id uuid,p_invite uuid,p_key uuid,p_host text)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 update public.webilang_lukas_groups g set host_id=null,calls=0,bot_tokens=0,video_tokens=0,realtime_tokens=0
 from public.webilang_lukas_group_members m where g.id=p_id and g.coordinator=p_invite and m.invite=p_invite and m.group_id=g.id and m.claim_key=p_key and g.host_id=p_host and g.ended_at is null and g.expires_at>now() returning g.id into touched;
 return touched is not null;
end;$$;
-- Even the coordinator's browser cannot end a class before its scheduled teaching duration.
create or replace function public.webilang_lukas_group_end(p_id uuid,p_invite uuid,p_key uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 update public.webilang_lukas_groups g set ended_at=coalesce(ended_at,now())
 from public.webilang_lukas_group_members m where g.id=p_id and g.coordinator=p_invite and m.invite=p_invite and m.group_id=g.id and m.claim_key=p_key and g.host_id is not null and now()>=g.expires_at-interval '4 minutes' returning g.id into touched;
 return touched is not null;
end;$$;
revoke all on function public.webilang_lukas_group_detach(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.webilang_lukas_group_detach(uuid,uuid,uuid,text) to anon,authenticated;
create or replace function public.webilang_lukas_group_consume_host(p_id uuid,p_invite uuid,p_key uuid,p_host text,p_action text)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 if p_action not in ('kostyaJoin','lukasVideoToken','lukasRealtimeSession') then return false;end if;
 update public.webilang_lukas_groups g set calls=calls+1,bot_tokens=bot_tokens+case when p_action='kostyaJoin' then 1 else 0 end,video_tokens=video_tokens+case when p_action='lukasVideoToken' then 1 else 0 end,realtime_tokens=realtime_tokens+case when p_action='lukasRealtimeSession' then 1 else 0 end
 from public.webilang_lukas_group_members m
 where g.id=p_id and g.coordinator=p_invite and m.invite=p_invite and m.group_id=g.id and m.claim_key=p_key and g.host_id=p_host and g.ended_at is null and g.expires_at>now() and g.calls<3
 and (p_action='kostyaJoin' and g.bot_tokens=0 or p_action='lukasVideoToken' and g.bot_tokens=1 and g.video_tokens=0 or p_action='lukasRealtimeSession' and g.bot_tokens=1 and g.realtime_tokens=0)
 returning g.id into touched;
 return touched is not null;
end;$$;

revoke all on function public.webilang_lukas_group_consume_host(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.webilang_lukas_group_consume_host(uuid,uuid,uuid,text,text) to anon,authenticated;
