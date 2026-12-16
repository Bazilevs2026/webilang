-- Lukas Direct: teacher-owned learner profiles and consent-based conversation continuity.
-- Apply after independent-lukas-recording-migration.sql.
begin;
alter table public.webilang_lukas_invites add column if not exists direct_settings jsonb not null default '{}'::jsonb;
create table if not exists public.webilang_lukas_memory (
 teacher_id uuid not null references auth.users(id) on delete cascade,
 email text not null,
 turns jsonb not null default '[]'::jsonb,
 updated_at timestamptz not null default now(),
 primary key(teacher_id,email)
);
alter table public.webilang_lukas_memory enable row level security;
revoke all on public.webilang_lukas_memory from public,anon,authenticated;
create or replace function public.webilang_lukas_schedule_direct(p_email text,p_topic text,p_brief text,p_level text,p_start timestamptz,p_timezone text,p_settings jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare new_id uuid;
begin
 if p_settings is null or jsonb_typeof(p_settings)<>'object' or octet_length(p_settings::text)>12000 then raise exception 'Invalid direct settings'; end if;
 new_id:=public.webilang_lukas_schedule_media(p_email,p_topic,p_brief,p_level,p_start,p_timezone,false,false);
 update public.webilang_lukas_invites set direct_settings=p_settings where id=new_id;
 return new_id;
end;$$;
create or replace function public.webilang_lukas_direct_access(p_id uuid,p_activate boolean,p_memory boolean,p_record boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.webilang_lukas_invites; result jsonb; previous jsonb:='[]'::jsonb;
begin
 select * into b from public.webilang_lukas_invites where id=p_id for update;
 if not found or b.record_video or b.transcribe then return jsonb_build_object('status','denied'); end if;
 if b.direct_settings->>'localRecord'='true' and p_activate and p_record is not true then return jsonb_build_object('status','consent_required'); end if;
 result:=public.webilang_lukas_guest_access(p_id,p_activate);
 if result->>'status' in ('ready','waiting') then return result||jsonb_build_object('memoryOffered',coalesce(b.direct_settings->>'memory'='true',false),'localRecord',coalesce(b.direct_settings->>'localRecord'='true',false),'studentName',coalesce(b.direct_settings->>'studentName','')); end if;
 if result->>'status'<>'active' then return result; end if;
 if p_memory is true and b.direct_settings->>'memory'='true' then
  select turns into previous from public.webilang_lukas_memory where teacher_id=b.teacher_id and email=b.email;
  update public.webilang_lukas_invites set direct_settings=direct_settings||jsonb_build_object('memoryConsented',true) where id=b.id;
 end if;
 return result||jsonb_build_object('settings',b.direct_settings,'memory',coalesce(previous,'[]'::jsonb),'memoryConsented',p_memory is true and coalesce(b.direct_settings->>'memory'='true',false));
end;$$;
create or replace function public.webilang_lukas_memory_save(p_session uuid,p_turns jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare b public.webilang_lukas_invites; combined jsonb;
begin
 if p_turns is null or jsonb_typeof(p_turns)<>'array' or jsonb_array_length(p_turns)>80 or octet_length(p_turns::text)>60000 then return false; end if;
 select * into b from public.webilang_lukas_invites where session_id=p_session and student_id is null and ended_at is null and expires_at>now() and direct_settings->>'memoryConsented'='true' for update;
 if not found then return false; end if;
 insert into public.webilang_lukas_memory(teacher_id,email,turns) values(b.teacher_id,b.email,p_turns)
 on conflict(teacher_id,email) do update set turns=excluded.turns,updated_at=now();
 return true;
end;$$;
create or replace function public.webilang_lukas_memory_clear(p_email text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.webilang_admins where user_id=auth.uid()) then return false; end if;
 delete from public.webilang_lukas_memory where teacher_id=auth.uid() and email=lower(trim(p_email));
 return true;
end;$$;
revoke all on function public.webilang_lukas_schedule_direct(text,text,text,text,timestamptz,text,jsonb),public.webilang_lukas_direct_access(uuid,boolean,boolean,boolean),public.webilang_lukas_memory_save(uuid,jsonb),public.webilang_lukas_memory_clear(text) from public,anon,authenticated;
grant execute on function public.webilang_lukas_schedule_direct(text,text,text,text,timestamptz,text,jsonb),public.webilang_lukas_memory_clear(text) to authenticated;
grant execute on function public.webilang_lukas_direct_access(uuid,boolean,boolean,boolean),public.webilang_lukas_memory_save(uuid,jsonb) to anon,authenticated;
commit;
