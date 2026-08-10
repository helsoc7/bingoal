const SIZE_CLASSES = {
  xs: "w-6 h-6 text-[10px]",
  sm: "w-8 h-8 text-xs",
  md: "w-10 h-10 text-sm",
  lg: "w-24 h-24 text-2xl",
} as const;

export default function Avatar({
  url,
  name,
  size = "md",
}: {
  url: string | null | undefined;
  name: string;
  size?: keyof typeof SIZE_CLASSES;
}) {
  const sizeCls = SIZE_CLASSES[size];
  const initials =
    name
      .trim()
      .split(/\s+/)
      .map((part) => part[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?";

  if (url) {
    return (
      <img
        src={url}
        alt={name}
        className={`${sizeCls} rounded-full object-cover shrink-0 ring-2 ring-white shadow-sm`}
      />
    );
  }

  return (
    <div
      className={`${sizeCls} rounded-full bg-gradient-to-br from-club-500 to-club-800 text-white font-semibold flex items-center justify-center shrink-0 ring-2 ring-white shadow-sm`}
    >
      {initials}
    </div>
  );
}
