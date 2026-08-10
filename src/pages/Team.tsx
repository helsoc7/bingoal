import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import Avatar from "../components/Avatar";
import { SLOT_COUNT, countBingoLines } from "../lib/bingo";
import type { BingoEntry, Profile } from "../types";

export default function Team() {
  const navigate = useNavigate();
  const [members, setMembers] = useState<Profile[]>([]);
  const [entries, setEntries] = useState<BingoEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void load();
  }, []);

  async function load() {
    setLoading(true);
    const [{ data: profileData }, { data: entryData }] = await Promise.all([
      supabase.from("profiles").select("*").order("name", { ascending: true }),
      supabase.from("bingo_entries").select("*"),
    ]);
    setMembers((profileData as Profile[]) ?? []);
    setEntries((entryData as BingoEntry[]) ?? []);
    setLoading(false);
  }

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center text-slate-400">
        Lade Team…
      </div>
    );
  }

  const entriesByUser = new Map<string, BingoEntry[]>();
  for (const e of entries) {
    const list = entriesByUser.get(e.user_id) ?? [];
    list.push(e);
    entriesByUser.set(e.user_id, list);
  }

  return (
    <div className="flex-1 max-w-2xl w-full mx-auto px-4 py-6 sm:py-10">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-club-950 mb-1">Team</h1>
          <p className="text-sm text-slate-500">
            Sieh dir die Boards deiner Mannschaftskolleg:innen an.
          </p>
        </div>
        <RankingWidget members={members} entriesByUser={entriesByUser} />
      </div>

      {members.length === 0 ? (
        <p className="text-slate-500">Noch keine Mitglieder.</p>
      ) : (
        <div className="space-y-3">
          {members.map((m) => {
            const list = entriesByUser.get(m.id) ?? [];
            const byPos = new Map(list.map((e) => [e.position, e]));
            const approved = list.filter((e) => e.status === "approved").length;
            const lines = countBingoLines(list);

            return (
              <button
                key={m.id}
                onClick={() => navigate(`/team/${m.id}`)}
                className="w-full bg-white rounded-xl border border-slate-200 hover:border-club-300 hover:shadow-md p-4 flex items-center gap-4 text-left transition-all cursor-pointer"
              >
                <Avatar url={m.avatar_url} name={m.name} size="md" />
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
                    return <div key={pos} className={`w-3.5 h-3.5 rounded-sm ${cls}`} />;
                  })}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-club-950 truncate">
                    {m.name}
                    {m.is_admin && (
                      <span className="ml-2 text-xs text-club-600 font-medium align-middle">
                        Admin
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-slate-500">
                    {approved} / {list.length} Challenges geschafft
                    {lines > 0 && (
                      <span className="ml-1.5 text-club-700 font-semibold">
                        · 🏆 {lines}
                      </span>
                    )}
                  </p>
                </div>
                <svg
                  className="w-5 h-5 text-slate-300 shrink-0"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    fillRule="evenodd"
                    d="M7.3 14.7a1 1 0 010-1.4L10.6 10 7.3 6.7a1 1 0 011.4-1.4l4 4a1 1 0 010 1.4l-4 4a1 1 0 01-1.4 0z"
                    clipRule="evenodd"
                  />
                </svg>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function RankingWidget({
  members,
  entriesByUser,
}: {
  members: Profile[];
  entriesByUser: Map<string, BingoEntry[]>;
}) {
  const ranked = members
    .map((m) => ({
      id: m.id,
      name: m.name,
      avatar_url: m.avatar_url,
      approved: (entriesByUser.get(m.id) ?? []).filter((e) => e.status === "approved").length,
    }))
    .sort((a, b) => b.approved - a.approved)
    .slice(0, 3);

  if (ranked.length === 0 || ranked.every((r) => r.approved === 0)) return null;

  const medals = ["🥇", "🥈", "🥉"];

  return (
    <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 shrink-0 w-full sm:w-56">
      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">
        Ranking
      </p>
      <ul className="space-y-1.5">
        {ranked.map((r, i) => (
          <li key={r.id} className="flex items-center gap-2 text-sm">
            <span className="w-4 text-center shrink-0">{medals[i]}</span>
            <Avatar url={r.avatar_url} name={r.name} size="xs" />
            <span className="text-club-950 font-medium truncate flex-1">{r.name}</span>
            <span className="text-club-700 font-semibold shrink-0">{r.approved}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
