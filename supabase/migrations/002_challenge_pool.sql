-- ============================================================================
-- Migration: vom gemeinsamen Board (bingo_items) auf das Pool-Modell
-- ============================================================================
-- Im Supabase Dashboard -> SQL Editor -> New Query einfügen und ausführen.
-- Ersetzt die alte 5x5-/4x4-Struktur vollständig durch den Challenge-Pool.
-- `profiles` (und damit bereits registrierte Accounts) bleiben erhalten.
-- Am Ende wird der Pool mit 20 Beispiel-Challenges befüllt und das Board
-- jedes bereits bestehenden Mitglieds sofort ausgelost.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Altes aufräumen
-- ----------------------------------------------------------------------------

drop trigger if exists on_auth_user_created on auth.users;

-- cascade räumt automatisch alle an diesen Tabellen hängenden Trigger mit ab
-- (z.B. on_item_created, bingo_entries_transition) — funktioniert auch,
-- falls die Tabellen aus irgendeinem Grund gar nicht (mehr) existieren.
drop table if exists public.bingo_entries cascade;
drop table if exists public.bingo_items cascade;

-- cascade auch hier, falls noch irgendein Trigger auf diesen Funktionen
-- hängt, den die obigen table-drops nicht schon mit entfernt haben.
drop function if exists public.handle_new_item() cascade;
drop function if exists public.handle_new_user() cascade;
drop function if exists public.enforce_bingo_entry_transition() cascade;

-- ----------------------------------------------------------------------------
-- 2. Neue Tabellen
-- ----------------------------------------------------------------------------

create table if not exists public.challenge_pool (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.bingo_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  position int not null check (position >= 0 and position <= 15),
  pool_item_id uuid references public.challenge_pool (id) on delete set null,
  title text not null,
  description text,
  is_custom boolean not null default false,
  status text not null default 'open' check (status in ('open', 'pending', 'approved', 'rejected')),
  submitted_at timestamptz,
  decided_at timestamptz,
  decided_by uuid references public.profiles (id),
  unique (user_id, position)
);

-- ----------------------------------------------------------------------------
-- 3. Board-Auslosung
-- ----------------------------------------------------------------------------

create or replace function public._fill_empty_slots(target_user uuid)
returns void as $$
declare
  pos int;
begin
  if not exists (select 1 from public.challenge_pool) then
    return;
  end if;

  for pos in 0..15 loop
    if not exists (
      select 1 from public.bingo_entries where user_id = target_user and position = pos
    ) then
      insert into public.bingo_entries (user_id, position, pool_item_id, title, description, is_custom)
      select target_user, pos, cp.id, cp.title, cp.description, false
      from public.challenge_pool cp
      where cp.id not in (
        select pool_item_id from public.bingo_entries
        where user_id = target_user and pool_item_id is not null
      )
      order by random()
      limit 1;
    end if;
  end loop;
end;
$$ language plpgsql security definer set search_path = public;

revoke execute on function public._fill_empty_slots(uuid) from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)));

  perform public._fill_empty_slots(new.id);

  return new;
end;
$$ language plpgsql security definer set search_path = public;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.assign_random_board(target_user uuid)
returns void as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'admins only';
  end if;
  perform public._fill_empty_slots(target_user);
end;
$$ language plpgsql security definer set search_path = public;

grant execute on function public.assign_random_board(uuid) to authenticated;

create or replace function public.reroll_slot(target_user uuid, target_position int)
returns void as $$
declare
  new_pick record;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'admins only';
  end if;

  if not exists (
    select 1 from public.bingo_entries
    where user_id = target_user and position = target_position
  ) then
    raise exception 'no entry at this position — assign a board or set it manually first';
  end if;

  select cp.id, cp.title, cp.description into new_pick
  from public.challenge_pool cp
  where cp.id not in (
    select pool_item_id from public.bingo_entries
    where user_id = target_user and pool_item_id is not null and position <> target_position
  )
  order by random()
  limit 1;

  if new_pick is null then
    raise exception 'no unused pool challenge available';
  end if;

  update public.bingo_entries
  set pool_item_id = new_pick.id,
      title = new_pick.title,
      description = new_pick.description,
      is_custom = false,
      status = 'open',
      submitted_at = null,
      decided_at = null,
      decided_by = null
  where user_id = target_user and position = target_position;
end;
$$ language plpgsql security definer set search_path = public;

grant execute on function public.reroll_slot(uuid, int) to authenticated;

-- ----------------------------------------------------------------------------
-- 4. Statusübergänge absichern
-- ----------------------------------------------------------------------------

create or replace function public.enforce_bingo_entry_transition()
returns trigger as $$
declare
  acting_is_admin boolean;
begin
  select is_admin into acting_is_admin from public.profiles where id = auth.uid();

  if acting_is_admin then
    if new.status in ('approved', 'rejected') and new.status is distinct from old.status then
      new.decided_at := now();
      new.decided_by := auth.uid();
    end if;
    return new;
  end if;

  if auth.uid() <> old.user_id then
    raise exception 'not allowed to modify another member''s entry';
  end if;

  if old.status not in ('open', 'rejected') or new.status <> 'pending' then
    raise exception 'invalid status transition for a non-admin member';
  end if;

  new.submitted_at := now();
  new.decided_at := null;
  new.decided_by := null;
  return new;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists bingo_entries_transition on public.bingo_entries;
create trigger bingo_entries_transition
  before update on public.bingo_entries
  for each row execute function public.enforce_bingo_entry_transition();

-- ----------------------------------------------------------------------------
-- 5. Row Level Security
-- ----------------------------------------------------------------------------

alter table public.challenge_pool enable row level security;
alter table public.bingo_entries enable row level security;

drop policy if exists "pool_select_admin" on public.challenge_pool;
create policy "pool_select_admin"
  on public.challenge_pool for select
  using (exists (select 1 from public.profiles where id = auth.uid() and is_admin));

drop policy if exists "pool_insert_admin" on public.challenge_pool;
create policy "pool_insert_admin"
  on public.challenge_pool for insert
  with check (exists (select 1 from public.profiles where id = auth.uid() and is_admin));

drop policy if exists "pool_update_admin" on public.challenge_pool;
create policy "pool_update_admin"
  on public.challenge_pool for update
  using (exists (select 1 from public.profiles where id = auth.uid() and is_admin));

drop policy if exists "pool_delete_admin" on public.challenge_pool;
create policy "pool_delete_admin"
  on public.challenge_pool for delete
  using (exists (select 1 from public.profiles where id = auth.uid() and is_admin));

drop policy if exists "entries_select_own_or_admin" on public.bingo_entries;
create policy "entries_select_own_or_admin"
  on public.bingo_entries for select
  using (
    auth.uid() = user_id
    or exists (select 1 from public.profiles where id = auth.uid() and is_admin)
  );

drop policy if exists "entries_update_own_or_admin" on public.bingo_entries;
create policy "entries_update_own_or_admin"
  on public.bingo_entries for update
  using (
    auth.uid() = user_id
    or exists (select 1 from public.profiles where id = auth.uid() and is_admin)
  );

drop policy if exists "entries_insert_admin" on public.bingo_entries;
create policy "entries_insert_admin"
  on public.bingo_entries for insert
  with check (exists (select 1 from public.profiles where id = auth.uid() and is_admin));

-- ----------------------------------------------------------------------------
-- 6. Pool befüllen + bestehende Mitglieder-Boards sofort auslosen
-- ----------------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from public.challenge_pool) then
    insert into public.challenge_pool (title, description) values
      ('Hattrick geschossen',        'Drei Tore in einem Pflichtspiel erzielt.'),
      ('Vorlagenkönig',              'Drei Assists in einer Saison gegeben.'),
      ('Elfmeter verwandelt',        'Einen Strafstoß im Spiel verwandelt.'),
      ('Zu Null gespielt',           'Ein Spiel ohne Gegentor beendet.'),
      ('Auswärtssieg gefeiert',      'Bei einem Auswärtsspiel gewonnen.'),
      ('Später Sieg',                'Ein Spiel in der Nachspielzeit entschieden.'),
      ('Traumtor erzielt',           'Ein besonders sehenswertes Tor geschossen.'),
      ('Kapitänsbinde getragen',     'Als Kapitän ein Spiel angeführt.'),
      ('Debüt gefeiert',             'Erstes Pflichtspiel für die Mannschaft bestritten.'),
      ('Trainingslager überlebt',    'Am Trainingslager der Mannschaft teilgenommen.'),
      ('Teamabend organisiert',      'Ein Teamevent außerhalb des Platzes mitorganisiert.'),
      ('Fair-Play-Geste gezeigt',    'Für einen besonders fairen Moment gelobt worden.'),
      ('Gelbe Karte kassiert',       'Eine Gelbe Karte in einem Pflichtspiel gesehen.'),
      ('Pünktlichkeits-Serie',       'Fünf Trainingseinheiten in Folge pünktlich erschienen.'),
      ('Man of the Match',           'Als bester Spieler eines Spiels ausgezeichnet.'),
      ('Sieg gegen den Angstgegner', 'Gegen ein Team gewonnen, gegen das man lange nicht gewonnen hat.'),
      ('Standard verwandelt',        'Direkt aus einem Freistoß getroffen.'),
      ('Comeback gefeiert',          'Ein Spiel nach Rückstand noch gedreht.'),
      ('Neuling eingebunden',        'Einem neuen Mitglied beim Einleben geholfen.'),
      ('Spieler des Monats',         'Zum Spieler des Monats gewählt worden.');
  end if;
end $$;

do $$
declare
  p record;
begin
  for p in select id from public.profiles loop
    perform public._fill_empty_slots(p.id);
  end loop;
end $$;
