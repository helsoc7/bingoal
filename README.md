# BINGOAL 🥅

Das Saison-Bingo für unsere Mannschaft. Jedes Mitglied bekommt sein eigenes,
zufällig aus einem Challenge-Pool gezogenes 4×4-Bingo-Feld, hakt Erledigtes
ab, und Admins geben die Einträge frei (oder nehmen sie im Zweifel zurück).

Läuft als **PWA** — kein App Store, keine Freigabe nötig. Einfach im Safari
öffnen und "Zum Home-Bildschirm hinzufügen".

## Stack

- React + TypeScript + Vite
- Tailwind CSS v4
- Supabase (Login + Datenbank), kostenloser Free-Tier

## 1. Supabase-Projekt einrichten

1. Auf [supabase.com](https://supabase.com) ein kostenloses Projekt anlegen.
2. Im Dashboard unter **SQL Editor** eine neue Query öffnen, den Inhalt von
   [`supabase/schema.sql`](supabase/schema.sql) einfügen und ausführen.
   Das legt alle Tabellen, Sicherheits-Regeln und Automatismen an.
3. Optional direkt danach [`supabase/seed_pool.sql`](supabase/seed_pool.sql)
   ausführen, um mit 20 Beispiel-Challenges im Pool zu starten.
4. Unter **Project Settings → API** die `Project URL` und den
   `anon`/`public`/`publishable` Key kopieren (**nicht** den `service_role`
   bzw. `secret` Key — der darf niemals im Frontend landen).
5. Im Projektordner:

   ```bash
   cp .env.example .env
   ```

   und die beiden Werte in `.env` eintragen.

6. Optional: unter **Authentication → Providers → Email** die
   E-Mail-Bestätigung deaktivieren, damit sich Mitglieder ohne Klick auf
   einen Bestätigungslink sofort anmelden können (praktisch für eine
   interne Team-App).

> **Läuft dein Supabase-Projekt schon mit dem alten Schema (gemeinsames
> Board ohne Pool)?** Dann stattdessen
> [`supabase/migrations/002_challenge_pool.sql`](supabase/migrations/002_challenge_pool.sql)
> ausführen — das baut die Datenbank auf das Pool-Modell um, seedet direkt
> 20 Beispiel-Challenges und lost bestehenden Mitgliedern sofort ein Board
> aus. `schema.sql` und `seed_pool.sql` müssen dann **nicht** zusätzlich
> ausgeführt werden.
>
> Läuft dein Projekt schon mit dem Pool-Modell, aber noch ohne Team-Bereich
> oder mit strengerem Reroll? Dann zusätzlich
> [`003_reroll_any_status.sql`](supabase/migrations/003_reroll_any_status.sql)
> und [`004_team_visibility.sql`](supabase/migrations/004_team_visibility.sql)
> ausführen (beide sicher mehrfach ausführbar).

## 2. Lokal starten

```bash
npm install
npm run dev
```

App öffnet sich unter `http://localhost:5173`.

## 3. Ersten Admin festlegen

1. Über die App normal registrieren (E-Mail + Passwort + Name).
2. Im Supabase SQL Editor:

   ```sql
   update public.profiles set is_admin = true
   where id = (select id from auth.users where email = 'deine@email.de');
   ```

3. In der App aus- und wieder einloggen, damit das Admin-Recht geladen wird.

## 4. Deployment (kostenlos)

Am einfachsten mit [Vercel](https://vercel.com):

1. Projekt zu GitHub pushen.
2. Bei Vercel importieren, die beiden `VITE_SUPABASE_*` Umgebungsvariablen
   eintragen, deployen.
3. Fertig — die App ist unter einer `https://…vercel.app` URL erreichbar.

## 5. Auf dem iPhone installieren

1. Deployte URL in **Safari** öffnen (wichtig: Safari, nicht Chrome).
2. Teilen-Symbol → **Zum Home-Bildschirm**.
3. App-Icon erscheint auf dem Homescreen und startet im Vollbild — wie eine
   native App, ganz ohne App Store.

## Wie es funktioniert

- Ein Admin pflegt im Bereich **Pool** eine Liste von Challenges (beliebig
  viele, empfohlen mind. 16).
- Sobald sich ein Mitglied registriert, wird ihm automatisch ein eigenes
  4×4-Board (16 Felder) zufällig aus dem Pool gezogen — jedes Mitglied hat
  dadurch ein individuelles Board.
- Im Bereich **Mitglieder** sieht ein Admin pro Mitglied den Füllstand des
  Boards, kann fehlende Felder nachträglich auslosen ("Board auslosen"),
  einzelne noch offene/abgelehnte Felder neu auslosen ("Neu auslosen"), oder
  ein Feld mit einer **individuellen Sonder-Challenge** überschreiben, die
  nur für dieses eine Mitglied gilt ("Individuell setzen"). Felder lassen
  sich außerdem per Drag & Drop oder über Pfeil-Buttons im Bearbeiten-Dialog
  auf dem Board verschieben, und "🔀 Positionen mischen" ordnet das ganze
  Board eines Mitglieds neu an (Titel/Fortschritt bleiben dabei erhalten).
- Mitglied tippt auf ein Feld → **"Als erledigt einreichen"** → Status
  wechselt auf *wartet auf Freigabe*.
- Admin sieht das im Bereich **Freigaben** und kann bestätigen oder ablehnen.
- Bereits freigegebene Einträge lassen sich unter **Freigegeben**
  zurücknehmen, falls sich ein Admin geirrt hat.
- Volle Reihen, Spalten oder Diagonalen werden automatisch als
  "🏆 Bingo-Linie" gezählt.
- Im Bereich **Team** sehen alle Mitglieder die Boards der anderen (nur
  ansehen, nicht bearbeiten) und können auf ein Profil klicken, um das
  volle Board dieser Person zu sehen.

## Projektstruktur

```
src/
  contexts/AuthContext.tsx   Login-Status & Profil
  lib/supabase.ts            Supabase-Client
  components/                Navbar, BingoCell, Modal, Route-Guards
  pages/Login.tsx             Anmeldung / Registrierung
  pages/Board.tsx             Eigenes Bingo-Feld
  pages/Team.tsx               Team-Übersicht (Boards aller Mitglieder)
  pages/TeamMemberProfile.tsx Board eines einzelnen Mitglieds ansehen
  pages/Admin.tsx             Freigaben, Pool & Mitglieder-Boards verwalten
  lib/bingo.ts                 Grid-Konstanten & Bingo-Linien-Erkennung
supabase/schema.sql          Datenbank-Schema, RLS-Policies, Trigger, RPCs
supabase/seed_pool.sql       20 Beispiel-Challenges für den Pool
```
