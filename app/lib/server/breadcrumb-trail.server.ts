import { formatMemberName } from "~/lib/member-name";
import { isUuid } from "~/lib/route-params";
import { getMemberById } from "~/lib/server/queries/members.server";

type Step = { label: string; to: string };

const MEMBER_PAGE = /^\/members\/([^/?#]+)(?:[?#]|$)/;

/**
 * The breadcrumb steps before the current page. When the reader came from a member's
 * page (?from=/members/<id>...), the trail is "Members / <member>", and the member's
 * name links back to where they were, pop-up and all. Otherwise it's the usual
 * single step, such as "Topics".
 */
export async function breadcrumbTrail(from: string, fallback: Step): Promise<Step[]> {
  const match = from.match(MEMBER_PAGE);
  if (!match || !isUuid(match[1])) return [fallback];
  const member = await getMemberById(match[1]);
  if (!member) return [fallback];
  return [
    { label: "Members", to: "/members" },
    { label: formatMemberName(member.name), to: from },
  ];
}
