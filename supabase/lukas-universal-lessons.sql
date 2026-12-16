-- Universal lessons: backwards compatible with the 21-minute stable Art Value version.
-- Apply after lukas-direct-rejoin.sql; no existing invitations or transcripts are deleted.
begin;
alter table public.webilang_lukas_invites drop constraint if exists webilang_lukas_invites_minutes_check;
alter table public.webilang_lukas_invites add constraint webilang_lukas_invites_minutes_check check(minutes in (20,21));
alter table public.webilang_lukas_invites drop constraint if exists webilang_lukas_invites_module_check;
alter table public.webilang_lukas_invites add constraint webilang_lukas_invites_module_check check(module in ('jobs','video-games','gender-roles','art-lab','art-value','happiness','russian-transport','russian-introductions','free'));
create or replace function public.webilang_lukas_schedule_direct(p_email text,p_topic text,p_brief text,p_level text,p_start timestamptz,p_timezone text,p_settings jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare new_id uuid;
begin
 if p_settings is null or jsonb_typeof(p_settings)<>'object' or octet_length(p_settings::text)>12000 then raise exception 'Invalid direct settings'; end if;
 new_id:=public.webilang_lukas_schedule_media(p_email,p_topic,p_brief,p_level,p_start,p_timezone,false,false);
 update public.webilang_lukas_invites set direct_settings=p_settings, minutes=case when p_settings->>'universal'='true' then 20 else 21 end, module=case when p_settings->>'universal'='true' then p_settings->>'module' else 'art-value' end where id=new_id;
 return new_id;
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
commit;
