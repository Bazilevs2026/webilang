-- Run AFTER ai-lesson-pilot-migration.sql. Student-owned practice history.
begin;
alter table public.webilang_ai_lesson_sessions add column if not exists topic text;
alter table public.webilang_ai_lesson_sessions add column if not exists feedback text check (char_length(feedback)<=18000);
alter table public.webilang_ai_lesson_sessions add column if not exists next_step text check (char_length(next_step)<=400);
alter table public.webilang_ai_lesson_sessions add column if not exists feedback_claimed_at timestamptz;
alter table public.webilang_ai_lesson_sessions add column if not exists feedback_enabled boolean not null default false;
alter table public.webilang_ai_lesson_sessions add column if not exists target_language text;
grant select(id,student_id,topic,feedback,next_step,created_at,target_language) on public.webilang_ai_lesson_sessions to authenticated;
drop policy if exists ai_own_history on public.webilang_ai_lesson_sessions;
create policy ai_own_history on public.webilang_ai_lesson_sessions for select to authenticated using (student_id=auth.uid());
create table if not exists public.webilang_ai_student_memory (
 student_id uuid primary key references auth.users(id) on delete cascade,
 note text not null default '' check (char_length(note)<=1000),
 use_history boolean not null default false
);
alter table public.webilang_ai_student_memory enable row level security;
revoke all on public.webilang_ai_student_memory from public,anon,authenticated;
grant select,insert,update,delete on public.webilang_ai_student_memory to authenticated;
drop policy if exists ai_own_memory on public.webilang_ai_student_memory;
create policy ai_own_memory on public.webilang_ai_student_memory for all to authenticated using (student_id=auth.uid()) with check(student_id=auth.uid());
create or replace function public.webilang_ai_lesson_configure(p_id uuid,p_topic text,p_feedback boolean,p_language text,p_personalise boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); result jsonb; touched uuid;
begin
 if uid is null or p_topic is null or char_length(p_topic) not between 1 and 120 or p_language not in ('en','ru') then raise exception 'Invalid lesson'; end if;
 update public.webilang_ai_lesson_sessions set topic=p_topic,feedback_enabled=coalesce(p_feedback,false),target_language=p_language
 where id=p_id and student_id=uid and ended_at is null and expires_at>now() and topic is null returning id into touched;
 if touched is null then raise exception 'Lesson unavailable'; end if;
 if not coalesce(p_personalise,false) then return '{}'::jsonb; end if;
 select jsonb_build_object('goals',left(coalesce(p.goals,''),600),'note',left(coalesce(m.note,''),1000),'recent_targets',
 coalesce((select jsonb_agg(x.next_step) from (select s.next_step from public.webilang_ai_lesson_sessions s
 where s.student_id=uid and s.feedback is not null and s.target_language=p_language and s.next_step is not null and coalesce(m.use_history,false) order by s.created_at desc limit 3) x),'[]'::jsonb))
 into result from public.student_profiles p left join public.webilang_ai_student_memory m on m.student_id=p.user_id where p.user_id=uid;
 return coalesce(result,'{}'::jsonb);
end;$$;
create or replace function public.webilang_ai_feedback_claim(p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 update public.webilang_ai_lesson_sessions set feedback_claimed_at=now(),ended_at=coalesce(ended_at,now())
 where id=p_id and student_id=auth.uid() and feedback_enabled and avatar_joins=1 and feedback_claimed_at is null and expires_at>now()-interval '10 minutes'
 returning id into touched;
 return touched is not null;
end;$$;
create or replace function public.webilang_ai_feedback_save(p_id uuid,p_feedback text,p_next text)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 if p_feedback is null or char_length(p_feedback) not between 1 and 18000 or char_length(coalesce(p_next,''))>400 then return false; end if;
 update public.webilang_ai_lesson_sessions set feedback=p_feedback,next_step=coalesce(p_next,'')
 where id=p_id and student_id=auth.uid() and feedback_enabled and feedback_claimed_at>now()-interval '5 minutes' and feedback is null returning id into touched;
 return touched is not null;
end;$$;
create or replace function public.webilang_ai_feedback_delete(p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 update public.webilang_ai_lesson_sessions set feedback=null,next_step=null,feedback_enabled=false where id=p_id and student_id=auth.uid() returning id into touched;
 return touched is not null;
end;$$;
revoke all on function public.webilang_ai_lesson_configure(uuid,text,boolean,text,boolean),public.webilang_ai_feedback_claim(uuid),public.webilang_ai_feedback_save(uuid,text,text),public.webilang_ai_feedback_delete(uuid) from public,anon,authenticated;
grant execute on function public.webilang_ai_lesson_configure(uuid,text,boolean,text,boolean),public.webilang_ai_feedback_claim(uuid),public.webilang_ai_feedback_save(uuid,text,text),public.webilang_ai_feedback_delete(uuid) to authenticated;
commit;
