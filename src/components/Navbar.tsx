import { NavLink } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import Avatar from "./Avatar";

export default function Navbar() {
  const { profile, signOut } = useAuth();

  return (
    <header className="sticky top-0 z-40 bg-white/80 backdrop-blur border-b border-slate-200">
      <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <span className="font-extrabold text-club-900 tracking-tight text-lg">
            BINGOAL
          </span>
          <nav className="flex items-center gap-1 text-sm font-medium">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-lg transition-colors ${
                  isActive
                    ? "bg-club-50 text-club-800"
                    : "text-slate-500 hover:text-club-700"
                }`
              }
            >
              Mein Board
            </NavLink>
            <NavLink
              to="/team"
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-lg transition-colors ${
                  isActive
                    ? "bg-club-50 text-club-800"
                    : "text-slate-500 hover:text-club-700"
                }`
              }
            >
              Team
            </NavLink>
            {profile?.is_admin && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `px-3 py-1.5 rounded-lg transition-colors ${
                    isActive
                      ? "bg-club-50 text-club-800"
                      : "text-slate-500 hover:text-club-700"
                  }`
                }
              >
                Admin
              </NavLink>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <NavLink
            to="/profile"
            className="flex items-center gap-2 group"
          >
            <span className="hidden sm:inline text-sm text-slate-500 group-hover:text-club-700 transition-colors">
              {profile?.name}
            </span>
            <Avatar url={profile?.avatar_url} name={profile?.name ?? "?"} size="sm" />
          </NavLink>
          <button
            onClick={() => void signOut()}
            className="text-sm font-medium text-slate-500 hover:text-red-600 transition-colors cursor-pointer"
          >
            Abmelden
          </button>
        </div>
      </div>
    </header>
  );
}
