import { useState, type FormEvent } from "react";
import { useAuth } from "../contexts/AuthContext";

export default function Login() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);

    if (mode === "signin") {
      const { error } = await signIn(email, password);
      if (error) setError(translateError(error));
    } else {
      if (name.trim().length < 2) {
        setError("Bitte gib deinen Namen ein.");
        setBusy(false);
        return;
      }
      const { error } = await signUp(email, password, name.trim());
      if (error) {
        setError(translateError(error));
      } else {
        setInfo(
          "Account erstellt! Falls Bestätigungs-E-Mails aktiviert sind, prüfe dein Postfach — sonst kannst du dich direkt anmelden.",
        );
        setMode("signin");
      }
    }
    setBusy(false);
  }

  return (
    <div className="min-h-dvh flex items-center justify-center bg-gradient-to-br from-club-900 via-club-800 to-club-600 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-white/10 backdrop-blur flex items-center justify-center mb-4 ring-1 ring-white/20">
            <BingoalMark />
          </div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">
            BINGOAL
          </h1>
          <p className="text-club-100/80 text-sm mt-1">Saison-Bingo unserer Mannschaft</p>
        </div>

        <div className="bg-white rounded-2xl shadow-xl shadow-club-950/30 p-6 sm:p-8">
          <div className="flex mb-6 rounded-lg bg-slate-100 p-1 text-sm font-medium">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError(null);
                setInfo(null);
              }}
              className={`flex-1 rounded-md py-2 transition-colors cursor-pointer ${
                mode === "signin"
                  ? "bg-white text-club-800 shadow"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              Anmelden
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError(null);
                setInfo(null);
              }}
              className={`flex-1 rounded-md py-2 transition-colors cursor-pointer ${
                mode === "signup"
                  ? "bg-white text-club-800 shadow"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              Registrieren
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
              <Field label="Name">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Max Mustermann"
                  className="input"
                  required
                />
              </Field>
            )}
            <Field label="E-Mail">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="du@verein.de"
                className="input"
                required
                autoComplete="email"
              />
            </Field>
            <Field label="Passwort">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="input"
                required
                minLength={6}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
              />
            </Field>

            {error && (
              <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                {error}
              </p>
            )}
            {info && (
              <p className="text-sm text-club-800 bg-club-50 border border-club-100 rounded-lg px-3 py-2">
                {info}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-club-700 hover:bg-club-800 active:bg-club-900 text-white font-semibold py-2.5 transition-colors disabled:opacity-60 cursor-pointer shadow-sm shadow-club-900/20"
            >
              {busy
                ? "Einen Moment…"
                : mode === "signin"
                  ? "Anmelden"
                  : "Account erstellen"}
            </button>
          </form>
        </div>

        <p className="text-center text-club-100/60 text-xs mt-6">
          Nur für Mitglieder unserer Mannschaft.
        </p>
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

function BingoalMark() {
  return (
    <svg width="32" height="32" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
      <rect x="86" y="86" width="100" height="100" rx="18" fill="#ffffff" />
      <rect x="206" y="86" width="100" height="100" rx="18" fill="#ffffff" fillOpacity="0.85" />
      <rect x="326" y="86" width="100" height="100" rx="18" fill="#ffffff" fillOpacity="0.85" />
      <rect x="86" y="206" width="100" height="100" rx="18" fill="#ffffff" fillOpacity="0.85" />
      <rect x="206" y="206" width="100" height="100" rx="18" fill="#60a5fa" />
      <rect x="326" y="206" width="100" height="100" rx="18" fill="#ffffff" fillOpacity="0.85" />
      <rect x="86" y="326" width="100" height="100" rx="18" fill="#ffffff" fillOpacity="0.85" />
      <rect x="206" y="326" width="100" height="100" rx="18" fill="#ffffff" fillOpacity="0.85" />
      <rect x="326" y="326" width="100" height="100" rx="18" fill="#ffffff" fillOpacity="0.85" />
      <path
        d="M110 138 L132 160 L172 112"
        fill="none"
        stroke="#1e3a8a"
        strokeWidth="16"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function translateError(message: string): string {
  if (message.includes("Invalid login credentials")) {
    return "E-Mail oder Passwort ist falsch.";
  }
  if (message.includes("User already registered")) {
    return "Für diese E-Mail existiert bereits ein Account.";
  }
  if (message.includes("Password should be at least")) {
    return "Das Passwort muss mindestens 6 Zeichen lang sein.";
  }
  return message;
}
