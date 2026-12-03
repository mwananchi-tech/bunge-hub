import type { SeatKind } from "~/lib/member-seat";

/** Seat colours: MP red, Woman Rep green, Senator gold, nominated grey.
 *  The word is always on the chip, so colour is never the only cue. */
const SEAT_CHIP: Record<SeatKind, string> = {
  mp: "border-accent/30 bg-accent-subtle text-accent",
  "woman-rep": "border-green/30 bg-green-subtle text-green",
  senator: "border-gold/50 bg-secondary-subtle text-secondary",
  "nominated-mp": "border-border bg-surface text-muted",
  "nominated-senator": "border-border bg-surface text-muted",
};

export function SeatChip({ kind, label }: { kind: SeatKind; label: string }) {
  return (
    <span
      className={`inline-flex h-5 shrink-0 items-center rounded-full border px-2 text-[11px] font-medium ${SEAT_CHIP[kind]}`}
    >
      {label}
    </span>
  );
}
