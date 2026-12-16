-- Long-term Lukas Direct memory. Stores each captured turn independently; no rolling deletion.
-- Run after lukas-direct-personalization-migration.sql.
begin;
create table if not exists public.webilang_lukas_turn_archive (
 session_id uuid not null,
 turn_no bigint not null check(turn_no>0),
 teacher_id uuid not null references auth.users(id) on delete cascade,
 email text not null,
 topic text not null,
 lesson_at timestamptz not null,
 role text not null check(role in ('user','assistant')),
 content text not null,
 primary key(session_id,turn_no)
);
alter table public.webilang_lukas_turn_archive enable row level security;
revoke all on public.webilang_lukas_turn_archive from public,anon,authenticated;
create index if not exists wl_lukas_turn_learner_date on public.webilang_lukas_turn_archive(teacher_id,email,lesson_at desc,turn_no desc);
create index if not exists wl_lukas_turn_search on public.webilang_lukas_turn_archive using gin(to_tsvector('simple'::regconfig,content));
-- Preserve whatever remains in the previous memory store, without inventing lesson dates.
insert into public.webilang_lukas_turn_archive(session_id,turn_no,teacher_id,email,topic,lesson_at,role,content)
select md5(m.teacher_id::text||':'||m.email||':legacy-memory')::uuid,t.ord,m.teacher_id,m.email,'Earlier saved conversation (legacy)',m.updated_at,t.value->>'role',t.value->>'content'
from public.webilang_lukas_memory m cross join lateral jsonb_array_elements(m.turns) with ordinality t(value,ord)
where t.value->>'role' in ('user','assistant') and jsonb_typeof(t.value->'content')='string'
on conflict(session_id,turn_no) do nothing;

create or replace function public.webilang_lukas_archive_turns(p_session uuid,p_turns jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare b public.webilang_lukas_invites;
begin
 if p_turns is null or jsonb_typeof(p_turns)<>'array' then return false; end if;
 -- Request-size protection, not a limit on stored conversation length or lesson count.
 if octet_length(p_turns::text)>200000 then return false; end if;
 select * into b from public.webilang_lukas_invites where session_id=p_session and student_id is null and ended_at is null and expires_at>now() and direct_settings->>'memoryConsented'='true' for update;
 if not found then return false; end if;
 if exists(select 1 from jsonb_array_elements(p_turns) x where coalesce(x->>'role','') not in ('user','assistant') or jsonb_typeof(x->'content') is distinct from 'string' or coalesce(x->>'position','') !~ '^[1-9][0-9]{0,14}$') then return false; end if;
 insert into public.webilang_lukas_turn_archive(session_id,turn_no,teacher_id,email,topic,lesson_at,role,content)
 select b.session_id,(x->>'position')::bigint,b.teacher_id,b.email,b.topic,b.expires_at-interval '24 minutes',x->>'role',x->>'content' from jsonb_array_elements(p_turns) x
 on conflict(session_id,turn_no) do nothing;
 return true;
end;$$;

create or replace function public.webilang_lukas_recall(p_session uuid,p_query text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.webilang_lukas_invites; q tsquery; n bigint; excerpts jsonb; recent jsonb;
begin
 select * into b from public.webilang_lukas_invites where session_id=p_session and student_id is null and ended_at is null and expires_at>now() and direct_settings->>'memoryConsented'='true';
 if not found then return jsonb_build_object('authorized',false); end if;
 select count(distinct session_id) into n from public.webilang_lukas_turn_archive where teacher_id=b.teacher_id and email=b.email and session_id<>p_session;
 -- All historical sessions are searchable. Only a small selection is returned for the model context.
 q:=plainto_tsquery('simple'::regconfig,coalesce(p_query,''));
 if numnode(q)>0 then q:=replace(q::text,' & ',' | ')::tsquery; end if;
 select coalesce(jsonb_agg(jsonb_build_object('date',r.lesson_at,'topic',r.topic,'role',r.role,'content',left(r.content,1400)) order by r.lesson_at,r.turn_no),'[]'::jsonb) into recent
 from (select lesson_at,topic,role,content,turn_no from public.webilang_lukas_turn_archive where teacher_id=b.teacher_id and email=b.email and session_id<>p_session order by lesson_at desc,turn_no desc limit 24) r;
 select coalesce(jsonb_agg(jsonb_build_object('date',r.lesson_at,'topic',r.topic,'role',r.role,'content',left(r.content,1400)) order by r.rank desc,r.lesson_at desc),'[]'::jsonb) into excerpts
 from (select lesson_at,topic,role,content,ts_rank(to_tsvector('simple'::regconfig,content),q) as rank from public.webilang_lukas_turn_archive where teacher_id=b.teacher_id and email=b.email and session_id<>p_session and numnode(q)>0 and to_tsvector('simple'::regconfig,content)@@q order by rank desc,lesson_at desc limit 18) r;
 return jsonb_build_object('authorized',true,'sessions',n,'recent',recent,'matches',excerpts);
end;$$;

create or replace function public.webilang_lukas_memory_clear(p_email text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.webilang_admins where user_id=auth.uid()) then return false; end if;
 update public.webilang_lukas_invites set direct_settings=direct_settings-'memoryConsented' where teacher_id=auth.uid() and email=lower(trim(p_email)) and ended_at is null;
 delete from public.webilang_lukas_turn_archive where teacher_id=auth.uid() and email=lower(trim(p_email));
 delete from public.webilang_lukas_memory where teacher_id=auth.uid() and email=lower(trim(p_email));
 return true;
end;$$;
revoke all on function public.webilang_lukas_archive_turns(uuid,jsonb),public.webilang_lukas_recall(uuid,text),public.webilang_lukas_memory_clear(text) from public,anon,authenticated;
grant execute on function public.webilang_lukas_archive_turns(uuid,jsonb),public.webilang_lukas_recall(uuid,text) to anon,authenticated;
grant execute on function public.webilang_lukas_memory_clear(text) to authenticated;
commit;
