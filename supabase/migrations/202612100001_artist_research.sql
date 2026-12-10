-- Artist Knowledge Base: explicitly teacher-reviewed notes, private to each administrator.
-- Apply in the Webilang Supabase SQL editor before saving from Research Lab.
begin;
create table if not exists public.webilang_artist_research (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 artist_id text not null check (artist_id in ('muratov','shestakov','pollock','miro')),
 artwork text not null check (char_length(artwork) between 1 and 200),
 language text not null check (language in ('en','ru')),
 question text not null check (char_length(question) between 1 and 600),
 reviewed_notes text not null check (char_length(reviewed_notes) between 1 and 20000),
 sources jsonb not null check (jsonb_typeof(sources)='array' and jsonb_array_length(sources) between 1 and 80 and octet_length(sources::text)<=240000),
 provider_request_id text not null check (char_length(provider_request_id) between 1 and 100),
 model text not null check (char_length(model) between 1 and 100),
 usage jsonb not null default '{}'::jsonb check (jsonb_typeof(usage)='object' and octet_length(usage::text)<=4000),
 cost jsonb check (cost is null or (jsonb_typeof(cost)='object' and octet_length(cost::text)<=4000)),
 reviewed_at timestamptz not null default now(),
 unique(owner_id,provider_request_id)
);
alter table public.webilang_artist_research enable row level security;
revoke all on public.webilang_artist_research from anon, authenticated;
grant select,insert,delete on public.webilang_artist_research to authenticated;
drop policy if exists artist_research_read on public.webilang_artist_research;
create policy artist_research_read on public.webilang_artist_research for select to authenticated using (owner_id=(select auth.uid()) and exists(select 1 from public.webilang_admins a where a.user_id=(select auth.uid())));
drop policy if exists artist_research_insert on public.webilang_artist_research;
create policy artist_research_insert on public.webilang_artist_research for insert to authenticated with check (owner_id=(select auth.uid()) and exists(select 1 from public.webilang_admins a where a.user_id=(select auth.uid())));
drop policy if exists artist_research_delete on public.webilang_artist_research;
create policy artist_research_delete on public.webilang_artist_research for delete to authenticated using (owner_id=(select auth.uid()) and exists(select 1 from public.webilang_admins a where a.user_id=(select auth.uid())));
create index if not exists webilang_artist_research_owner_artist_idx on public.webilang_artist_research(owner_id,artist_id,reviewed_at desc);
notify pgrst,'reload schema';
commit;
