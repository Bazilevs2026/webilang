-- Server-side group presence; each browser gets an independent lease.
alter table public.webilang_lukas_groups add column if not exists presence_enabled boolean not null default false;
alter table public.webilang_lukas_group_members add column if not exists presence_id uuid;
alter table public.webilang_lukas_group_members add column if not exists present_until timestamptz;
create or replace function public.webilang_lukas_group_idle_due(p_id uuid)
returns boolean language sql stable set search_path='' as $$
 select coalesce((select case
 when g.expires_at is null then now()>=coalesce(g.starts_at+interval '5 minutes',g.created_at+interval '24 hours')
 when g.presence_enabled then now()>=coalesce((select max(m.present_until) from public.webilang_lukas_group_members m where m.group_id=g.id),g.created_at)+interval '5 minutes'
 else false end from public.webilang_lukas_groups g where g.id=p_id),false);
$$;
revoke all on function public.webilang_lukas_group_idle_due(uuid) from public,anon,authenticated;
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
 if public.webilang_lukas_group_idle_due(g.id) then
  update public.webilang_lukas_groups set ended_at=now() where id=g.id;
  return jsonb_build_object('status','finished');
 end if;
 -- A lost coordinator may rejoin using the original key, or a new learner may take over.
 if p_activate and coalesce(p_consent,false) and p_key is not null and g.presence_enabled and g.coordinator is not null
 and (m.claimed_at is null or m.claim_key=p_key)
 and exists(select 1 from public.webilang_lukas_group_members c where c.invite=g.coordinator and c.present_until<=now()) then
  update public.webilang_lukas_groups set coordinator=null,host_id=null,calls=0,bot_tokens=0,video_tokens=0,realtime_tokens=0 where id=g.id returning * into g;
 end if;
 if g.starts_at is not null and now()<g.starts_at then return jsonb_build_object('status','waiting','startsAt',g.starts_at,'topic',g.topic);end if;
 if g.expires_at is null and now()>coalesce(g.starts_at+interval '5 minutes',g.created_at+interval '24 hours') then return jsonb_build_object('status','expired');end if;
 if not p_activate then return jsonb_build_object('status',case when m.claimed_at is not null and (g.coordinator is distinct from m.invite or g.host_id is null or (g.presence_enabled and m.present_until<=now())) and m.claim_key=p_key and (not g.presence_enabled or m.present_until<=now()) then 'rejoin' when m.claimed_at is not null and m.claim_key=p_key and g.presence_enabled then 'reconnecting' when m.claimed_at is not null then 'joined' when g.coordinator is not null and g.host_id is null and not (g.presence_enabled and exists(select 1 from public.webilang_lukas_group_members c where c.invite=g.coordinator and c.present_until<=now())) then 'starting' else 'ready' end,'topic',g.topic,'minutes',g.minutes,'expiresAt',extract(epoch from g.expires_at)*1000);end if;
 if not coalesce(p_consent,false) or p_key is null then return jsonb_build_object('status','consent_required');end if;
 if m.claimed_at is not null then
  if m.claim_key is distinct from p_key or (g.presence_enabled and m.present_until>now()) or (g.coordinator=p_invite and g.host_id is not null) then return jsonb_build_object('status','used');end if;
  
  rejoined:=true;
 end if;
 if g.coordinator is not null and g.host_id is null and g.coordinator<>p_invite then return jsonb_build_object('status','starting');end if;
 if g.coordinator is null then
  perform pg_catalog.pg_advisory_xact_lock(1947390286);
  if g.expires_at is null and (select count(*) from public.webilang_lukas_groups where teacher_id=g.teacher_id and expires_at>now() and ended_at is null)>=2 then return jsonb_build_object('status','capacity');end if;
  update public.webilang_lukas_groups set coordinator=p_invite,presence_enabled=true,expires_at=coalesce(g.expires_at,now()+make_interval(mins=>g.minutes+4)) where id=g.id returning * into g;
 end if;
 update public.webilang_lukas_group_members set claimed_at=coalesce(claimed_at,now()),claim_key=p_key,presence_id=gen_random_uuid(),present_until=now()+interval '60 seconds' where invite=p_invite returning * into m;
 select count(*) into n from public.webilang_lukas_group_members where group_id=g.id;
 return jsonb_build_object('status','active','rejoined',rejoined,'presenceId',m.presence_id,'group',g.id,'coordinator',g.coordinator=p_invite,'meeting',g.meeting_id,'host',g.host_id,'expires',floor(extract(epoch from g.expires_at))::bigint,'topic',g.topic,'brief',g.brief,'module',g.module,'language',g.language,'level',g.level,'minutes',g.minutes,'size',n);
end;$$;


create or replace function public.webilang_lukas_group_presence(p_invite uuid,p_key uuid,p_presence uuid,p_leave boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare g public.webilang_lukas_groups; m public.webilang_lukas_group_members;
begin
 select * into m from public.webilang_lukas_group_members where invite=p_invite;
 if not found then return jsonb_build_object('status','denied');end if;
 select * into g from public.webilang_lukas_groups where id=m.group_id for update;
 select * into m from public.webilang_lukas_group_members where invite=p_invite for update;
 if m.claim_key is distinct from p_key or m.presence_id is distinct from p_presence or p_key is null or p_presence is null then return jsonb_build_object('status','denied');end if;
 if g.ended_at is not null or g.expires_at<=now() then return jsonb_build_object('status','finished');end if;
 if public.webilang_lukas_group_idle_due(g.id) then
  update public.webilang_lukas_groups set ended_at=now() where id=g.id;
  return jsonb_build_object('status','finished');
 end if;
 if p_leave then
  update public.webilang_lukas_group_members set present_until=now(),presence_id=null where invite=p_invite;
  if g.coordinator=p_invite then
   update public.webilang_lukas_groups set host_id=null,calls=0,bot_tokens=0,video_tokens=0,realtime_tokens=0 where id=g.id;
  end if;
 else
  update public.webilang_lukas_group_members set present_until=now()+interval '60 seconds' where invite=p_invite;
 end if;
 return jsonb_build_object('status','active');
end;$$;
revoke all on function public.webilang_lukas_group_presence(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.webilang_lukas_group_presence(uuid,uuid,uuid,boolean) to anon,authenticated;

create or replace function public.webilang_lukas_group_close_idle()
returns integer language plpgsql set search_path='' as $$
declare g public.webilang_lukas_groups; n integer:=0;
begin
 for g in select * from public.webilang_lukas_groups where ended_at is null and (expires_at<=now() or (expires_at is null and now()>=coalesce(starts_at+interval '5 minutes',created_at+interval '24 hours')) or presence_enabled) for update skip locked loop
  if g.expires_at<=now() or public.webilang_lukas_group_idle_due(g.id) then
   update public.webilang_lukas_groups set ended_at=now() where id=g.id;
   n:=n+1;
  end if;
 end loop;
 return n;
end;$$;
revoke all on function public.webilang_lukas_group_close_idle() from public,anon,authenticated;

create extension if not exists pg_cron;
select cron.schedule('webilang-lukas-close-idle','* * * * *','select public.webilang_lukas_group_close_idle()');
