-- Same-browser guest reconnect; no access broadening, three retries maximum.
alter table public.webilang_lukas_group_members add column if not exists rejoins integer not null default 0 check(rejoins between 0 and 3);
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
 if not p_activate then return jsonb_build_object('status',case when m.claimed_at is not null and g.coordinator<>m.invite and m.claim_key=p_key and m.rejoins<3 then 'rejoin' when m.claimed_at is not null then 'joined' when g.coordinator is not null and g.host_id is null then 'starting' else 'ready' end,'topic',g.topic,'minutes',g.minutes,'expiresAt',extract(epoch from g.expires_at)*1000);end if;
 if not coalesce(p_consent,false) or p_key is null then return jsonb_build_object('status','consent_required');end if;
 if m.claimed_at is not null then
  if g.coordinator=p_invite or m.claim_key is distinct from p_key or m.rejoins>=3 or g.host_id is null then return jsonb_build_object('status','used');end if;
  update public.webilang_lukas_group_members set rejoins=rejoins+1 where invite=p_invite;
  rejoined:=true;
 end if;
 if g.coordinator is not null and g.host_id is null then return jsonb_build_object('status','starting');end if;
 if g.coordinator is null then
  perform pg_catalog.pg_advisory_xact_lock(1947390286);
  if (select count(*) from public.webilang_lukas_groups where teacher_id=g.teacher_id and expires_at>now() and ended_at is null)>=2 then return jsonb_build_object('status','capacity');end if;
  update public.webilang_lukas_groups set coordinator=p_invite,expires_at=now()+make_interval(mins=>g.minutes+4) where id=g.id returning * into g;
 end if;
 if not rejoined then update public.webilang_lukas_group_members set claimed_at=now(),claim_key=p_key where invite=p_invite;end if;
 select count(*) into n from public.webilang_lukas_group_members where group_id=g.id;
 return jsonb_build_object('status','active','rejoined',rejoined,'group',g.id,'coordinator',g.coordinator=p_invite,'meeting',g.meeting_id,'host',g.host_id,'expires',floor(extract(epoch from g.expires_at))::bigint,'topic',g.topic,'brief',g.brief,'module',g.module,'language',g.language,'level',g.level,'minutes',g.minutes,'size',n);
end;$$;
