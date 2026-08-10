import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import Modal from "../components/Modal";
import Avatar from "../components/Avatar";
import { GRID_SIZE } from "../lib/bingo";
import type {
  BingoEntry,
  ChallengePoolItem,
  EntryStatus,
  MemberRow,
  PendingReviewRow,
  Profile,
} from "../types";
import type { DragEvent } from "react";

type Tab = "pending" | "approved" | "overview" | "pool" | "members";

const SLOT_COUNT = 16;

function neighborPosition(
  pos: number,
  dir: "up" | "down" | "left" | "right",
): number | null {
  const row = Math.floor(pos / GRID_SIZE);
  const col = pos % GRID_SIZE;
  if (dir === "up") return row > 0 ? pos - GRID_SIZE : null;
  if (dir === "down") return row < GRID_SIZE - 1 ? pos + GRID_SIZE : null;
  if (dir === "left") return col > 0 ? pos - 1 : null;
  return col < GRID_SIZE - 1 ? pos + 1 : null;
}

export default function Admin() {
  const [tab, setTab] = useState<Tab>("pending");
  const [bannerRefreshKey, setBannerRefreshKey] = useState(0);
  const [focusMemberId, setFocusMemberId] = useState<string | null>(null);

  function goToMember(id: string) {
    setFocusMemberId(id);
    setTab("members");
    setBannerRefreshKey((k) => k + 1);
  }

  return (
    <div className="flex-1 max-w-3xl w-full mx-auto px-4 py-6 sm:py-10">
      <h1 className="text-2xl font-bold text-club-950 mb-4">Admin-Bereich</h1>

      <AdminBanner
        refreshKey={bannerRefreshKey}
        onJumpToPending={() => {
          setTab("pending");
          setBannerRefreshKey((k) => k + 1);
        }}
      />

      <div className="flex gap-1 mb-6 rounded-lg bg-slate-100 p-1 text-sm font-medium w-fit flex-wrap">
        {(
          [
            ["pending", "Freigaben"],
            ["approved", "Freigegeben"],
            ["overview", "Übersicht"],
            ["pool", "Pool"],
            ["members", "Mitglieder"],
          ] as [Tab, string][]
        ).map(([value, label]) => (
          <button
            key={value}
            onClick={() => {
              setTab(value);
              setBannerRefreshKey((k) => k + 1);
            }}
            className={`rounded-md px-4 py-2 transition-colors cursor-pointer ${
              tab === value
                ? "bg-white text-club-800 shadow"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "pending" && <ReviewQueue status="pending" />}
      {tab === "approved" && <ReviewQueue status="approved" />}
      {tab === "overview" && <OverviewTab onSelectMember={goToMember} />}
      {tab === "pool" && <PoolManager />}
      {tab === "members" && (
        <MembersManager expandedId={focusMemberId} onExpandedChange={setFocusMemberId} />
      )}
    </div>
  );
}

function AdminBanner({
  refreshKey,
  onJumpToPending,
}: {
  refreshKey: number;
  onJumpToPending: () => void;
}) {
  const [pendingCount, setPendingCount] = useState(0);
  const [incompleteCount, setIncompleteCount] = useState(0);
  const [poolCount, setPoolCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void load();
  }, [refreshKey]);

  async function load() {
    setLoading(true);
    const [{ count: pending }, { data: profiles }, { data: entries }, { count: pool }] =
      await Promise.all([
        supabase
          .from("bingo_entries")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending"),
        supabase.from("profiles").select("id"),
        supabase.from("bingo_entries").select("user_id"),
        supabase.from("challenge_pool").select("id", { count: "exact", head: true }),
      ]);

    const counts = new Map<string, number>();
    (entries ?? []).forEach((e: { user_id: string }) =>
      counts.set(e.user_id, (counts.get(e.user_id) ?? 0) + 1),
    );
    const incomplete = ((profiles as { id: string }[]) ?? []).filter(
      (p) => (counts.get(p.id) ?? 0) < SLOT_COUNT,
    ).length;

    setPendingCount(pending ?? 0);
    setIncompleteCount(incomplete);
    setPoolCount(pool ?? 0);
    setLoading(false);
  }

  if (loading) return null;

  const allClear = pendingCount === 0 && incompleteCount === 0 && poolCount >= SLOT_COUNT;

  if (allClear) {
    return (
      <div className="mb-6 rounded-xl bg-club-50 border border-club-100 px-4 py-3 text-sm text-club-800">
        Alles im grünen Bereich — keine offenen Freigaben, alle Boards vollständig.
      </div>
    );
  }

  return (
    <div className="mb-6 flex flex-wrap gap-3">
      {pendingCount > 0 && (
        <button
          onClick={onJumpToPending}
          className="rounded-xl bg-club-700 hover:bg-club-800 text-white px-4 py-3 text-sm font-semibold transition-colors cursor-pointer text-left"
        >
          {pendingCount} {pendingCount === 1 ? "Einreichung wartet" : "Einreichungen warten"} auf
          Freigabe →
        </button>
      )}
      {incompleteCount > 0 && (
        <div className="rounded-xl bg-club-50 border border-club-200 text-club-800 px-4 py-3 text-sm font-medium">
          {incompleteCount} {incompleteCount === 1 ? "Mitglied hat" : "Mitglieder haben"} ein
          unvollständiges Board
        </div>
      )}
      {poolCount < SLOT_COUNT && (
        <div className="rounded-xl bg-slate-100 border border-slate-200 text-slate-600 px-4 py-3 text-sm font-medium">
          Pool hat nur {poolCount} Challenges (empfohlen: mind. {SLOT_COUNT})
        </div>
      )}
    </div>
  );
}

function OverviewTab({ onSelectMember }: { onSelectMember: (id: string) => void }) {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [entries, setEntries] = useState<BingoEntry[]>([]);
  const [pool, setPool] = useState<ChallengePoolItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void load();
  }, []);

  async function load() {
    setLoading(true);
    const [{ data: profileData }, { data: entryData }, { data: poolData }] = await Promise.all([
      supabase.from("profiles").select("*").order("name", { ascending: true }),
      supabase.from("bingo_entries").select("*"),
      supabase.from("challenge_pool").select("*").order("created_at", { ascending: true }),
    ]);
    setProfiles((profileData as Profile[]) ?? []);
    setEntries((entryData as BingoEntry[]) ?? []);
    setPool((poolData as ChallengePoolItem[]) ?? []);
    setLoading(false);
  }

  if (loading) return <p className="text-slate-400">Lade…</p>;

  const entriesByUser = new Map<string, BingoEntry[]>();
  for (const e of entries) {
    const list = entriesByUser.get(e.user_id) ?? [];
    list.push(e);
    entriesByUser.set(e.user_id, list);
  }

  const poolUsage = new Map<string, number>();
  for (const e of entries) {
    if (e.pool_item_id) poolUsage.set(e.pool_item_id, (poolUsage.get(e.pool_item_id) ?? 0) + 1);
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-sm font-semibold text-club-950 mb-3">Alle Boards</h2>
        {profiles.length === 0 ? (
          <p className="text-sm text-slate-400">Noch keine Mitglieder.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {profiles.map((p) => {
              const list = entriesByUser.get(p.id) ?? [];
              const byPos = new Map(list.map((e) => [e.position, e]));
              const approved = list.filter((e) => e.status === "approved").length;
              const customCount = list.filter((e) => e.is_custom).length;

              return (
                <button
                  key={p.id}
                  onClick={() => onSelectMember(p.id)}
                  className="bg-white rounded-xl border border-slate-200 hover:border-club-300 hover:shadow-md p-3 flex items-center gap-3 text-left transition-all cursor-pointer"
                >
                  <Avatar url={p.avatar_url} name={p.name} size="sm" />
                  <div className="grid grid-cols-4 gap-0.5 shrink-0">
                    {Array.from({ length: SLOT_COUNT }, (_, pos) => {
                      const e = byPos.get(pos);
                      const cls = !e
                        ? "bg-slate-50 border border-dashed border-slate-200"
                        : e.status === "approved"
                          ? "bg-gradient-to-br from-club-600 to-club-900"
                          : e.status === "pending"
                            ? "bg-club-300"
                            : e.status === "rejected"
                              ? "bg-white border border-dashed border-slate-300"
                              : "bg-white border border-club-100";
                      return (
                        <div
                          key={pos}
                          title={e ? `${e.title} — ${STATUS_LABEL[e.status]}` : "leer"}
                          className={`w-3.5 h-3.5 rounded-sm ${cls}`}
                        />
                      );
                    })}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-club-950 truncate text-sm">
                      {p.name}
                      {p.is_admin && (
                        <span className="ml-1.5 text-[10px] text-club-600 font-medium align-middle">
                          Admin
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500">
                      {approved}/{list.length} freigegeben · {customCount} individuell
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div>
        <h2 className="text-sm font-semibold text-club-950 mb-3">Alle Challenges im Pool</h2>
        {pool.length === 0 ? (
          <p className="text-sm text-slate-400">Noch keine Challenges im Pool.</p>
        ) : (
          <ul className="space-y-2">
            {pool.map((item) => (
              <li
                key={item.id}
                className="bg-white rounded-lg border border-slate-200 px-4 py-2.5 flex items-center justify-between gap-3"
              >
                <span className="text-sm text-club-950 truncate">{item.title}</span>
                <span className="shrink-0 text-xs font-semibold text-club-600 bg-club-50 px-2 py-0.5 rounded-full">
                  {poolUsage.get(item.id) ?? 0}× vergeben
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function ReviewQueue({ status }: { status: "pending" | "approved" }) {
  const [rows, setRows] = useState<PendingReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    void load();
  }, [status]);

  async function load() {
    setLoading(true);
    const { data, error } = await supabase
      .from("bingo_entries")
      .select("*, profiles!bingo_entries_user_id_fkey(id, name)")
      .eq("status", status)
      .order("submitted_at", { ascending: true });

    if (!error && data) setRows(data as unknown as PendingReviewRow[]);
    setLoading(false);
  }

  async function decide(entryId: string, newStatus: "approved" | "rejected" | "open") {
    setBusyId(entryId);
    const patch: Record<string, unknown> = { status: newStatus };
    if (newStatus === "open") {
      patch.decided_at = null;
      patch.decided_by = null;
    }
    const { error } = await supabase.from("bingo_entries").update(patch).eq("id", entryId);
    if (!error) await load();
    setBusyId(null);
  }

  if (loading) return <p className="text-slate-400">Lade…</p>;

  if (rows.length === 0) {
    return (
      <p className="text-slate-500">
        {status === "pending"
          ? "Aktuell warten keine Einreichungen auf Freigabe."
          : "Noch nichts freigegeben."}
      </p>
    );
  }

  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li
          key={row.id}
          className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between gap-4"
        >
          <div className="min-w-0">
            <p className="font-semibold text-club-950 truncate">{row.title}</p>
            <p className="text-sm text-slate-500 truncate">{row.profiles.name}</p>
          </div>
          <div className="flex gap-2 shrink-0">
            {status === "pending" ? (
              <>
                <button
                  disabled={busyId === row.id}
                  onClick={() => decide(row.id, "approved")}
                  className="rounded-lg bg-club-700 hover:bg-club-800 text-white text-sm font-semibold px-3 py-1.5 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  Freigeben
                </button>
                <button
                  disabled={busyId === row.id}
                  onClick={() => decide(row.id, "rejected")}
                  className="rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-sm font-semibold px-3 py-1.5 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  Ablehnen
                </button>
              </>
            ) : (
              <button
                disabled={busyId === row.id}
                onClick={() => decide(row.id, "open")}
                className="rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold px-3 py-1.5 transition-colors disabled:opacity-60 cursor-pointer"
              >
                Zurücknehmen
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function PoolManager() {
  const [items, setItems] = useState<ChallengePoolItem[]>([]);
  const [members, setMembers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newTarget, setNewTarget] = useState("pool");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  useEffect(() => {
    void load();
  }, []);

  async function load() {
    setLoading(true);
    const [{ data, error }, { data: memberData }] = await Promise.all([
      supabase.from("challenge_pool").select("*").order("created_at", { ascending: true }),
      supabase.from("profiles").select("*").order("name", { ascending: true }),
    ]);
    if (!error && data) setItems(data);
    if (memberData) setMembers(memberData as Profile[]);
    setLoading(false);
  }

  async function submitNew() {
    if (!newTitle.trim()) return;
    setAdding(true);

    let errorMessage: string | null = null;

    if (newTarget === "pool") {
      const { error } = await supabase
        .from("challenge_pool")
        .insert({ title: newTitle.trim(), description: newDesc.trim() || null });
      errorMessage = error?.message ?? null;
    } else {
      const { data: existing } = await supabase
        .from("bingo_entries")
        .select("position, status, is_custom")
        .eq("user_id", newTarget);
      const rows = existing ?? [];
      const used = new Set(rows.map((e) => e.position));

      let position = -1;
      // 1. Eine wirklich leere Position (sollte nach dem ersten Auslosen
      //    normalerweise nicht mehr vorkommen).
      for (let i = 0; i < SLOT_COUNT; i++) {
        if (!used.has(i)) {
          position = i;
          break;
        }
      }
      if (position === -1) {
        // 2. Bevorzugt ein noch unangetastetes (Pool-)Feld, niedrigste
        //    Position zuerst — dadurch rutscht jede weitere individuelle
        //    Challenge automatisch auf das nächste Feld, statt immer
        //    dasselbe (bereits individuelle) Feld zu überschreiben.
        const untouchedOpen = rows
          .filter((e) => e.status === "open" && !e.is_custom)
          .sort((a, b) => a.position - b.position)[0];
        if (untouchedOpen) {
          position = untouchedOpen.position;
        } else {
          // 3. Sonst irgendein offenes Feld, niedrigste Position zuerst.
          const anyOpen = rows
            .filter((e) => e.status === "open")
            .sort((a, b) => a.position - b.position)[0];
          position = anyOpen ? anyOpen.position : -1;
        }
      }

      if (position === -1) {
        errorMessage =
          "Dieses Mitglied hat kein freies oder offenes Feld mehr. Bitte im Mitglieder-Tab gezielt ein Feld überschreiben.";
      } else {
        const { error } = await supabase.rpc("set_custom_challenge", {
          target_user: newTarget,
          target_position: position,
          new_title: newTitle.trim(),
          new_description: newDesc.trim() || null,
        });
        errorMessage = error?.message ?? null;
      }
    }

    if (errorMessage) {
      setAddError(errorMessage);
    } else {
      setAddError(null);
      setNewTitle("");
      setNewDesc("");
      setNewTarget("pool");
      setShowAdd(false);
      await load();
    }
    setAdding(false);
  }

  async function updateItem(id: string, patch: Partial<ChallengePoolItem>) {
    setSavingId(id);
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
    await supabase.from("challenge_pool").update(patch).eq("id", id);
    setSavingId(null);
  }

  async function deleteItem(id: string) {
    if (
      !confirm(
        "Diese Challenge aus dem Pool löschen? Bereits ausgeloste Felder behalten ihren Titel trotzdem.",
      )
    )
      return;
    await supabase.from("challenge_pool").delete().eq("id", id);
    await load();
  }

  if (loading) return <p className="text-slate-400">Lade…</p>;

  return (
    <div>
      {showAdd ? (
        <div className="mb-4 rounded-xl border border-club-200 bg-club-50/40 p-4 space-y-2">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Titel der Challenge"
            className="input font-medium"
          />
          <textarea
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Beschreibung (optional)"
            rows={2}
            className="input text-sm resize-none"
          />
          <select
            value={newTarget}
            onChange={(e) => setNewTarget(e.target.value)}
            className="input text-sm"
          >
            <option value="pool">Allgemeiner Pool (zufällig verlost)</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                Nur für {m.name}
              </option>
            ))}
          </select>
          {addError && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
              {addError}
            </p>
          )}
          <div className="flex gap-2">
            <button
              disabled={adding || !newTitle.trim()}
              onClick={submitNew}
              className="rounded-lg bg-club-700 hover:bg-club-800 text-white text-sm font-semibold px-4 py-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {adding ? "Speichert…" : "Hinzufügen"}
            </button>
            <button
              onClick={() => {
                setShowAdd(false);
                setAddError(null);
              }}
              className="rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-sm font-semibold px-4 py-2 transition-colors cursor-pointer"
            >
              Abbrechen
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setShowAdd(true)}
          className="mb-4 w-full rounded-lg border-2 border-dashed border-slate-200 hover:border-club-300 hover:bg-club-50/50 text-slate-500 hover:text-club-700 font-medium py-3 transition-colors cursor-pointer"
        >
          + Challenge hinzufügen
        </button>
      )}

      <p className="text-sm text-slate-500 mb-4">
        {items.length} Challenges im Pool
        {items.length < SLOT_COUNT && (
          <span className="text-club-700">
            {" "}
            — mindestens {SLOT_COUNT} empfohlen, damit jedes Board voll ausgelost werden kann.
          </span>
        )}
      </p>

      <ul className="space-y-3">
        {items.map((item) => (
          <li key={item.id} className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0 space-y-2">
                <input
                  type="text"
                  defaultValue={item.title}
                  onBlur={(e) => {
                    if (e.target.value !== item.title) {
                      updateItem(item.id, { title: e.target.value });
                    }
                  }}
                  className="input font-medium"
                  placeholder="Titel der Challenge"
                />
                <textarea
                  defaultValue={item.description ?? ""}
                  onBlur={(e) => {
                    if (e.target.value !== (item.description ?? "")) {
                      updateItem(item.id, { description: e.target.value || null });
                    }
                  }}
                  className="input text-sm resize-none"
                  rows={2}
                  placeholder="Beschreibung (optional)"
                />
              </div>
              <button
                onClick={() => deleteItem(item.id)}
                className="shrink-0 text-slate-400 hover:text-red-600 transition-colors cursor-pointer p-1"
                title="Löschen"
              >
                <TrashIcon />
              </button>
            </div>
            {savingId === item.id && (
              <p className="text-xs text-slate-400 mt-1 ml-10">Speichert…</p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function MembersManager({
  expandedId,
  onExpandedChange,
}: {
  expandedId: string | null;
  onExpandedChange: (id: string | null) => void;
}) {
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    void load();
  }, []);

  async function load() {
    setLoading(true);
    const [{ data: profiles }, { data: entries }] = await Promise.all([
      supabase.from("profiles").select("*").order("name", { ascending: true }),
      supabase.from("bingo_entries").select("user_id"),
    ]);

    const counts = new Map<string, number>();
    (entries ?? []).forEach((e: { user_id: string }) =>
      counts.set(e.user_id, (counts.get(e.user_id) ?? 0) + 1),
    );

    setMembers(
      ((profiles as Profile[]) ?? []).map((p) => ({
        ...p,
        filledCount: counts.get(p.id) ?? 0,
      })),
    );
    setLoading(false);
  }

  async function drawBoard(userId: string) {
    setBusyId(userId);
    const { error } = await supabase.rpc("assign_random_board", { target_user: userId });
    if (error) alert(error.message);
    await load();
    setBusyId(null);
  }

  if (loading) return <p className="text-slate-400">Lade…</p>;

  return (
    <div className="space-y-3">
      {members.map((m) => (
        <div key={m.id} className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-4 flex items-center justify-between gap-4">
            <div className="min-w-0 flex items-center gap-3">
              <Avatar url={m.avatar_url} name={m.name} size="sm" />
              <div className="min-w-0">
                <p className="font-semibold text-club-950 truncate">
                  {m.name}
                  {m.is_admin && (
                    <span className="ml-2 text-xs text-club-600 font-medium align-middle">
                      Admin
                    </span>
                  )}
                </p>
                <p className="text-sm text-slate-500">{m.filledCount} / {SLOT_COUNT} Felder befüllt</p>
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              {m.filledCount < SLOT_COUNT && (
                <button
                  disabled={busyId === m.id}
                  onClick={() => drawBoard(m.id)}
                  className="rounded-lg bg-club-700 hover:bg-club-800 text-white text-sm font-semibold px-3 py-1.5 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {busyId === m.id ? "Lost aus…" : "Board auslosen"}
                </button>
              )}
              <button
                onClick={() => onExpandedChange(expandedId === m.id ? null : m.id)}
                className="rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold px-3 py-1.5 transition-colors cursor-pointer"
              >
                {expandedId === m.id ? "Schließen" : "Board anzeigen"}
              </button>
            </div>
          </div>
          {expandedId === m.id && <MemberBoardDetail userId={m.id} onChanged={load} />}
        </div>
      ))}
    </div>
  );
}

function MemberBoardDetail({
  userId,
  onChanged,
}: {
  userId: string;
  onChanged: () => void;
}) {
  const [entries, setEntries] = useState<BingoEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPos, setSelectedPos] = useState<number | null>(null);
  const [customTitle, setCustomTitle] = useState("");
  const [customDesc, setCustomDesc] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void load();
  }, [userId]);

  async function load() {
    setLoading(true);
    const { data } = await supabase
      .from("bingo_entries")
      .select("*")
      .eq("user_id", userId)
      .order("position", { ascending: true });
    setEntries(data ?? []);
    setLoading(false);
  }

  const byPosition = new Map(entries.map((e) => [e.position, e]));
  const customCount = entries.filter((e) => e.is_custom).length;
  const poolCount = entries.length - customCount;

  function openSlot(position: number) {
    const entry = byPosition.get(position);
    setSelectedPos(position);
    setCustomTitle(entry?.title ?? "");
    setCustomDesc(entry?.description ?? "");
  }

  function confirmOverwrite(entry: BingoEntry | undefined): boolean {
    if (entry && entry.status !== "open") {
      return confirm(
        `Dieses Feld hat den Status "${STATUS_LABEL[entry.status]}" — trotzdem überschreiben? Der Fortschritt des Mitglieds geht dabei verloren.`,
      );
    }
    return true;
  }

  async function reroll(position: number) {
    if (!confirmOverwrite(byPosition.get(position))) return;
    setBusy(true);
    const { error } = await supabase.rpc("reroll_slot", {
      target_user: userId,
      target_position: position,
    });
    if (error) alert(error.message);
    await load();
    onChanged();
    setBusy(false);
    setSelectedPos(null);
  }

  async function saveCustom(position: number) {
    if (!customTitle.trim()) return;
    if (!confirmOverwrite(byPosition.get(position))) return;
    setBusy(true);
    const { error } = await supabase.rpc("set_custom_challenge", {
      target_user: userId,
      target_position: position,
      new_title: customTitle.trim(),
      new_description: customDesc.trim() || null,
    });
    if (error) alert(error.message);
    await load();
    onChanged();
    setBusy(false);
    setSelectedPos(null);
  }

  // Vertauscht/verschiebt nur die Position zweier Felder — Titel, Status und
  // Fortschritt bleiben dabei unangetastet, deshalb ohne Bestätigungsdialog.
  async function swapPositions(fromPos: number, toPos: number) {
    if (fromPos === toPos) return;
    setBusy(true);
    const { error } = await supabase.rpc("swap_positions", {
      target_user: userId,
      pos_a: fromPos,
      pos_b: toPos,
    });
    if (error) alert(error.message);
    await load();
    onChanged();
    setBusy(false);
  }

  async function moveSelected(dir: "up" | "down" | "left" | "right") {
    if (selectedPos === null) return;
    const target = neighborPosition(selectedPos, dir);
    if (target === null) return;
    await swapPositions(selectedPos, target);
    setSelectedPos(target);
  }

  async function shuffleBoard() {
    if (
      !confirm(
        "Alle Felder dieses Mitglieds neu anordnen? Titel und Fortschritt bleiben erhalten, nur die Position im Raster ändert sich.",
      )
    )
      return;
    setBusy(true);
    const { error } = await supabase.rpc("shuffle_board", { target_user: userId });
    if (error) alert(error.message);
    await load();
    onChanged();
    setBusy(false);
  }

  if (loading) return <p className="p-4 text-sm text-slate-400">Lade Board…</p>;

  const selectedEntry = selectedPos !== null ? byPosition.get(selectedPos) : undefined;

  return (
    <div className="border-t border-slate-100 p-4 bg-slate-50/50">
      <div className="flex items-center justify-between gap-3 mb-1">
        <p className="text-xs text-slate-500">
          {customCount} individuell · {poolCount} aus dem Pool
        </p>
        <button
          disabled={busy || entries.length < 2}
          onClick={shuffleBoard}
          className="text-xs font-semibold text-club-700 hover:text-club-800 cursor-pointer disabled:opacity-50"
        >
          🔀 Positionen mischen
        </button>
      </div>
      <p className="text-xs text-slate-400 mb-3">
        Felder lassen sich per Drag &amp; Drop verschieben.
      </p>

      <div className="grid grid-cols-4 gap-2">
        {Array.from({ length: SLOT_COUNT }, (_, position) => (
          <AdminBoardCell
            key={position}
            position={position}
            entry={byPosition.get(position)}
            onClick={() => openSlot(position)}
            onDropSwap={swapPositions}
          />
        ))}
      </div>

      {selectedPos !== null && (
        <Modal onClose={() => setSelectedPos(null)}>
          <p className="text-xs text-slate-400 mb-2">Feld {selectedPos + 1}</p>
          <div className="flex items-center gap-2 flex-wrap mb-4">
            <SourceTag isCustom={selectedEntry?.is_custom ?? false} />
            {selectedEntry ? (
              <StatusChip status={selectedEntry.status} />
            ) : (
              <span className="inline-block text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-500">
                Leer
              </span>
            )}
          </div>

          <div className="space-y-2">
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Titel"
              className="input text-sm"
            />
            <textarea
              value={customDesc}
              onChange={(e) => setCustomDesc(e.target.value)}
              placeholder="Beschreibung (optional)"
              rows={2}
              className="input text-sm resize-none"
            />
          </div>

          <div className="flex flex-wrap gap-2 mt-4">
            <button
              disabled={busy || !customTitle.trim()}
              onClick={() => saveCustom(selectedPos)}
              className="rounded-lg bg-club-700 hover:bg-club-800 text-white text-sm font-semibold px-4 py-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              Individuell speichern
            </button>
            <button
              disabled={busy}
              onClick={() => reroll(selectedPos)}
              className="rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold px-4 py-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              Zufällig neu auslosen
            </button>
            <button
              onClick={() => setSelectedPos(null)}
              className="rounded-lg text-slate-500 hover:text-slate-700 text-sm font-medium px-4 py-2 transition-colors cursor-pointer"
            >
              Schließen
            </button>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100">
            <p className="text-xs text-slate-400 mb-2">Feld verschieben</p>
            <div className="grid grid-cols-3 gap-1 w-fit">
              <span />
              <ArrowButton
                direction="up"
                disabled={busy || neighborPosition(selectedPos, "up") === null}
                onClick={() => moveSelected("up")}
              />
              <span />
              <ArrowButton
                direction="left"
                disabled={busy || neighborPosition(selectedPos, "left") === null}
                onClick={() => moveSelected("left")}
              />
              <span className="w-8 h-8" />
              <ArrowButton
                direction="right"
                disabled={busy || neighborPosition(selectedPos, "right") === null}
                onClick={() => moveSelected("right")}
              />
              <span />
              <ArrowButton
                direction="down"
                disabled={busy || neighborPosition(selectedPos, "down") === null}
                onClick={() => moveSelected("down")}
              />
              <span />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function AdminBoardCell({
  position,
  entry,
  onClick,
  onDropSwap,
}: {
  position: number;
  entry: BingoEntry | undefined;
  onClick: () => void;
  onDropSwap: (fromPos: number, toPos: number) => void;
}) {
  const [dragOver, setDragOver] = useState(false);

  function handleDragStart(e: DragEvent<HTMLButtonElement>) {
    e.dataTransfer.setData("text/plain", String(position));
    e.dataTransfer.effectAllowed = "move";
  }

  function handleDragOver(e: DragEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }

  function handleDrop(e: DragEvent<HTMLButtonElement>) {
    e.preventDefault();
    setDragOver(false);
    const fromPos = Number(e.dataTransfer.getData("text/plain"));
    if (!Number.isNaN(fromPos) && fromPos !== position) {
      onDropSwap(fromPos, position);
    }
  }

  const dragOverCls = dragOver ? "ring-2 ring-club-500" : "";

  if (!entry) {
    return (
      <button
        onClick={onClick}
        onDragOver={handleDragOver}
        onDragEnter={() => setDragOver(true)}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        className={`aspect-square rounded-xl border border-dashed border-slate-200 bg-white hover:border-club-300 flex items-center justify-center text-center p-2 transition-colors cursor-pointer ${dragOverCls}`}
      >
        <span className="text-slate-300 text-xs">leer</span>
      </button>
    );
  }

  const statusStyles: Record<EntryStatus, string> = {
    open: "bg-white border-club-100",
    pending: "bg-club-50 border-club-300",
    approved: "bg-gradient-to-br from-club-600 to-club-900 border-club-900",
    rejected: "bg-white border-dashed border-slate-200",
  };
  const isApproved = entry.status === "approved";

  return (
    <button
      draggable
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnter={() => setDragOver(true)}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      onClick={onClick}
      className={`relative aspect-square rounded-xl border p-2 flex flex-col items-center justify-center text-center gap-1 transition-all hover:shadow-md hover:-translate-y-0.5 cursor-grab active:cursor-grabbing ${statusStyles[entry.status]} ${dragOverCls}`}
    >
      <span
        className={`absolute top-1.5 right-1.5 text-[8px] font-bold tracking-wide px-1.5 py-0.5 rounded-full ${
          isApproved
            ? entry.is_custom
              ? "bg-white/25 text-white"
              : "bg-white/10 text-white/70"
            : entry.is_custom
              ? "bg-club-100 text-club-700"
              : "bg-slate-100 text-slate-400"
        }`}
      >
        {entry.is_custom ? "IND" : "POOL"}
      </span>
      <span
        className={`text-[10px] sm:text-xs font-medium leading-tight line-clamp-3 ${
          isApproved ? "text-white" : "text-club-950"
        }`}
      >
        {entry.title}
      </span>
    </button>
  );
}

function ArrowButton({
  direction,
  disabled,
  onClick,
}: {
  direction: "up" | "down" | "left" | "right";
  disabled: boolean;
  onClick: () => void;
}) {
  const rotation = {
    up: "rotate-0",
    right: "rotate-90",
    down: "rotate-180",
    left: "-rotate-90",
  }[direction];

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center transition-colors cursor-pointer"
    >
      <svg className={`w-4 h-4 text-slate-600 ${rotation}`} viewBox="0 0 20 20" fill="currentColor">
        <path
          fillRule="evenodd"
          d="M10 3a1 1 0 01.7.3l5 5a1 1 0 01-1.4 1.4L11 6.4V16a1 1 0 11-2 0V6.4L5.7 9.7a1 1 0 01-1.4-1.4l5-5A1 1 0 0110 3z"
          clipRule="evenodd"
        />
      </svg>
    </button>
  );
}

function SourceTag({ isCustom }: { isCustom: boolean }) {
  return (
    <span
      className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full ${
        isCustom ? "bg-club-100 text-club-700" : "bg-slate-100 text-slate-600"
      }`}
    >
      {isCustom ? "Individuell" : "Aus dem Pool"}
    </span>
  );
}

function StatusChip({ status }: { status: EntryStatus }) {
  return (
    <span className="inline-block text-xs font-semibold px-2.5 py-1 rounded-full bg-club-50 text-club-800">
      {STATUS_LABEL[status]}
    </span>
  );
}

const STATUS_LABEL: Record<EntryStatus, string> = {
  open: "Offen",
  pending: "Wartet auf Freigabe",
  approved: "Freigegeben",
  rejected: "Abgelehnt",
};

function TrashIcon() {
  return (
    <svg className="w-5 h-5" viewBox="0 0 20 20" fill="currentColor">
      <path
        fillRule="evenodd"
        d="M8.75 1A2.75 2.75 0 006 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 10.23 1.482l.149-.022.841 10.518A2.75 2.75 0 007.596 19h4.808a2.75 2.75 0 002.742-2.53l.841-10.52.149.023a.75.75 0 00.23-1.482A41.03 41.03 0 0014 4.193V3.75A2.75 2.75 0 0011.25 1h-2.5zM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4zM8.58 7.72a.75.75 0 00-1.5.06l.3 7.5a.75.75 0 101.5-.06l-.3-7.5zm4.34.06a.75.75 0 10-1.5-.06l-.3 7.5a.75.75 0 101.5.06l.3-7.5z"
        clipRule="evenodd"
      />
    </svg>
  );
}
