-- Apply after independent-lukas-guest-migration.sql.
begin;
alter table public.webilang_lukas_invites add column if not exists record_video boolean not null default false;
alter table public.webilang_lukas_invites add column if not exists transcribe boolean not null default false;
alter table public.webilang_lukas_invites add column if not exists meeting_id uuid;
create or replace function public.webilang_lukas_schedule_media(p_email text,p_topic text,p_brief text,p_level text,p_start timestamptz,p_timezone text,p_record boolean,p_transcribe boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare id_new uuid;
begin
 id_new:=public.webilang_lukas_schedule(p_email,p_topic,p_brief,p_level,p_start,p_timezone);
 update public.webilang_lukas_invites set record_video=coalesce(p_record,false),transcribe=coalesce(p_transcribe,false) where id=id_new;
 return id_new;
end;$$;
create or replace function public.webilang_lukas_guest_media_access(p_id uuid,p_activate boolean,p_media_consent boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.webilang_lukas_invites; result jsonb;
begin
 select * into b from public.webilang_lukas_invites where id=p_id for update;
 if not found then return jsonb_build_object('status','denied'); end if;
 if p_activate and (b.record_video or b.transcribe) and p_media_consent is not true then return jsonb_build_object('status','consent_required','recorded',b.record_video,'transcript',b.transcribe); end if;
 result:=public.webilang_lukas_guest_access(p_id,p_activate);
 return result||jsonb_build_object('recorded',b.record_video,'transcript',b.transcribe);
end;$$;
-- Prevent bypass of media consent via the legacy direct guest RPC.
revoke execute on function public.webilang_lukas_guest_access(uuid,boolean) from anon,authenticated;
revoke execute on function public.webilang_lukas_access(uuid,boolean) from anon,authenticated;
create or replace function public.webilang_lukas_attach_meeting(p_session uuid,p_meeting uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 update public.webilang_lukas_invites set meeting_id=p_meeting where session_id=p_session and student_id is null and meeting_id is null and expires_at>now() and ended_at is null returning id into touched;
 return touched is not null;
end;$$;
create or replace function public.webilang_lukas_archive_list()
returns jsonb language sql security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('meeting',meeting_id,'topic',topic,'created',extract(epoch from (expires_at-interval '24 minutes'))*1000) order by expires_at desc),'[]'::jsonb)
 from public.webilang_lukas_invites where teacher_id=auth.uid() and meeting_id is not null and (record_video or transcribe) and expires_at>now()-interval '8 days' and exists(select 1 from public.webilang_admins where user_id=auth.uid());
$$;
revoke all on function public.webilang_lukas_schedule_media(text,text,text,text,timestamptz,text,boolean,boolean),public.webilang_lukas_guest_media_access(uuid,boolean,boolean),public.webilang_lukas_attach_meeting(uuid,uuid),public.webilang_lukas_archive_list() from public,anon,authenticated;
grant execute on function public.webilang_lukas_schedule_media(text,text,text,text,timestamptz,text,boolean,boolean),public.webilang_lukas_archive_list() to authenticated;
grant execute on function public.webilang_lukas_guest_media_access(uuid,boolean,boolean),public.webilang_lukas_attach_meeting(uuid,uuid) to anon,authenticated;
commit;
