import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";
import BingoCell from "../components/BingoCell";
import Modal from "../components/Modal";
import type { BingoEntry, EntryStatus } from "../types";

const GRID_SIZE = 4;
const SLOT_COUNT = GRID_SIZE * GRID_SIZE;

export default function Board() {
  const { profile } = useAuth();
  const [entries, setEntries] = useState<BingoEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<BingoEntry | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (profile) void loadBoard(profile.id);
  }, [profile]);

  async function loadBoard(userId: string) {
    setLoading(true);
    const { data, error } = await supabase
      .from("bingo_entries")
      .select("*")
      .eq("user_id", userId)
      .order("position", { ascending: true });

    if (!error && data) setEntries(data);
    setLoading(false);
  }

  async function submitEntry(entryId: string) {
    setSubmitting(true);
    const { error } = await supabase
      .from("bingo_entries")
      .update({ status: "pending" })
      .eq("id", entryId);

    if (!error && profile) {
      await loadBoard(profile.id);
      setSelected(null);
    }
    setSubmitting(false);
  }

  const approvedCount = entries.filter((e) => e.status === "approved").length;
  const bingoLines = useMemo(() => countBingoLines(entries), [entries]);

  const slots = useMemo(() => {
    const byPosition = new Map(entries.map((e) => [e.position, e]));
    return Array.from({ length: SLOT_COUNT }, (_, i) => byPosition.get(i) ?? null);
  }, [entries]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center text-slate-400">
        Lade dein Bingo-Feld…
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-20">
        <p className="text-slate-500 max-w-sm">
          Dein Bingo-Feld ist noch leer. Ein Admin muss es erst für dich
          auslosen.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 max-w-2xl w-full mx-auto px-4 py-6 sm:py-10">
      <div className="flex items-end justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-club-950">Dein Bingo-Feld</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {approvedCount} / {entries.length} Challenges geschafft
            {bingoLines > 0 && (
              <span className="ml-2 inline-flex items-center gap-1 text-club-700 font-semibold">
                🏆 {bingoLines} {bingoLines === 1 ? "Linie" : "Linien"}
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="w-full h-2 bg-club-50 rounded-full overflow-hidden mb-6 ring-1 ring-club-100">
        <div
          className="h-full bg-gradient-to-r from-club-500 to-club-700 rounded-full transition-all"
          style={{ width: `${(approvedCount / entries.length) * 100}%` }}
        />
      </div>

      <div className="rounded-3xl bg-white border border-club-100 shadow-xl shadow-club-900/5 p-3 sm:p-5">
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
          {slots.map((entry, i) =>
            entry ? (
              <BingoCell
                key={entry.id}
                title={entry.title}
                status={entry.status}
                isCustom={entry.is_custom}
                onClick={() => setSelected(entry)}
              />
            ) : (
              <div
                key={`empty-${i}`}
                className="aspect-square rounded-2xl border border-dashed border-club-100 bg-club-50/30 flex items-center justify-center text-club-200 text-xs"
              >
                —
              </div>
            ),
          )}
        </div>
      </div>

      <Legend />

      {selected && (
        <Modal onClose={() => setSelected(null)}>
          <div className="flex items-center gap-2 flex-wrap">
            <StatusBadge status={selected.status} />
            {selected.is_custom && (
              <span className="inline-block text-xs font-semibold px-2.5 py-1 rounded-full bg-club-50 text-club-700">
                Für dich individuell
              </span>
            )}
          </div>
          <h2 className="text-lg font-bold text-club-950 mt-3">
            {selected.title}
          </h2>
          {selected.description && (
            <p className="text-sm text-slate-600 mt-2">{selected.description}</p>
          )}

          <div className="mt-6">
            {(selected.status === "open" || selected.status === "rejected") && (
              <button
                onClick={() => submitEntry(selected.id)}
                disabled={submitting}
                className="w-full rounded-lg bg-club-700 hover:bg-club-800 text-white font-semibold py-2.5 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {submitting ? "Wird eingereicht…" : "Als erledigt einreichen"}
              </button>
            )}
            {selected.status === "pending" && (
              <p className="text-sm text-club-800 bg-club-50 border border-club-100 rounded-lg px-3 py-2">
                Wartet auf Freigabe durch einen Admin.
              </p>
            )}
            {selected.status === "approved" && (
              <p className="text-sm text-club-800 bg-club-50 border border-club-100 rounded-lg px-3 py-2">
                Freigegeben — gut gemacht!
              </p>
            )}
            <button
              onClick={() => setSelected(null)}
              className="w-full mt-2 rounded-lg text-slate-500 hover:text-slate-700 font-medium py-2 transition-colors cursor-pointer"
            >
              Schließen
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: EntryStatus }) {
  const map = {
    open: { text: "Offen", cls: "bg-club-50 text-club-700" },
    pending: { text: "Wartet auf Freigabe", cls: "bg-club-100 text-club-800" },
    approved: { text: "Freigegeben", cls: "bg-gradient-to-br from-club-600 to-club-900 text-white" },
    rejected: { text: "Abgelehnt — erneut versuchen", cls: "bg-club-50 text-club-700" },
  } as const;
  const { text, cls } = map[status];
  return (
    <span className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full ${cls}`}>
      {text}
    </span>
  );
}

function Legend() {
  const items: { label: string; cls: string }[] = [
    { label: "Offen", cls: "bg-white border border-club-100" },
    { label: "Wartet auf Freigabe", cls: "bg-gradient-to-br from-club-50 to-club-100 border border-club-300" },
    { label: "Freigegeben", cls: "bg-gradient-to-br from-club-600 to-club-900" },
    { label: "Abgelehnt", cls: "bg-white border border-dashed border-club-200" },
  ];
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2 mt-6 text-xs text-club-600">
      {items.map((it) => (
        <div key={it.label} className="flex items-center gap-1.5">
          <span className={`w-3 h-3 rounded ${it.cls}`} />
          {it.label}
        </div>
      ))}
    </div>
  );
}

function countBingoLines(entries: BingoEntry[]): number {
  if (entries.length !== SLOT_COUNT) return 0;
  const approved = new Array(SLOT_COUNT).fill(false);
  for (const e of entries) approved[e.position] = e.status === "approved";

  let lines = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    if ([...Array(GRID_SIZE)].every((_, c) => approved[r * GRID_SIZE + c])) lines++;
  }
  for (let c = 0; c < GRID_SIZE; c++) {
    if ([...Array(GRID_SIZE)].every((_, r) => approved[r * GRID_SIZE + c])) lines++;
  }
  if ([...Array(GRID_SIZE)].every((_, i) => approved[i * GRID_SIZE + i])) lines++;
  if ([...Array(GRID_SIZE)].every((_, i) => approved[i * GRID_SIZE + (GRID_SIZE - 1 - i)]))
    lines++;

  return lines;
}
