-- Optional artist portraits. Existing owner-only RLS policies remain unchanged.
begin;
alter table public.webilang_artists add column if not exists portrait_data text not null default '';
do $$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.webilang_artists'::regclass and conname='artist_portrait_data_check') then
 alter table public.webilang_artists add constraint artist_portrait_data_check check (portrait_data='' or (char_length(portrait_data)<=350000 and portrait_data ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$'));
 end if;
end $$;
notify pgrst,'reload schema';
commit;
