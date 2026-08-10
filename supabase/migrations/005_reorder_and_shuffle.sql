-- ============================================================================
-- Migration: Felder auf einem Board umsortieren + mischen
-- ============================================================================
-- Im Supabase Dashboard -> SQL Editor -> New Query einfügen und ausführen.
-- Sicher mehrfach ausführbar.
-- ============================================================================

-- Unique-Constraint deferrable machen, damit ein Positions-Tausch (oder ein
-- ganzes Mischen) innerhalb einer Transaktion nicht an einer kurzzeitig
-- doppelten Position scheitert.
alter table public.bingo_entries
  drop constraint if exists bingo_entries_user_id_position_key;
alter table public.bingo_entries
  add constraint bingo_entries_user_id_position_key
  unique (user_id, position) deferrable initially deferred;

create or replace function public.swap_positions(target_user uuid, pos_a int, pos_b int)
returns void as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'admins only';
  end if;

  if pos_a = pos_b then
    return;
  end if;

  update public.bingo_entries set position = pos_b where user_id = target_user and position = pos_a;
  update public.bingo_entries set position = pos_a where user_id = target_user and position = pos_b;
end;
$$ language plpgsql security definer set search_path = public;

grant execute on function public.swap_positions(uuid, int, int) to authenticated;

create or replace function public.shuffle_board(target_user uuid)
returns void as $$
declare
  ids uuid[];
  shuffled_positions int[];
  i int;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'admins only';
  end if;

  select array_agg(id order by position) into ids
  from public.bingo_entries
  where user_id = target_user;

  if ids is null or array_length(ids, 1) = 0 then
    return;
  end if;

  select array_agg(pos) into shuffled_positions
  from (
    select position as pos
    from public.bingo_entries
    where user_id = target_user
    order by random()
  ) sub;

  for i in 1..array_length(ids, 1) loop
    update public.bingo_entries set position = shuffled_positions[i] where id = ids[i];
  end loop;
end;
$$ language plpgsql security definer set search_path = public;

grant execute on function public.shuffle_board(uuid) to authenticated;
