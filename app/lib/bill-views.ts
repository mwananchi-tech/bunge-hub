import type { Bill } from "~/lib/server/queries/bills.server";

/* Where each House's Clerk takes written views (memoranda) on bills, as given in
 * Parliament's own calls for public participation. Committees sometimes add their
 * own address to a call; the Clerk's address is on every one. */
const CLERKS = {
  "National Assembly": {
    title: "the Clerk of the National Assembly",
    email: "cna@parliament.go.ke",
  },
  Senate: { title: "the Clerk of the Senate", email: "clerk.senate@parliament.go.ke" },
} as const;

type House = keyof typeof CLERKS;

/** A House takes views at committee stage, after the First Reading and before
 *  the Second Reading's vote, so only a bill still at one of these stages in the
 *  House it started in gets the email. Past them, the views window there is
 *  closed and the bill may be in the other House, so we don't guess. */
const OPEN_STAGES = /^(First|Second) Reading$/i;

/** CivicAI, the National Assembly's own public participation platform: read a
 *  bill, then comment clause by clause. Its bill pages use its own ids, which we
 *  can't match to ours, so this is its list of bills. The Senate has no such
 *  platform yet. */
export const CIVICAI_BILLS_URL = "https://civicai.parliament.go.ke/bills";

export type ViewsEmail = {
  href: string;
  email: string;
  clerk: string;
  /** Set for National Assembly bills: where to comment online instead. */
  civicAiUrl: string | null;
};

/**
 * A prefilled email of views on a bill to the Clerk of its House, or null when
 * the bill can't take views from us: it has passed, lapsed or moved on, its
 * House is unknown, or we have no copy of its text to point readers to.
 */
export function billViewsEmail(
  bill: Pick<
    Bill,
    "name" | "billNumber" | "house" | "stage" | "stageKind" | "documentUrl" | "documentKind"
  >
): ViewsEmail | null {
  const house = bill.house as House | null;
  if (
    bill.stageKind !== "in_progress" ||
    !bill.stage ||
    !OPEN_STAGES.test(bill.stage.trim()) ||
    bill.documentKind !== "bill" ||
    !bill.documentUrl ||
    !house ||
    !(house in CLERKS)
  )
    return null;

  const clerk = CLERKS[house];
  const name = bill.name.replace(/^the\s+/i, "");
  const subject = `Memorandum on the ${name}${bill.billNumber ? ` (${bill.billNumber})` : ""}`;
  const body = [
    `To ${clerk.title},`,
    "",
    `RE: ${subject.toUpperCase()}`,
    "",
    "Name:",
    "County:",
    "Phone or email:",
    "",
    "My views on the Bill:",
    "1. ",
    "",
    `The Bill: ${bill.documentUrl}`,
  ].join("\r\n");

  return {
    href: `mailto:${clerk.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    email: clerk.email,
    clerk: clerk.title,
    civicAiUrl: house === "National Assembly" ? CIVICAI_BILLS_URL : null,
  };
}
