-- Webilang team invitations; existing school administrator remains the owner.
begin;
create schema if not exists webilang_team_private;
revoke all on schema webilang_team_private from public, anon, authenticated;
create table if not exists webilang_team_private.owner (
 user_id uuid primary key references auth.users(id) on delete restrict
);
create table if not exists webilang_team_private.members (
 email text primary key,
 role text not null check (role in ('admin','partner','developer','teacher','methodologist')),
 status text not null check (status in ('pending','active','revoked')),
 user_id uuid unique references auth.users(id) on delete set null,
 invited_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '7 days',
 updated_at timestamptz not null default now(),
 last_mail_at timestamptz,
 check (email=lower(trim(email)))
);
alter table webilang_team_private.owner enable row level security;
alter table webilang_team_private.members enable row level security;
revoke all on all tables in schema webilang_team_private from public, anon, authenticated;
do $$
begin
 if not exists(select 1 from webilang_team_private.owner) then
   if (select count(*) from public.webilang_admins) <> 1 then
     raise exception 'Expected one existing school administrator: select the owner explicitly before applying';
   end if;
   insert into webilang_team_private.owner(user_id) select user_id from public.webilang_admins;
 end if;
end $$;

create or replace function webilang_team_private.manage(p_action text, p_email text default null, p_role text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 uid uuid := auth.uid();
 own boolean;
 verified_email text;
 target text := lower(trim(coalesce(p_email,'')));
 member webilang_team_private.members%rowtype;
 result jsonb;
begin
 if uid is null then raise exception 'Sign in first' using errcode='42501'; end if;
 select lower(u.email) into verified_email from auth.users u
 where u.id=uid and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false);
 if verified_email is null then raise exception 'Verified email required' using errcode='42501'; end if;
 select exists(select 1 from webilang_team_private.owner o join public.webilang_admins a on a.user_id=o.user_id where o.user_id=uid) into own;

 if p_action='me' or p_action='accept' then
   if own then return jsonb_build_object('role','owner','status','active'); end if;
   select * into member from webilang_team_private.members m where m.user_id=uid for update;
   if found then
     if member.status='revoked' then return jsonb_build_object('status','revoked'); end if;
     if member.status='active' then return jsonb_build_object('status','active','role',member.role); end if;
   end if;
   select * into member from webilang_team_private.members m where m.email=verified_email and m.status='pending' and m.user_id is null for update;
   if not found then return jsonb_build_object('status','none'); end if;
   if member.expires_at<=now() then return jsonb_build_object('status','expired'); end if;
   if p_action='me' then return jsonb_build_object('status','pending','role',member.role); end if;
   if exists(select 1 from public.webilang_admins a where a.user_id=uid) then
     raise exception 'Existing administrator must be managed separately' using errcode='42501';
   end if;
   update webilang_team_private.members set user_id=uid,status='active',updated_at=now() where email=member.email;
   if member.role='admin' then insert into public.webilang_admins(user_id) values(uid); end if;
   return jsonb_build_object('status','active','role',member.role);
 end if;

 if not own then raise exception 'Only the Webilang owner can manage team access' using errcode='42501'; end if;
 if p_action='list' then
   select coalesce(jsonb_agg(jsonb_build_object('email',m.email,'role',m.role,'status',case when m.status='pending' and m.expires_at<=now() then 'expired' else m.status end,'invited_at',m.invited_at,'updated_at',m.updated_at) order by m.invited_at desc),'[]'::jsonb) into result from webilang_team_private.members m;
   return jsonb_build_object('owner',verified_email,'members',result);
 end if;
 if length(target)>254 or target !~ '^[^[:space:]@,;]+@[^[:space:]@,;]+\.[^[:space:]@,;]+$' then raise exception 'Enter one valid email'; end if;
 if target=verified_email or exists(select 1 from webilang_team_private.owner o join auth.users u on u.id=o.user_id where lower(u.email)=target) then raise exception 'The owner role cannot be changed here'; end if;
 if p_action in ('invite','change') and (p_role is null or p_role not in ('admin','partner','developer','teacher','methodologist')) then raise exception 'Choose a valid role'; end if;
 -- Serialize invitations and role changes for the same email, including new rows.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(target,0));
 select * into member from webilang_team_private.members m where m.email=target for update;
 if p_action='invite' then
   if found and member.status='active' then raise exception 'This member is active: use Change role'; end if;
   if exists(select 1 from public.webilang_admins a join auth.users u on u.id=a.user_id where lower(u.email)=target) then raise exception 'Existing administrator must be managed separately'; end if;
   if found and member.status='revoked' and member.user_id is not null then
     -- Re-inviting requires acceptance again from the invited verified email.
     update webilang_team_private.members set user_id=null where email=target;
   end if;
   insert into webilang_team_private.members(email,role,status)
   values(target,p_role,'pending')
   on conflict(email) do update set role=excluded.role,status='pending',user_id=null,invited_at=now(),expires_at=now()+interval '7 days',updated_at=now();
   return jsonb_build_object('status','pending');
 elsif p_action='change' then
   if not found or member.status not in ('active','pending') then raise exception 'Member is not active or pending'; end if;
   if member.status='pending' and member.expires_at<=now() then raise exception 'Send a fresh invitation'; end if;
   if member.status='active' and member.user_id is not null then
     if member.role='admin' and p_role<>'admin' then delete from public.webilang_admins where user_id=member.user_id; end if;
     if member.role<>'admin' and p_role='admin' then insert into public.webilang_admins(user_id) values(member.user_id) on conflict do nothing; end if;
   end if;
   update webilang_team_private.members set role=p_role,updated_at=now() where email=target;
   return jsonb_build_object('status',member.status,'role',p_role);
 elsif p_action='revoke' then
   if not found then raise exception 'Member not found'; end if;
   if member.role='admin' and member.user_id is not null then delete from public.webilang_admins where user_id=member.user_id; end if;
   update webilang_team_private.members set status='revoked',updated_at=now() where email=target;
   return jsonb_build_object('status','revoked');
 elsif p_action='mail' then
   if not found or member.status<>'pending' or member.expires_at<=now() then raise exception 'No current invitation'; end if;
   if member.last_mail_at>now()-interval '1 minute' then raise exception 'Wait one minute before resending'; end if;
   if (select count(*) from webilang_team_private.members where last_mail_at>now()-interval '1 hour')>=20 then raise exception 'Invitation email limit reached. Try later'; end if;
   update webilang_team_private.members set last_mail_at=now() where email=target;
   return jsonb_build_object('email',target,'role',member.role);
 end if;
 raise exception 'Unknown team action';
end $$;
revoke all on function webilang_team_private.manage(text,text,text) from public,anon,authenticated;
grant usage on schema webilang_team_private to authenticated;
grant execute on function webilang_team_private.manage(text,text,text) to authenticated;
create or replace function public.webilang_team(p_action text,p_email text default null,p_role text default null)
returns jsonb language sql security invoker set search_path='' as $$
 select webilang_team_private.manage(p_action,p_email,p_role);
$$;
revoke all on function public.webilang_team(text,text,text) from public,anon,authenticated;
grant execute on function public.webilang_team(text,text,text) to authenticated;
commit;