-- Private Direct lesson reports, independent of optional cross-lesson memory.
-- Apply after lukas-universal-lessons.sql.
begin;
create table if not exists public.webilang_lukas_reports (
 session_id uuid primary key references public.webilang_lukas_invites(session_id) on delete cascade,
 turns jsonb not null default '[]'::jsonb,
 feedback jsonb,
 claimed_at timestamptz,
 completed_at timestamptz
);
alter table public.webilang_lukas_reports enable row level security;
revoke all on public.webilang_lukas_reports from public,anon,authenticated;

create or replace function public.webilang_lukas_report_append(p_id uuid,p_generation integer,p_turns jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare b public.webilang_lukas_invites; incoming jsonb;
begin
 if p_turns is null or jsonb_typeof(p_turns)<>'array' or octet_length(p_turns::text)>200000 then return false; end if;
 select * into b from public.webilang_lukas_invites where session_id=p_id and direct_generation=p_generation and p_generation>0 and direct_settings->>'universal'='true' and ended_at is null and expires_at>now() for update;
 if not found then return false; end if;
 if exists(select 1 from jsonb_array_elements(p_turns) x where coalesce(x->>'role','') not in ('user','assistant') or jsonb_typeof(x->'content') is distinct from 'string' or coalesce(x->>'position','') !~ '^[1-9][0-9]{0,14}$') then return false; end if;
 insert into public.webilang_lukas_reports(session_id) values(p_id) on conflict do nothing;
 update public.webilang_lukas_reports r set turns=(select coalesce(jsonb_agg(z.value order by (z.value->>'position')::bigint),'[]'::jsonb) from (select distinct on ((t.value->>'position')::bigint) t.value from jsonb_array_elements(r.turns||p_turns) with ordinality t(value,ord) order by (t.value->>'position')::bigint,t.ord) z) where r.session_id=p_id and r.feedback is null;
 return true;
end;$$;

create or replace function public.webilang_lukas_report_resume(p_id uuid,p_generation integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 select jsonb_build_object('turnBase',coalesce((select max((t->>'position')::bigint) from jsonb_array_elements(r.turns) t),0),'currentTurns',coalesce((select jsonb_agg(q.t order by (q.t->>'position')::bigint) from (select t from jsonb_array_elements(r.turns) t order by (t->>'position')::bigint desc limit 24) q),'[]'::jsonb))
 into result from public.webilang_lukas_invites b join public.webilang_lukas_reports r on r.session_id=b.session_id
 where b.session_id=p_id and b.direct_generation=p_generation and p_generation>0 and b.ended_at is null and b.expires_at>now() and b.direct_settings->>'universal'='true';
 return coalesce(result,jsonb_build_object('turnBase',0,'currentTurns','[]'::jsonb));
end;$$;

create or replace function public.webilang_lukas_report_claim(p_id uuid,p_generation integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.webilang_lukas_invites; r public.webilang_lukas_reports;
begin
 select * into b from public.webilang_lukas_invites where session_id=p_id and direct_generation=p_generation and p_generation>0 and direct_settings->>'universal'='true' and expires_at>now()-interval '10 minutes' for update;
 if not found then return jsonb_build_object('status','denied'); end if;
 insert into public.webilang_lukas_reports(session_id) values(p_id) on conflict do nothing;
 select * into r from public.webilang_lukas_reports where session_id=p_id for update;
 if r.feedback is not null then return jsonb_build_object('status','complete','feedback',r.feedback); end if;
 if r.claimed_at>now()-interval '90 seconds' then return jsonb_build_object('status','processing'); end if;
 update public.webilang_lukas_invites set ended_at=coalesce(ended_at,now()) where id=b.id;
 update public.webilang_lukas_reports set claimed_at=now() where session_id=p_id;
 return jsonb_build_object('status','claimed','turns',r.turns);
end;$$;

create or replace function public.webilang_lukas_report_save(p_id uuid,p_generation integer,p_feedback jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 if p_feedback is null or jsonb_typeof(p_feedback)<>'object' or octet_length(p_feedback::text)>30000 then return false; end if;
 update public.webilang_lukas_reports r set feedback=p_feedback,completed_at=now()
 from public.webilang_lukas_invites b
 where r.session_id=p_id and b.session_id=r.session_id and b.direct_generation=p_generation and p_generation>0 and b.ended_at is not null and b.expires_at>now()-interval '10 minutes' and r.claimed_at is not null and r.feedback is null
 returning r.session_id into touched;
 return touched is not null;
end;$$;
create or replace function public.webilang_lukas_report_release(p_id uuid,p_generation integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 update public.webilang_lukas_reports r set claimed_at=null from public.webilang_lukas_invites b where r.session_id=p_id and b.session_id=r.session_id and b.direct_generation=p_generation and p_generation>0 and r.feedback is null returning r.session_id into touched;
 return touched is not null;
end;$$;
create or replace function public.webilang_lukas_report_list()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.webilang_admins where user_id=auth.uid()) then return '[]'::jsonb; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',r.session_id,'topic',b.topic,'level',b.level,'email',b.email,'endedAt',b.ended_at,'feedbackReady',r.feedback is not null) order by b.ended_at desc) from public.webilang_lukas_reports r join public.webilang_lukas_invites b on b.session_id=r.session_id where b.teacher_id=auth.uid() and b.ended_at is not null),'[]'::jsonb);
end;$$;
create or replace function public.webilang_lukas_report_read(p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.webilang_admins where user_id=auth.uid()) then return null; end if;
 return (select jsonb_build_object('topic',b.topic,'level',b.level,'email',b.email,'endedAt',b.ended_at,'feedback',r.feedback,'turns',r.turns) from public.webilang_lukas_reports r join public.webilang_lukas_invites b on b.session_id=r.session_id where r.session_id=p_id and b.teacher_id=auth.uid() and b.ended_at is not null);
end;$$;
revoke all on function public.webilang_lukas_report_append(uuid,integer,jsonb),public.webilang_lukas_report_resume(uuid,integer),public.webilang_lukas_report_claim(uuid,integer),public.webilang_lukas_report_save(uuid,integer,jsonb),public.webilang_lukas_report_release(uuid,integer),public.webilang_lukas_report_list(),public.webilang_lukas_report_read(uuid) from public,anon,authenticated;
grant execute on function public.webilang_lukas_report_append(uuid,integer,jsonb),public.webilang_lukas_report_resume(uuid,integer),public.webilang_lukas_report_claim(uuid,integer),public.webilang_lukas_report_save(uuid,integer,jsonb),public.webilang_lukas_report_release(uuid,integer) to anon,authenticated;
grant execute on function public.webilang_lukas_report_list(),public.webilang_lukas_report_read(uuid) to authenticated;
commit;
