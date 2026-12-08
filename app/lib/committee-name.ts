/** "Committee On Appointments" → "Committee on Appointments" */
export function committeeTitle(name: string) {
  return name.replace(/^Committee On /, "Committee on ");
}

/** The short name used on member chips: "Committee on Selection" → "Selection",
 *  "Budget and Appropriations Committee" → "Budget and Appropriations". */
export function committeeShortName(name: string) {
  return name
    .replace(/^The /i, "")
    .replace(/^Committee (on|of) /i, "")
    .replace(/ Committee$/i, "")
    .trim();
}
