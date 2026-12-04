/**
 * Works out what kind of seat a member holds, and where, from the fields the
 * database already has: `house`, the `constituency` text and `county`.
 *
 * The seat is only written inside the `constituency` text, for example
 * "MP for Ndia constituency", "MNA for Saku constituency *",
 * "Woman Representative for Siaya", "Senator for Wajir county",
 * "Deputy Speaker · Meru county", "Nominated Senator".
 */

export type SeatKind = "mp" | "woman-rep" | "senator" | "nominated-mp" | "nominated-senator";

export interface Seat {
  kind: SeatKind;
  label: string;
  /** "Westlands · Nairobi County" for an MP, "Nairobi County" for a Woman Rep
   *  or Senator, null for nominated members. */
  place: string | null;
}

interface SeatInput {
  house: string | null;
  constituency: string | null;
  county: string | null;
}

const LABELS: Record<SeatKind, string> = {
  mp: "MP",
  "woman-rep": "Woman Rep",
  senator: "Senator",
  "nominated-mp": "Nominated MP",
  "nominated-senator": "Nominated Senator",
};

/** "Nairobi" → "Nairobi County". "Diaspora" is in the data but isn't a county. */
function countyName(county: string | null): string | null {
  if (!county) return null;
  return /^diaspora$/i.test(county) ? county : `${county} County`;
}

/** "Majority Leader · MP for Westlands constituency *" → "Westlands" */
function constituencyName(raw: string): string | null {
  const name = raw
    .replace(/^.*·\s*/, "")
    .replace(/^M(?:P|NA) for /i, "")
    .replace(/\s*\*$/, "")
    .replace(/ constituency$/i, "")
    .trim();
  return name || null;
}

/** Returns null for the Speakers, who hold no seat of their own. */
export function memberSeat({ house, constituency, county }: SeatInput): Seat | null {
  const raw = constituency ?? "";
  const senate = house === "Senate";

  if (/^speaker$/i.test(raw.trim())) return null;

  let kind: SeatKind;
  if (/^nominated/i.test(raw)) kind = senate ? "nominated-senator" : "nominated-mp";
  else if (/woman rep/i.test(raw)) kind = "woman-rep";
  else if (senate) kind = "senator";
  else kind = "mp";

  let place: string | null = null;
  if (kind === "mp") {
    const name = /^M(?:P|NA) for /i.test(raw.replace(/^.*·\s*/, "")) ? constituencyName(raw) : null;
    place = [name, countyName(county)].filter(Boolean).join(" · ") || null;
  } else if (kind === "woman-rep" || kind === "senator") {
    place = countyName(county);
  }

  return { kind, label: LABELS[kind], place };
}
