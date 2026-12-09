/** The dot that marks a sitting's House: red for the National Assembly, gold
 *  for the Senate, green for a joint sitting of both. */
export function houseDotClass(house: string): string {
  if (house === "Senate") return "bg-secondary";
  if (house === "Joint Sitting") return "bg-green";
  return "bg-accent";
}

/** The Houses that bills and topics come from (joint sittings have neither). */
export const HOUSES = ["National Assembly", "Senate"] as const;
export type House = (typeof HOUSES)[number];

/** A `?house=` value as a House, or undefined (All) for a missing or unknown
 *  value, so a stray value can't add cache keys or show an empty page. */
export function parseHouse(value: string | null): House | undefined {
  return HOUSES.find((h) => h === value);
}
