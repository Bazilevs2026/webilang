begin;
do $$
declare tid uuid; g uuid:=gen_random_uuid(); g2 uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); ka uuid:=gen_random_uuid(); kb uuid:=gen_random_uuid(); pa uuid; pb uuid; p2 uuid; x jsonb;
begin
 select teacher_id into tid from public.webilang_lukas_groups limit 1;
 insert into public.webilang_lukas_groups(id,teacher_id,topic,brief,module,level,language,minutes,timezone,meeting_id) values(g,tid,'Idle test','test','free','B1','en',20,'UTC','test-'||g);
 insert into public.webilang_lukas_group_members(invite,group_id,email) values(a,g,'one@example.invalid'),(b,g,'two@example.invalid');
 x:=public.webilang_lukas_group_access(a,true,true,ka); if x->>'status'<>'active' then raise exception 'first join %',x;end if; pa:=(x->>'presenceId')::uuid;
 update public.webilang_lukas_groups set host_id='test-host' where id=g;
 x:=public.webilang_lukas_group_access(b,true,true,kb);if x->>'status'<>'active' then raise exception 'second join %',x;end if;pb:=(x->>'presenceId')::uuid;
 x:=public.webilang_lukas_group_presence(a,ka,pa,true); if x->>'status'<>'active' then raise exception 'leave %',x;end if;
 update public.webilang_lukas_group_members set present_until=now()-interval '6 minutes' where invite=a;
 if public.webilang_lukas_group_idle_due(g) then raise exception 'active guest incorrectly closed';end if;
 x:=public.webilang_lukas_group_access(a,true,true,ka); if x->>'status'<>'active' then raise exception 'rejoin %',x;end if;p2:=(x->>'presenceId')::uuid;
 x:=public.webilang_lukas_group_presence(a,ka,pa,true);if x->>'status'<>'denied' then raise exception 'old connection can leave new one';end if;
 perform public.webilang_lukas_group_presence(a,ka,p2,true);perform public.webilang_lukas_group_presence(b,kb,pb,true);
 if public.webilang_lukas_group_idle_due(g) then raise exception 'grace missing';end if;
 update public.webilang_lukas_group_members set present_until=now()-interval '5 minutes 1 second' where group_id=g;
 if not public.webilang_lukas_group_idle_due(g) then raise exception 'timeout missing';end if;
 x:=public.webilang_lukas_group_access(a,true,true,ka); if x->>'status'<>'finished' then raise exception 'expired link accepted %',x;end if;
 insert into public.webilang_lukas_groups(id,teacher_id,topic,brief,module,level,language,minutes,timezone,meeting_id,starts_at) values(g2,tid,'No show test','test','free','B1','en',20,'UTC','test-'||g2,now()-interval '5 minutes 1 second');
 insert into public.webilang_lukas_group_members(invite,group_id,email) values(c,g2,'three@example.invalid');
 if not public.webilang_lukas_group_idle_due(g2) then raise exception 'no show failed';end if;
 perform public.webilang_lukas_group_close_idle();
 if not exists(select 1 from public.webilang_lukas_groups where id=g2 and ended_at is not null) then raise exception 'cron cleanup failed';end if;
end $$;
rollback; select 'all 7 group presence checks passed' as result;