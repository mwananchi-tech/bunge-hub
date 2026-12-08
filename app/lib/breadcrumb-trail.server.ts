import { formatMemberName } from "~/lib/member-name";
import { getMemberById } from "~/lib/queries/members.server";

type Step = { label: string; to: string };

const MEMBER_PAGE = /^\/members\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:[?#]|$)/i;

/**
 * The breadcrumb steps before the current page. When the reader came from a member's
 * page (?from=/members/<id>...), the trail is "Members / <member>", and the member's
 * name links back to where they were, pop-up and all. Otherwise it's the usual
 * single step, such as "Topics".
 */
export async function breadcrumbTrail(from: string, fallback: Step): Promise<Step[]> {
  const match = from.match(MEMBER_PAGE);
  if (!match) return [fallback];
  const member = await getMemberById(match[1]);
  if (!member) return [fallback];
  return [
    { label: "Members", to: "/members" },
    { label: formatMemberName(member.name), to: from },
  ];
}
