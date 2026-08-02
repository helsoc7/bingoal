-- ============================================================================
-- 20 Beispiel-Challenges für den Pool
-- ============================================================================
-- Im Supabase SQL Editor ausführen (nachdem schema.sql gelaufen ist).
-- 20 Einträge für ein 16er-Board sorgen dafür, dass die Auslosung wirklich
-- zufällig wirkt — pro Mitglied bleiben 4 Challenges unbenutzt.
-- ============================================================================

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
