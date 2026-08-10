import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";
import Avatar from "../components/Avatar";
import type { FootballPosition, PreferredFoot } from "../types";

const POSITIONS: FootballPosition[] = ["Torwart", "Abwehr", "Mittelfeld", "Sturm", "Flexibel"];
const FEET: { value: PreferredFoot; label: string }[] = [
  { value: "rechts", label: "Rechts" },
  { value: "links", label: "Links" },
  { value: "beidfuessig", label: "Beidfüßig" },
];

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

export default function Profile() {
  const { session, profile, refreshProfile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [position, setPosition] = useState<string>("");
  const [jerseyNumber, setJerseyNumber] = useState("");
  const [preferredFoot, setPreferredFoot] = useState<string>("");
  const [birthDate, setBirthDate] = useState("");
  const [bio, setBio] = useState("");

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setName(profile.name);
    setPosition(profile.position ?? "");
    setJerseyNumber(profile.jersey_number ? String(profile.jersey_number) : "");
    setPreferredFoot(profile.preferred_foot ?? "");
    setBirthDate(profile.birth_date ?? "");
    setBio(profile.bio ?? "");
  }, [profile]);

  async function handleAvatarChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !session?.user) return;

    if (!file.type.startsWith("image/")) {
      setError("Bitte eine Bilddatei auswählen.");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setError("Bild darf maximal 5 MB groß sein.");
      return;
    }

    setError(null);
    setUploading(true);

    const ext = file.name.split(".").pop() ?? "jpg";
    const path = `${session.user.id}/avatar.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: true, cacheControl: "3600" });

    if (uploadError) {
      setError(uploadError.message);
      setUploading(false);
      return;
    }

    const { data } = supabase.storage.from("avatars").getPublicUrl(path);
    const publicUrl = `${data.publicUrl}?t=${Date.now()}`;

    const { error: updateError } = await supabase
      .from("profiles")
      .update({ avatar_url: publicUrl })
      .eq("id", session.user.id);

    if (updateError) setError(updateError.message);
    await refreshProfile();
    setUploading(false);
  }

  async function save() {
    if (!session?.user) return;
    if (!name.trim()) {
      setError("Name darf nicht leer sein.");
      return;
    }
    setError(null);
    setSaved(false);
    setSaving(true);

    const { error: updateError } = await supabase
      .from("profiles")
      .update({
        name: name.trim(),
        position: position || null,
        jersey_number: jerseyNumber ? Number(jerseyNumber) : null,
        preferred_foot: preferredFoot || null,
        birth_date: birthDate || null,
        bio: bio.trim() || null,
      })
      .eq("id", session.user.id);

    if (updateError) {
      setError(updateError.message);
    } else {
      setSaved(true);
      await refreshProfile();
    }
    setSaving(false);
  }

  if (!profile) {
    return (
      <div className="flex-1 flex items-center justify-center text-slate-400">
        Lade Profil…
      </div>
    );
  }

  return (
    <div className="flex-1 max-w-lg w-full mx-auto px-4 py-6 sm:py-10">
      <h1 className="text-2xl font-bold text-club-950 mb-6">Mein Profil</h1>

      <div className="flex items-center gap-4 mb-8">
        <Avatar url={profile.avatar_url} name={profile.name} size="lg" />
        <div>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="rounded-lg bg-club-700 hover:bg-club-800 text-white text-sm font-semibold px-4 py-2 transition-colors disabled:opacity-60 cursor-pointer"
          >
            {uploading ? "Lädt hoch…" : "Bild ändern"}
          </button>
          <p className="text-xs text-slate-400 mt-1.5">JPG/PNG, max. 5 MB</p>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleAvatarChange}
          className="hidden"
        />
      </div>

      <div className="bg-white rounded-2xl border border-club-100 shadow-xl shadow-club-900/5 p-5 space-y-4">
        <Field label="Name">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="input"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Position">
            <select
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              className="input"
            >
              <option value="">—</option>
              {POSITIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Rückennummer">
            <input
              type="number"
              min={1}
              max={99}
              value={jerseyNumber}
              onChange={(e) => setJerseyNumber(e.target.value)}
              placeholder="z.B. 10"
              className="input"
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Starker Fuß">
            <select
              value={preferredFoot}
              onChange={(e) => setPreferredFoot(e.target.value)}
              className="input"
            >
              <option value="">—</option>
              {FEET.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Geburtsdatum">
            <input
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="input"
            />
          </Field>
        </div>

        <Field label="Kurzbeschreibung / Motto">
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={3}
            placeholder="z.B. Lieber Vorlage als Tor."
            className="input resize-none"
          />
        </Field>

        {error && (
          <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
            {error}
          </p>
        )}
        {saved && (
          <p className="text-sm text-club-800 bg-club-50 border border-club-100 rounded-lg px-3 py-2">
            Gespeichert!
          </p>
        )}

        <button
          onClick={save}
          disabled={saving}
          className="w-full rounded-lg bg-club-700 hover:bg-club-800 text-white font-semibold py-2.5 transition-colors disabled:opacity-60 cursor-pointer"
        >
          {saving ? "Speichert…" : "Speichern"}
        </button>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-slate-700 mb-1">{label}</span>
      {children}
    </label>
  );
}
