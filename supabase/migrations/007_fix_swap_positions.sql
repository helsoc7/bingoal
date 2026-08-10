-- ============================================================================
-- Migration: Bugfix für swap_positions (traf sonst versehentlich 2 Zeilen)
-- ============================================================================
-- Im Supabase Dashboard -> SQL Editor -> New Query einfügen und ausführen.
-- Sicher mehrfach ausführbar.
-- ============================================================================

create or replace function public.swap_positions(target_user uuid, pos_a int, pos_b int)
returns void as $$
declare
  id_a uuid;
  id_b uuid;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'admins only';
  end if;

  if pos_a = pos_b then
    return;
  end if;

  select id into id_a from public.bingo_entries where user_id = target_user and position = pos_a;
  select id into id_b from public.bingo_entries where user_id = target_user and position = pos_b;

  if id_a is not null then
    update public.bingo_entries set position = pos_b where id = id_a;
  end if;
  if id_b is not null then
    update public.bingo_entries set position = pos_a where id = id_b;
  end if;
end;
$$ language plpgsql security definer set search_path = public;

grant execute on function public.swap_positions(uuid, int, int) to authenticated;
