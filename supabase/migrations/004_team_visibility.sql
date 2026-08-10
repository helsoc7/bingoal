-- ============================================================================
-- Migration: Mitglieder dürfen die Boards der anderen sehen (Team-Bereich)
-- ============================================================================
-- Im Supabase Dashboard -> SQL Editor -> New Query einfügen und ausführen.
-- Sicher mehrfach ausführbar.
-- ============================================================================

drop policy if exists "entries_select_own_or_admin" on public.bingo_entries;
drop policy if exists "entries_select_authenticated" on public.bingo_entries;

create policy "entries_select_authenticated"
  on public.bingo_entries for select
  using (auth.role() = 'authenticated');
