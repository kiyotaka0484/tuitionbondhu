import type { ReactNode } from "react";

export function Table({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`overflow-x-auto scrollbar-thin ${className}`}>
      <table className="w-full min-w-full border-collapse text-sm">{children}</table>
    </div>
  );
}

export function Th({
  children,
  className = "",
  ...rest
}: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      {...rest}
      scope="col"
      className={`whitespace-nowrap border-b border-slate-200 bg-slate-50 px-3 py-2.5 text-left text-[12px] font-semibold uppercase tracking-wide text-slate-500 ${className}`}
    >
      {children}
    </th>
  );
}

export function Td({ children, className = "", ...rest }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td {...rest} className={`border-b border-slate-100 px-3 py-3 align-middle text-slate-700 ${className}`}>
      {children}
    </td>
  );
}

export function Tr({ children, className = "", ...rest }: React.HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr {...rest} className={`transition-colors hover:bg-slate-50/70 ${className}`}>
      {children}
    </tr>
  );
}
