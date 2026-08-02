-- ============================================================================
-- BINGOAL — Datenbank-Schema für Supabase
-- ============================================================================
-- Ausführen in: Supabase Dashboard -> SQL Editor -> New Query -> Run
--
-- Modell: Ein Admin pflegt einen Challenge-POOL. Jedes Mitglied bekommt ein
-- eigenes 4x4-Board (16 Felder, Position 0-15), das zufällig aus dem Pool
-- gezogen wird. Admins können einzelne Felder eines Mitglieds neu auslosen
-- oder mit einer individuellen Sonder-Challenge überschreiben, die nur für
-- dieses eine Mitglied gilt.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tabellen
-- ----------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- Der Pool, aus dem Boards gezogen werden. Admins verwalten diese Liste,
-- Mitglieder sehen sie nie direkt (nur ihr eigenes gezogenes Board).
create table public.challenge_pool (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  created_at timestamptz not null default now()
);

-- Ein Feld auf dem Board eines Mitglieds. Titel/Beschreibung werden beim
-- Ziehen aus dem Pool kopiert (nicht live verknüpft), damit ein bereits
-- freigegebenes Feld sich nicht rückwirkend ändert, wenn der Pool-Eintrag
-- später bearbeitet oder gelöscht wird. is_custom = true, wenn ein Admin
-- eine individuelle Sonder-Challenge für genau dieses Mitglied gesetzt hat.
create table public.bingo_entries (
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
-- 2. Board-Auslosung
-- ----------------------------------------------------------------------------
-- Interne Funktion: befüllt alle noch leeren Positionen (0-15) eines
-- Mitglieds mit zufälligen, für dieses Mitglied noch nicht verwendeten
-- Pool-Einträgen. Kein direkter Client-Zugriff (siehe REVOKE unten) —
-- wird nur von den beiden gesicherten Funktionen darunter aufgerufen.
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

-- Bei Registrierung: Profil anlegen + sofort ein Board auslosen (füllt nur,
-- was der Pool zu diesem Zeitpunkt hergibt — reicht der Pool nicht für alle
-- 16 Felder, bleibt der Rest leer, bis ein Admin den Pool erweitert und im
-- Mitglieder-Bereich "Board auslosen" klickt).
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

-- Admin-RPC: fehlende Felder eines bestimmten Mitglieds auslosen
-- (z.B. wenn der Pool inzwischen gewachsen ist). Nur für Admins.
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

-- Admin-RPC: ein einzelnes Feld neu auslosen. Admins dürfen das für jedes
-- Feld tun, unabhängig vom Status — die App fragt vorher clientseitig nach,
-- falls dadurch Fortschritt (wartet auf Freigabe / freigegeben) verloren geht.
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
-- 3. Statusübergänge absichern
-- ----------------------------------------------------------------------------
-- Mitglieder dürfen ausschließlich eigene Einträge von 'open'/'rejected' auf
-- 'pending' setzen (= "als erledigt einreichen"). Admins dürfen jedes Feld
-- bearbeiten (freigeben/ablehnen/zurücknehmen/individuell setzen); decided_at
-- /decided_by werden dabei nur bei einer echten Freigabe/Ablehnung gesetzt.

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

create trigger bingo_entries_transition
  before update on public.bingo_entries
  for each row execute function public.enforce_bingo_entry_transition();

-- Verhindert, dass sich Mitglieder selbst Admin-Rechte geben.
-- auth.uid() ist NULL, wenn die Änderung direkt im SQL Editor (bzw. über den
-- service_role Key) läuft statt über die App mit einer Nutzer-Session — das
-- muss erlaubt bleiben, sonst lässt sich nie ein erster Admin bootstrappen.
-- Über die App (mit Nutzer-Session) bleibt die Selbstbeförderung weiterhin
-- gesperrt.
create or replace function public.protect_admin_flag()
returns trigger as $$
begin
  if new.is_admin is distinct from old.is_admin then
    if auth.uid() is not null and not exists (
      select 1 from public.profiles where id = auth.uid() and is_admin
    ) then
      raise exception 'not allowed to change admin flag';
    end if;
  end if;
  return new;
end;
$$ language plpgsql security definer set search_path = public;

create trigger protect_admin_flag_trigger
  before update on public.profiles
  for each row execute function public.protect_admin_flag();

-- ----------------------------------------------------------------------------
-- 4. Row Level Security
-- ----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.challenge_pool enable row level security;
alter table public.bingo_entries enable row level security;

-- profiles: alle angemeldeten Nutzer dürfen Namen sehen (z.B. in der
-- Freigabe-Liste), aber nur das eigene Profil bearbeiten.
create policy "profiles_select_authenticated"
  on public.profiles for select
  using (auth.role() = 'authenticated');

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- challenge_pool: ausschließlich für Admins sichtbar und verwaltbar —
-- Mitglieder sollen den Pool nicht einsehen können (Überraschungseffekt).
create policy "pool_select_admin"
  on public.challenge_pool for select
  using (exists (select 1 from public.profiles where id = auth.uid() and is_admin));

create policy "pool_insert_admin"
  on public.challenge_pool for insert
  with check (exists (select 1 from public.profiles where id = auth.uid() and is_admin));

create policy "pool_update_admin"
  on public.challenge_pool for update
  using (exists (select 1 from public.profiles where id = auth.uid() and is_admin));

create policy "pool_delete_admin"
  on public.challenge_pool for delete
  using (exists (select 1 from public.profiles where id = auth.uid() and is_admin));

-- bingo_entries: eigene Einträge oder alle (Admin) lesen/aktualisieren.
-- Insert läuft normalerweise über die Auslosungs-Funktionen oben (security
-- definer, umgeht RLS) — die Insert-Policy hier deckt nur den Sonderfall ab,
-- dass ein Admin ein bislang leeres Feld direkt mit einer individuellen
-- Challenge befüllt (Upsert aus dem Mitglieder-Bereich der App).
create policy "entries_select_own_or_admin"
  on public.bingo_entries for select
  using (
    auth.uid() = user_id
    or exists (select 1 from public.profiles where id = auth.uid() and is_admin)
  );

create policy "entries_update_own_or_admin"
  on public.bingo_entries for update
  using (
    auth.uid() = user_id
    or exists (select 1 from public.profiles where id = auth.uid() and is_admin)
  );

create policy "entries_insert_admin"
  on public.bingo_entries for insert
  with check (exists (select 1 from public.profiles where id = auth.uid() and is_admin));

-- ----------------------------------------------------------------------------
-- 5. Ersten Admin setzen
-- ----------------------------------------------------------------------------
-- Nachdem sich der erste Nutzer über die App registriert hat, hier einmalig
-- ausführen (E-Mail anpassen), um ihn zum Admin zu machen:
--
-- update public.profiles set is_admin = true
-- where id = (select id from auth.users where email = 'admin@example.com');

-- ----------------------------------------------------------------------------
-- 6. Beispiel-Pool (optional, siehe auch supabase/seed_pool.sql)
-- ----------------------------------------------------------------------------
-- insert into public.challenge_pool (title, description) values
--   ('Hattrick geschossen', 'Drei Tore in einem Pflichtspiel erzielt.'),
--   ('Man of the Match', 'Als bester Spieler eines Spiels ausgezeichnet.');
