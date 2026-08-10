import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import BingoCell from "../components/BingoCell";
import Modal from "../components/Modal";
import Avatar from "../components/Avatar";
import { SLOT_COUNT, countBingoLines } from "../lib/bingo";
import { FOOT_LABELS, calculateAge, formatBirthDate } from "../lib/profile";
import type { BingoEntry, EntryStatus, Profile } from "../types";

export default function TeamMemberProfile() {
  const { userId } = useParams<{ userId: string }>();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [entries, setEntries] = useState<BingoEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<BingoEntry | null>(null);

  useEffect(() => {
    if (userId) void load(userId);
  }, [userId]);

  async function load(id: string) {
    setLoading(true);
    const [{ data: profileData }, { data: entryData }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", id).single(),
      supabase
        .from("bingo_entries")
        .select("*")
        .eq("user_id", id)
        .order("position", { ascending: true }),
    ]);
    setProfile(profileData ?? null);
    setEntries(entryData ?? []);
    setLoading(false);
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
        Lade Board…
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-20 gap-2">
        <p className="text-slate-500">Mitglied nicht gefunden.</p>
        <Link to="/team" className="text-club-700 font-medium text-sm">
          Zurück zum Team
        </Link>
      </div>
    );
  }

  return (
    <div className="flex-1 max-w-2xl w-full mx-auto px-4 py-6 sm:py-10">
      <Link
        to="/team"
        className="text-sm text-slate-500 hover:text-club-700 inline-flex items-center gap-1 mb-4 transition-colors"
      >
        ← Zurück zum Team
      </Link>

      <div className="flex items-center gap-4 mb-6">
        <Avatar url={profile.avatar_url} name={profile.name} size="lg" />
        <div>
          <h1 className="text-2xl font-bold text-club-950">
            {profile.name}
            {profile.jersey_number && (
              <span className="ml-2 text-club-400 font-extrabold">#{profile.jersey_number}</span>
            )}
          </h1>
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

      {(profile.position || profile.preferred_foot || profile.birth_date || profile.bio) && (
        <div className="bg-white rounded-2xl border border-club-100 shadow-sm p-4 mb-6">
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {profile.position && (
              <div>
                <span className="text-slate-400">Position: </span>
                <span className="text-club-950 font-medium">{profile.position}</span>
              </div>
            )}
            {profile.preferred_foot && (
              <div>
                <span className="text-slate-400">Starker Fuß: </span>
                <span className="text-club-950 font-medium">
                  {FOOT_LABELS[profile.preferred_foot]}
                </span>
              </div>
            )}
            {profile.birth_date && (
              <div>
                <span className="text-slate-400">Geboren: </span>
                <span className="text-club-950 font-medium">
                  {formatBirthDate(profile.birth_date)} ({calculateAge(profile.birth_date)})
                </span>
              </div>
            )}
          </div>
          {profile.bio && (
            <p className="text-sm text-slate-600 mt-3 italic">„{profile.bio}"</p>
          )}
        </div>
      )}

      {entries.length === 0 ? (
        <p className="text-slate-500">
          Für dieses Mitglied ist noch kein Board ausgelost.
        </p>
      ) : (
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
      )}

      {selected && (
        <Modal onClose={() => setSelected(null)}>
          <div className="flex items-center gap-2 flex-wrap">
            <StatusBadge status={selected.status} />
            {selected.is_custom && (
              <span className="inline-block text-xs font-semibold px-2.5 py-1 rounded-full bg-club-50 text-club-700">
                Individuelle Challenge
              </span>
            )}
          </div>
          <h2 className="text-lg font-bold text-club-950 mt-3">{selected.title}</h2>
          {selected.description && (
            <p className="text-sm text-slate-600 mt-2">{selected.description}</p>
          )}
          <button
            onClick={() => setSelected(null)}
            className="w-full mt-6 rounded-lg text-slate-500 hover:text-slate-700 font-medium py-2 transition-colors cursor-pointer"
          >
            Schließen
          </button>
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
    rejected: { text: "Abgelehnt", cls: "bg-club-50 text-club-700" },
  } as const;
  const { text, cls } = map[status];
  return (
    <span className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full ${cls}`}>
      {text}
    </span>
  );
}
