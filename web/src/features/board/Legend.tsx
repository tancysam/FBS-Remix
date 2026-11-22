/** What the colours on the board and the week view mean. */
export function Legend() {
  const item = (swatch: string, label: string) => (
    <span className="flex shrink-0 items-center gap-1.5">
      <span className={`size-3.5 rounded-[4px] ${swatch}`} aria-hidden />
      {label}
    </span>
  );
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2" aria-label="Legend">
      {item("border border-free-line bg-free", "Free")}
      {item("bg-busy", "Booked")}
      {item("cell-pending bg-pending", "Pending approval")}
      {item("cell-unavailable border border-line bg-unavailable", "Unavailable")}
      {item("bg-brand", "Yours")}
      <span className="flex shrink-0 items-center gap-1.5">
        <span className="h-3.5 w-0.5 bg-danger" aria-hidden />
        Now
      </span>
    </div>
  );
}
