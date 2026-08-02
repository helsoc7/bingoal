-- ============================================================================
-- Migration: reroll_slot erlaubt jetzt jeden Status (nicht nur offen/abgelehnt)
-- ============================================================================
-- Im Supabase Dashboard -> SQL Editor -> New Query einfügen und ausführen.
-- Sicher mehrfach ausführbar (create or replace).
-- ============================================================================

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
