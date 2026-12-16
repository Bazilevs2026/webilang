-- Object vision uses the existing lesson call accounting, not an additional daily cap.
-- Apply after lukas-direct-rejoin.sql.
begin;
create or replace function public.webilang_lukas_direct_consume(p_id uuid,p_generation integer,p_action text)
returns boolean language plpgsql security definer set search_path='' as $$
declare touched uuid;
begin
 if p_action not in ('lukasVideoToken','lukasRealtimeSession','lukasObserveObject') then return false; end if;
 update public.webilang_lukas_invites set calls=calls+1,
 video_tokens=video_tokens+case when p_action='lukasVideoToken' then 1 else 0 end,
 realtime_tokens=realtime_tokens+case when p_action='lukasRealtimeSession' then 1 else 0 end,
 direct_video_generation=case when p_action='lukasVideoToken' then p_generation else direct_video_generation end,
 direct_realtime_generation=case when p_action='lukasRealtimeSession' then p_generation else direct_realtime_generation end
 where session_id=p_id and student_id is null and direct_generation=p_generation and p_generation>0 and ended_at is null and coalesce(direct_deadline,expires_at)>now() and expires_at>now() and calls<126
 and (p_action<>'lukasVideoToken' or direct_video_generation<>p_generation)
 and (p_action<>'lukasRealtimeSession' or direct_realtime_generation<>p_generation)
 returning id into touched;
 return touched is not null;
end;$$;
commit;
