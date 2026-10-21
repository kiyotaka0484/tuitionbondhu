import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes, ReactNode } from "react";
import { useId } from "react";

const baseField =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-xs transition placeholder:text-slate-400 focus:border-brand-500 focus:outline-2 focus:outline-offset-0 focus:outline-brand-500/40 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500";

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
  className = "",
}: {
  label?: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label ? (
        <span className="flex items-center gap-0.5">
          <label htmlFor={htmlFor} className="text-[13px] font-medium text-slate-700">
            {label}
          </label>
          {required ? (
            <span className="text-rose-500" aria-hidden="true">
              *
            </span>
          ) : null}
        </span>
      ) : null}
      {children}
      {error ? (
        <p className="text-[12px] font-medium text-rose-600" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[12px] leading-relaxed text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({
  label,
  hint,
  error,
  id,
  className = "",
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label?: ReactNode; hint?: ReactNode; error?: string }) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <Field label={label} htmlFor={inputId} hint={hint} error={error} required={rest.required}>
      <input
        {...rest}
        id={inputId}
        aria-invalid={error ? true : undefined}
        className={`${baseField} ${error ? "border-rose-400" : ""} ${className}`}
      />
    </Field>
  );
}

export function Textarea({
  label,
  hint,
  error,
  id,
  className = "",
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
}) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <Field label={label} htmlFor={inputId} hint={hint} error={error} required={rest.required}>
      <textarea
        {...rest}
        id={inputId}
        aria-invalid={error ? true : undefined}
        className={`${baseField} min-h-24 resize-y leading-relaxed ${error ? "border-rose-400" : ""} ${className}`}
      />
    </Field>
  );
}

export function Select({
  label,
  hint,
  error,
  id,
  options,
  placeholder,
  className = "",
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  options?: Array<{ value: string; label: string }>;
  placeholder?: string;
}) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <Field label={label} htmlFor={inputId} hint={hint} error={error} required={rest.required}>
      <select
        {...rest}
        id={inputId}
        aria-invalid={error ? true : undefined}
        className={`${baseField} appearance-none bg-[length:1rem] bg-[right_0.75rem_center] bg-no-repeat pr-9 ${error ? "border-rose-400" : ""} ${className}`}
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='%2364748b'%3E%3Cpath fill-rule='evenodd' d='M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z' clip-rule='evenodd'/%3E%3C/svg%3E\")",
        }}
      >
        {placeholder ? <option value="">{placeholder}</option> : null}
        {options?.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
        {children}
      </select>
    </Field>
  );
}

export function Checkbox({
  label,
  id,
  className = "",
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <label htmlFor={inputId} className={`flex cursor-pointer items-start gap-2.5 text-sm text-slate-700 ${className}`}>
      <input
        {...rest}
        id={inputId}
        type="checkbox"
        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
      />
      <span>{label}</span>
    </label>
  );
}
