/** The dot that marks a sitting's House: red for the National Assembly, gold
 *  for the Senate, green for a joint sitting of both. */
export function houseDotClass(house: string): string {
  if (house === "Senate") return "bg-secondary";
  if (house === "Joint Sitting") return "bg-green";
  return "bg-accent";
}
