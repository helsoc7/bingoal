-- ============================================================================
-- Migration: Profilfelder + Avatar-Upload
-- ============================================================================
-- Im Supabase Dashboard -> SQL Editor -> New Query einfügen und ausführen.
-- Sicher mehrfach ausführbar. Bestehende Profile bleiben unverändert (neue
-- Spalten starten leer/NULL).
-- ============================================================================

alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists position text;
alter table public.profiles add column if not exists jersey_number int;
alter table public.profiles add column if not exists preferred_foot text;
alter table public.profiles add column if not exists birth_date date;
alter table public.profiles add column if not exists bio text;

alter table public.profiles drop constraint if exists profiles_position_check;
alter table public.profiles add constraint profiles_position_check
  check (position in ('Torwart', 'Abwehr', 'Mittelfeld', 'Sturm', 'Flexibel'));

alter table public.profiles drop constraint if exists profiles_jersey_number_check;
alter table public.profiles add constraint profiles_jersey_number_check
  check (jersey_number is null or (jersey_number >= 1 and jersey_number <= 99));

alter table public.profiles drop constraint if exists profiles_preferred_foot_check;
alter table public.profiles add constraint profiles_preferred_foot_check
  check (preferred_foot in ('links', 'rechts', 'beidfuessig'));

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists "avatar_read_public" on storage.objects;
create policy "avatar_read_public"
  on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "avatar_insert_own" on storage.objects;
create policy "avatar_insert_own"
  on storage.objects for insert
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatar_update_own" on storage.objects;
create policy "avatar_update_own"
  on storage.objects for update
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatar_delete_own" on storage.objects;
create policy "avatar_delete_own"
  on storage.objects for delete
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
