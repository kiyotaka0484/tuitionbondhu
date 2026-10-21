import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./Button";

export function Pagination({
  page,
  totalPages,
  total,
  onChange,
  label,
}: {
  page: number;
  totalPages: number;
  total: number;
  onChange: (page: number) => void;
  label: string;
}) {
  if (total === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-[13px] text-slate-500 sm:px-5">
      <span>
        {total} {label}
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          icon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
        >
          <span className="sr-only sm:not-sr-only">Previous</span>
        </Button>
        <span className="tabular-nums">
          {page} / {totalPages}
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
          icon={<ChevronRight className="h-4 w-4" aria-hidden="true" />}
        >
          <span className="sr-only sm:not-sr-only">Next</span>
        </Button>
      </div>
    </div>
  );
}
