-- Run this single migration whether or not the earlier research migration was applied.
-- Existing reviewed research is preserved. All catalog rows are private to the owning administrator.
begin;
-- Artist Knowledge Base: explicitly teacher-reviewed notes, private to each administrator.
-- Apply in the Webilang Supabase SQL editor before saving from Research Lab.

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

create table if not exists public.webilang_artists (
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 id text not null check (id ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
 name text not null check (char_length(btrim(name)) between 1 and 160),
 research_context text not null default '' check (char_length(research_context)<=1500),
 source_url text not null default '' check (char_length(source_url)<=2000 and (source_url='' or source_url ~ '^https?://')),
 created_at timestamptz not null default now(),
 primary key(owner_id,id)
);
create table if not exists public.webilang_artworks (
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 id text not null check (id ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
 artist_id text not null,
 title text not null check (char_length(btrim(title)) between 1 and 200),
 image_url text not null default '' check (char_length(image_url)<=2000 and (image_url='' or image_url ~ '^https?://')),
 source_url text not null default '' check (char_length(source_url)<=2000 and (source_url='' or source_url ~ '^https?://')),
 author_notes text not null default '' check (char_length(author_notes)<=3000),
 created_at timestamptz not null default now(),
 primary key(owner_id,id),
 unique(owner_id,artist_id,id),
 foreign key(owner_id,artist_id) references public.webilang_artists(owner_id,id) on delete restrict
);
alter table public.webilang_artist_research add column if not exists artwork_id text;
alter table public.webilang_artist_research drop constraint if exists webilang_artist_research_artist_id_check;
-- Migrate any previously saved research without deleting or rewriting its notes.
insert into public.webilang_artists(owner_id,id,name)
select distinct owner_id,artist_id,case artist_id when 'muratov' then 'Damir Muratov' when 'shestakov' then 'Konstantin Shestakov' when 'pollock' then 'Jackson Pollock' when 'miro' then 'Joan Miró' else artist_id end
from public.webilang_artist_research where artwork_id is null
on conflict(owner_id,id) do nothing;
insert into public.webilang_artworks(owner_id,id,artist_id,title)
select distinct owner_id,'legacy-'||md5(artist_id||':'||artwork),artist_id,artwork
from public.webilang_artist_research where artwork_id is null
on conflict(owner_id,id) do nothing;
update public.webilang_artist_research set artwork_id='legacy-'||md5(artist_id||':'||artwork) where artwork_id is null;
alter table public.webilang_artist_research alter column artwork_id set not null;
do $$
begin
 if not exists(select 1 from pg_constraint where conrelid='public.webilang_artist_research'::regclass and conname='artist_research_catalog_fk') then
  alter table public.webilang_artist_research add constraint artist_research_catalog_fk foreign key(owner_id,artist_id,artwork_id) references public.webilang_artworks(owner_id,artist_id,id) on delete restrict;
 end if;
end $$;
create index if not exists webilang_artworks_owner_artist_idx on public.webilang_artworks(owner_id,artist_id);
create index if not exists webilang_research_owner_work_idx on public.webilang_artist_research(owner_id,artwork_id,reviewed_at desc);
do $$
declare t text;
begin
 foreach t in array array['webilang_artists','webilang_artworks'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon, authenticated',t);
  execute format('grant select,insert,update on public.%I to authenticated',t);
  execute format('drop policy if exists catalog_read on public.%I',t);
  execute format('drop policy if exists catalog_insert on public.%I',t);
  execute format('drop policy if exists catalog_update on public.%I',t);
  execute format('create policy catalog_read on public.%I for select to authenticated using (owner_id=(select auth.uid()) and exists(select 1 from public.webilang_admins a where a.user_id=(select auth.uid())))',t);
  execute format('create policy catalog_insert on public.%I for insert to authenticated with check (owner_id=(select auth.uid()) and exists(select 1 from public.webilang_admins a where a.user_id=(select auth.uid())))',t);
  execute format('create policy catalog_update on public.%I for update to authenticated using (owner_id=(select auth.uid()) and exists(select 1 from public.webilang_admins a where a.user_id=(select auth.uid()))) with check (owner_id=(select auth.uid()) and exists(select 1 from public.webilang_admins a where a.user_id=(select auth.uid())))',t);
 end loop;
end $$;
notify pgrst,'reload schema';
commit;
