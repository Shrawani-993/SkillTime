interface MemberAvatarProps {
  name: string;
  size?: "sm" | "md";
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function MemberAvatar({ name, size = "sm" }: MemberAvatarProps) {
  const dims = size === "md" ? "w-10 h-10 text-xs" : "w-8 h-8 text-[11px]";
  return (
    <span
      aria-hidden="true"
      className={`${dims} rounded-full bg-slate-100 border border-slate-200/90 text-slate-700 font-semibold inline-flex items-center justify-center shrink-0 tracking-wide`}
    >
      {getInitials(name)}
    </span>
  );
}
