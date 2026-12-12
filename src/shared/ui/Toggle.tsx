/** An on/off switch with its label and an optional explanation. */
export default function Toggle({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className={disabled ? "opacity-50" : ""}>
      <label className="flex cursor-pointer items-center justify-between gap-4">
        <span className="text-[15px] font-semibold">{label}</span>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          disabled={disabled}
          onClick={() => onChange(!checked)}
          className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors disabled:cursor-default ${
            checked ? "border-tape bg-tape" : "border-ink-700 bg-ink-800"
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 h-[18px] w-[18px] rounded-full transition-transform motion-reduce:transition-none ${
              checked ? "translate-x-5 bg-tape-ink" : "bg-muted"
            }`}
          />
        </button>
      </label>
      {hint && <p className="mt-1 pr-14 text-[13px] leading-snug text-muted">{hint}</p>}
    </div>
  );
}
