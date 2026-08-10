-- ============================================================================
-- Migration: set_custom_challenge() ersetzt den bisherigen upsert-Aufruf
-- ============================================================================
-- Grund: "insert ... on conflict" (upsert) funktioniert nicht mit einer
-- deferrable Unique-Constraint (nötig für swap_positions/shuffle_board).
-- Im Supabase Dashboard -> SQL Editor -> New Query einfügen und ausführen.
-- Sicher mehrfach ausführbar.
-- ============================================================================

create or replace function public.set_custom_challenge(
  target_user uuid,
  target_position int,
  new_title text,
  new_description text
)
returns void as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'admins only';
  end if;

  if exists (
    select 1 from public.bingo_entries
    where user_id = target_user and position = target_position
  ) then
    update public.bingo_entries
    set title = new_title,
        description = new_description,
        is_custom = true,
        pool_item_id = null,
        status = 'open',
        submitted_at = null,
        decided_at = null,
        decided_by = null
    where user_id = target_user and position = target_position;
  else
    insert into public.bingo_entries (user_id, position, title, description, is_custom, pool_item_id, status)
    values (target_user, target_position, new_title, new_description, true, null, 'open');
  end if;
end;
$$ language plpgsql security definer set search_path = public;

grant execute on function public.set_custom_challenge(uuid, int, text, text) to authenticated;
