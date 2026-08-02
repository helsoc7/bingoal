import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import Modal from "../components/Modal";
import type {
  BingoEntry,
  ChallengePoolItem,
  EntryStatus,
  MemberRow,
  PendingReviewRow,
  Profile,
} from "../types";

type Tab = "pending" | "approved" | "pool" | "members";

const SLOT_COUNT = 16;

export default function Admin() {
  const [tab, setTab] = useState<Tab>("pending");
  const [bannerRefreshKey, setBannerRefreshKey] = useState(0);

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
      {tab === "pool" && <PoolManager />}
      {tab === "members" && <MembersManager />}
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
        .select("position, status")
        .eq("user_id", newTarget);
      const rows = existing ?? [];
      const used = new Set(rows.map((e) => e.position));

      let position = -1;
      for (let i = 0; i < SLOT_COUNT; i++) {
        if (!used.has(i)) {
          position = i;
          break;
        }
      }
      if (position === -1) {
        const openSlot = rows.find((e) => e.status === "open");
        position = openSlot ? openSlot.position : -1;
      }

      if (position === -1) {
        errorMessage =
          "Dieses Mitglied hat kein freies oder offenes Feld mehr. Bitte im Mitglieder-Tab gezielt ein Feld überschreiben.";
      } else {
        const { error } = await supabase.from("bingo_entries").upsert(
          {
            user_id: newTarget,
            position,
            title: newTitle.trim(),
            description: newDesc.trim() || null,
            is_custom: true,
            pool_item_id: null,
            status: "open",
            submitted_at: null,
            decided_at: null,
            decided_by: null,
          },
          { onConflict: "user_id,position" },
        );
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

function MembersManager() {
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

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
                onClick={() => setExpanded(expanded === m.id ? null : m.id)}
                className="rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold px-3 py-1.5 transition-colors cursor-pointer"
              >
                {expanded === m.id ? "Schließen" : "Board anzeigen"}
              </button>
            </div>
          </div>
          {expanded === m.id && <MemberBoardDetail userId={m.id} onChanged={load} />}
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
    const { error } = await supabase.from("bingo_entries").upsert(
      {
        user_id: userId,
        position,
        title: customTitle.trim(),
        description: customDesc.trim() || null,
        is_custom: true,
        pool_item_id: null,
        status: "open",
        submitted_at: null,
        decided_at: null,
        decided_by: null,
      },
      { onConflict: "user_id,position" },
    );
    if (error) alert(error.message);
    await load();
    onChanged();
    setBusy(false);
    setSelectedPos(null);
  }

  if (loading) return <p className="p-4 text-sm text-slate-400">Lade Board…</p>;

  const selectedEntry = selectedPos !== null ? byPosition.get(selectedPos) : undefined;

  return (
    <div className="border-t border-slate-100 p-4 bg-slate-50/50">
      <p className="text-xs text-slate-500 mb-3">
        {customCount} individuell · {poolCount} aus dem Pool
      </p>

      <div className="grid grid-cols-4 gap-2">
        {Array.from({ length: SLOT_COUNT }, (_, position) => (
          <AdminBoardCell
            key={position}
            entry={byPosition.get(position)}
            onClick={() => openSlot(position)}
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
        </Modal>
      )}
    </div>
  );
}

function AdminBoardCell({
  entry,
  onClick,
}: {
  entry: BingoEntry | undefined;
  onClick: () => void;
}) {
  if (!entry) {
    return (
      <button
        onClick={onClick}
        className="aspect-square rounded-xl border border-dashed border-slate-200 bg-white hover:border-club-300 flex items-center justify-center text-center p-2 transition-colors cursor-pointer"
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
      onClick={onClick}
      className={`relative aspect-square rounded-xl border p-2 flex flex-col items-center justify-center text-center gap-1 transition-all hover:shadow-md hover:-translate-y-0.5 cursor-pointer ${statusStyles[entry.status]}`}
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
