import { GraduationCap } from "lucide-react";

export function BrandMark({
  name,
  logoUrl,
  primaryColor,
  className = "",
  size = "md",
}: {
  name: string;
  logoUrl?: string | null;
  primaryColor?: string | null;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const sizes = {
    sm: "h-8 w-8 text-[13px]",
    md: "h-10 w-10 text-sm",
    lg: "h-14 w-14 text-lg",
  }[size];

  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      {logoUrl ? (
        <img
          src={logoUrl}
          alt=""
          className={`${sizes} shrink-0 rounded-xl object-cover ring-1 ring-slate-200`}
        />
      ) : (
        <span
          className={`${sizes} flex shrink-0 items-center justify-center rounded-xl font-semibold text-white`}
          style={{ backgroundColor: primaryColor ?? "#0f766e" }}
          aria-hidden="true"
        >
          <GraduationCap className="h-1/2 w-1/2" />
        </span>
      )}
      <span className="min-w-0 truncate font-semibold tracking-tight text-slate-900">{name}</span>
    </span>
  );
}
