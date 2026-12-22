import { Link } from "react-router";

import { InfoTooltip } from "~/components/ui/InfoTooltip";

/** "Moved by" and the member's name, with what moving a bill means. */
export function MovedBy({ name, memberId }: { name: string; memberId?: string | null }) {
  return (
    <span>
      Moved by{" "}
      {memberId ? (
        <Link to={`/members/${memberId}`} className="hover:underline text-accent">
          {name}
        </Link>
      ) : (
        <span className="text-text">{name}</span>
      )}{" "}
      {/* Above a list row's stretched link, and above later rows while open */}
      <span className="relative z-10 align-middle hover:z-20">
        <InfoTooltip
          width="w-64"
          text="The member who moved the bill in the House: stood up to introduce it for debate. Government bills are usually moved by the Leader of the Majority, so this is not always who wrote or proposed the bill."
        />
      </span>
    </span>
  );
}
