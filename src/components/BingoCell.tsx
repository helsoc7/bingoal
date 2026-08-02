import type { EntryStatus } from "../types";

const STATUS_STYLES: Record<EntryStatus, string> = {
  open: "bg-white border-club-100 text-club-950 hover:border-club-400 hover:shadow-lg hover:shadow-club-900/10 hover:-translate-y-0.5",
  pending:
    "bg-gradient-to-br from-club-50 to-club-100 border-club-300 text-club-800 hover:shadow-lg hover:shadow-club-900/10",
  approved:
    "bg-gradient-to-br from-club-600 to-club-900 border-club-900 text-white shadow-lg shadow-club-900/30 hover:-translate-y-0.5",
  rejected:
    "bg-white border-dashed border-club-200 text-club-300 hover:border-club-300 hover:text-club-400",
};

export default function BingoCell({
  title,
  status,
  isCustom,
  onClick,
}: {
  title: string;
  status: EntryStatus;
  isCustom?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative aspect-square rounded-2xl border p-2 sm:p-3 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${STATUS_STYLES[status]}`}
    >
      {isCustom && (
        <svg
          className={`absolute bottom-2 left-2 w-3 h-3 ${status === "approved" ? "text-white/70" : "text-club-400"}`}
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path d="M10 1.5l2.24 5.4 5.83.47-4.44 3.8 1.37 5.68L10 13.9l-5 2.95 1.37-5.68-4.44-3.8 5.83-.47L10 1.5z" />
        </svg>
      )}
      {status === "pending" && (
        <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-club-500 animate-pulse" />
      )}
      {status === "approved" && (
        <svg
          className="absolute top-2 right-2 w-4 h-4 text-white/90"
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path
            fillRule="evenodd"
            d="M16.7 5.3a1 1 0 010 1.4l-7.4 7.4a1 1 0 01-1.4 0L3.3 9.5a1 1 0 111.4-1.4l3.6 3.6 6.7-6.7a1 1 0 011.4 0z"
            clipRule="evenodd"
          />
        </svg>
      )}
      {status === "rejected" && (
        <svg
          className="absolute top-2 right-2 w-3.5 h-3.5 text-club-300"
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path
            fillRule="evenodd"
            d="M6.7 5.3a1 1 0 011.4 0L10 7.6l1.9-2.3a1 1 0 111.5 1.3L11.5 9l1.9 2.3a1 1 0 11-1.5 1.3L10 10.4l-1.9 2.3a1 1 0 11-1.5-1.3L8.5 9 6.7 6.7a1 1 0 010-1.4z"
            clipRule="evenodd"
          />
        </svg>
      )}
      <span className="text-xs sm:text-sm font-medium leading-tight line-clamp-4">
        {title}
      </span>
    </button>
  );
}
