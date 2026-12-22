import { type MouseEvent, type ReactNode, useCallback, useState } from "react";
import { Link, data } from "react-router";

import {
  Background,
  Controls,
  type Edge,
  Handle,
  type Node,
  type NodeProps,
  Position,
  ReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { BillReports } from "~/components/BillReports";
import { BillStepper } from "~/components/BillStepper";
import { EmailViewsLink } from "~/components/EmailViewsLink";
import { MemberAvatar } from "~/components/MemberAvatar";
import { ModelBadge } from "~/components/ModelBadge";
import { MovedBy } from "~/components/MovedBy";
import { NewsCoverage } from "~/components/NewsCoverage";
import { Breadcrumb } from "~/components/ui/Breadcrumb";
import { Button, ButtonLink, buttonClasses } from "~/components/ui/Button";
import { MarkdownContent } from "~/components/ui/MarkdownContent";
import { Section } from "~/components/ui/Section";
import { BILL_STAGE_LABELS } from "~/lib/bill-stage";
import { billViewsEmail } from "~/lib/bill-views";
import { formatCount, formatDate, plural } from "~/lib/format";
import { useResolvedTheme } from "~/lib/hooks/use-resolved-theme";
import { getFromParam } from "~/lib/navigation";
import { isUuid } from "~/lib/route-params";
import { breadcrumbTrail } from "~/lib/server/breadcrumb-trail.server";
import {
  type BillJourneyItem,
  type BillJourneySpeaker,
  getBill,
  getBillJourney,
  getBillReports,
} from "~/lib/server/queries/bills.server";
import { getBillNews } from "~/lib/server/queries/news.server";

import type { Route } from "./+types/bills.$id";

export async function loader({ params, request }: Route.LoaderArgs) {
  const id = params.id;
  if (!isUuid(id)) throw data("Bill not found", { status: 404 });
  const bill = await getBill(id);
  if (!bill) throw data("Bill not found", { status: 404 });
  const [journey, news, reports] = await Promise.all([
    getBillJourney(id),
    getBillNews(id),
    getBillReports(id),
  ]);
  const from = getFromParam(new URL(request.url), "/bills");
  const trail = await breadcrumbTrail(from, { label: "Bills", to: from });
  return { bill, journey, news, reports, trail };
}

export function meta({ data }: Route.MetaArgs) {
  const name = data?.bill?.name ?? "Bill";
  const sponsor = data?.bill?.sponsor ? ` Moved by ${data.bill.sponsor}.` : "";
  const description = `Track ${name} through Kenya's Parliament.${sponsor} Read debate summaries, speaker contributions, and follow its full legislative journey.`;
  return [
    { title: `${name} | Bunge Hub` },
    { name: "description", content: description },
    { property: "og:title", content: `${name} | Bunge Hub` },
    { property: "og:description", content: description },
    { property: "og:type", content: "article" },
  ];
}

function SparkleIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="size-3 shrink-0 text-gold">
      <path d="M12 2l2.09 7.91L22 12l-7.91 2.09L12 22l-2.09-7.91L2 12l7.91-2.09z" />
    </svg>
  );
}

type BillNodeData = BillJourneyItem & { isSelected?: boolean };
type BillNode = Node<BillNodeData, "billNode">;

function BillStageNode({ data: d }: NodeProps<BillNode>) {
  return (
    <div
      className={`relative w-48 cursor-pointer rounded-control border p-3 transition-colors hover:border-accent ${
        d.isSelected ? "border-accent bg-accent-subtle" : "border-border bg-bg"
      }`}
    >
      <Handle type="target" position={Position.Left} className="opacity-0!" />
      {d.nodeSummary && (
        <span className="absolute top-2 right-2">
          <SparkleIcon />
        </span>
      )}
      <div className="mb-1 text-xs font-medium text-secondary">{d.stage ?? "Debate"}</div>
      <div className="text-xs font-medium text-text">{formatDate(d.date)}</div>
      <div className="mt-1 text-xs text-muted">{d.house}</div>
      <div className="text-xs tabular-nums text-muted">
        {plural(d.speechCount, "speech", "speeches")}
      </div>
      <Handle type="source" position={Position.Right} className="opacity-0!" />
    </div>
  );
}

const NODE_TYPES = { billNode: BillStageNode };

function buildFlow(journey: BillJourneyItem[]): { nodes: BillNode[]; edges: Edge[] } {
  const nodes: BillNode[] = journey.map((j, i) => ({
    id: j.id,
    type: "billNode",
    position: { x: i * 240, y: 0 },
    data: j,
  }));
  const edges: Edge[] = journey.slice(0, -1).map((j, i) => ({
    id: `e-${i}`,
    source: j.id,
    target: journey[i + 1].id,
    type: "smoothstep",
    style: { stroke: "var(--color-border)", strokeWidth: 2 },
    animated: false,
  }));
  return { nodes, edges };
}

export default function BillDetail({ loaderData }: Route.ComponentProps) {
  const { bill, journey, news, reports, trail } = loaderData;
  const resolvedTheme = useResolvedTheme();
  const [selected, setSelected] = useState<BillJourneyItem | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [shownCount, setShownCount] = useState(8);
  const [expandedSpeaker, setExpandedSpeaker] = useState<number | null>(null);
  const { nodes: baseNodes, edges } = buildFlow(journey);
  const nodes = baseNodes.map((n) => ({
    ...n,
    data: { ...n.data, isSelected: n.id === selectedId },
  }));

  const BATCH = 8;

  const close = () => {
    setSelected(null);
    setSelectedId(null);
  };

  const onNodeClick = useCallback((_: MouseEvent, node: BillNode) => {
    setSelected((s) => {
      const next = s?.id === node.id ? null : node.data;
      setSelectedId(next ? node.id : null);
      setShownCount(BATCH);
      setExpandedSpeaker(null);
      return next;
    });
  }, []);

  const transcriptAnchor = selected?.sectionTitle
    ? selected.sectionTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
    : "";
  const transcriptUrl =
    selected?.sittingId && transcriptAnchor
      ? `/sittings/${selected.sittingId}#${transcriptAnchor}`
      : selected?.sittingId
        ? `/sittings/${selected.sittingId}`
        : null;

  const viewsEmail = billViewsEmail(bill);

  return (
    <div className="page-frame py-12">
      {/* Bill header */}
      <div>
        <Breadcrumb className="mb-1" trail={trail} current="Bill overview" />
        <h1 className="font-serif text-3xl mb-2">{bill.name}</h1>
        <div className="flex flex-wrap gap-4 text-sm text-muted">
          {bill.billNumber && <span>{bill.billNumber}</span>}
          {bill.year && !bill.billNumber?.includes(String(bill.year)) && <span>{bill.year}</span>}
          {bill.sponsor && <MovedBy name={bill.sponsor} memberId={bill.sponsorId} />}
        </div>
      </div>

      {/* Where the bill stands, from mzalendo's tracker. Hansard stops at the
          last debate, so a bill that passed or lapsed simply stops appearing. */}
      {bill.stageKind && (
        <Section title="Where the bill stands">
          {bill.stage ? (
            <BillStepper bill={bill} variant="page" />
          ) : (
            <p className="text-sm text-muted">{BILL_STAGE_LABELS[bill.stageKind]}</p>
          )}
          {/* Have your say: only while the bill is still before a committee in
              the House it started in (see billViewsEmail). */}
          {viewsEmail && (
            <div className="mt-6 rounded-control bg-surface p-4">
              <p className="mb-4 text-sm">
                <span className="font-medium">Have your say on this bill.</span> Committees take
                written views after a bill&apos;s First Reading.
              </p>
              <div className="flex flex-wrap gap-2">
                <EmailViewsLink views={viewsEmail} size="md" />
                {viewsEmail.civicAiUrl && (
                  <a
                    href={viewsEmail.civicAiUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonClasses({ variant: "outlined", size: "md" })}
                  >
                    Comment on CivicAI ↗
                  </a>
                )}
              </div>
              <p className="mt-4 text-xs leading-relaxed text-muted">
                The email opens your email app with a letter to {viewsEmail.clerk}. Check the
                deadline in Parliament&apos;s call for views before you send.
              </p>
            </div>
          )}
        </Section>
      )}

      {/* Bill journey AI summary, written by the enrichment pipeline */}
      <Section title="Summary">
        {bill.summary ? (
          <>
            <MarkdownContent content={bill.summary} className="max-w-4xl" />
            <ModelBadge model={bill.summaryModel} />
          </>
        ) : (
          <p className="text-sm text-muted">
            No summary yet. It will cover the stages reached, the main debates and the outcome.
          </p>
        )}
      </Section>

      <NewsCoverage stories={news} />

      <BillReports reports={reports} />

      <Section
        title="Debates"
        intro={
          journey.length > 0
            ? "Pick a debate to see who spoke and what was said."
            : "No debates recorded yet."
        }
      >
        {journey.length > 0 && (
          <>
            <div className="h-56 overflow-hidden rounded-control bg-surface">
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={NODE_TYPES}
                onNodeClick={onNodeClick}
                colorMode={resolvedTheme}
                fitView
                fitViewOptions={{ padding: 0.3 }}
                nodesDraggable={false}
                nodesConnectable={false}
                elementsSelectable={true}
                panOnDrag={true}
                zoomOnScroll={false}
                preventScrolling={false}
              >
                <Background color="var(--color-border)" gap={24} size={1} />
                <Controls showInteractive={false} />
              </ReactFlow>
            </div>

            {selected && (
              <div className="mt-6 rounded-control bg-surface p-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="mb-1 text-xs font-medium text-secondary">
                      {selected.stage ?? "Debate"}
                    </div>
                    <h3 className="font-serif text-xl">{formatDate(selected.date, "full")}</h3>
                    <p className="mt-1 text-sm text-muted">
                      {selected.house} · {selected.sessionType} ·{" "}
                      <span className="tabular-nums">
                        {plural(selected.speechCount, "speech", "speeches")}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {transcriptUrl && (
                      <ButtonLink to={transcriptUrl} variant="filled" size="sm">
                        Jump to debate
                      </ButtonLink>
                    )}
                    <Button size="sm" onClick={close}>
                      Close
                    </Button>
                  </div>
                </div>

                <div className="mt-6">
                  <Eyebrow>Debate summary</Eyebrow>
                  {selected.nodeSummary ? (
                    <>
                      <MarkdownContent
                        content={selected.nodeSummary}
                        className="max-w-4xl text-sm"
                      />
                      <ModelBadge model={selected.nodeSummaryModel} />
                    </>
                  ) : (
                    <p className="text-sm text-muted">No summary yet for this debate.</p>
                  )}
                </div>

                <div className="mt-6">
                  <Eyebrow>Who spoke</Eyebrow>
                  <ul className="flex flex-col gap-2">
                    {selected.speakers.slice(0, shownCount).map((s: BillJourneySpeaker, i) => (
                      <Contributor
                        key={i}
                        speaker={s}
                        open={expandedSpeaker === i}
                        onToggle={() => setExpandedSpeaker(expandedSpeaker === i ? null : i)}
                      />
                    ))}
                  </ul>
                  {shownCount < selected.speakers.length && (
                    <Button
                      size="sm"
                      fullWidth
                      className="mt-4"
                      onClick={() => setShownCount((c) => c + BATCH)}
                    >
                      Show {Math.min(BATCH, selected.speakers.length - shownCount)} more
                    </Button>
                  )}
                </div>
              </div>
            )}

            <div className="mt-6">
              <Eyebrow>Every sitting that debated it: {formatCount(journey.length)}</Eyebrow>
              <ul className="divide-y divide-border">
                {journey.map((j) => (
                  <li key={j.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                    <span className="w-32 shrink-0 text-xs font-medium text-secondary">
                      {j.stage ?? "Debate"}
                    </span>
                    <span className="text-sm tabular-nums">{formatDate(j.date)}</span>
                    <span className="text-sm text-muted">{j.house}</span>
                    <span className="ml-auto text-xs tabular-nums text-muted">
                      {plural(j.speechCount, "speech", "speeches")}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </Section>
    </div>
  );
}

/** Labels a group inside a section, 8px above its content. */
function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <div className="mb-2 text-xs font-medium uppercase tracking-widest text-muted">{children}</div>
  );
}

/** One person who spoke in a debate, with a summary of what they said when there is one. */
function Contributor({
  speaker: s,
  open,
  onToggle,
}: {
  speaker: BillJourneySpeaker;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <li>
      <div className="flex items-center gap-3">
        <MemberAvatar
          name={s.name ?? "Unknown speaker"}
          src={s.photo}
          className="h-8 w-8 shrink-0 rounded-full border border-border object-cover"
          fallbackClassName="font-serif text-xs"
        />
        <div className="min-w-0 flex-1">
          {s.memberId ? (
            <Link
              to={`/members/${s.memberId}`}
              className="text-sm font-medium text-accent hover:underline"
            >
              {s.name}
            </Link>
          ) : (
            <span className="text-sm font-medium">{s.name}</span>
          )}
          <div className="text-xs text-muted">
            {s.party && `${s.party} · `}
            <span className="tabular-nums">{plural(s.speeches, "speech", "speeches")}</span>
          </div>
        </div>
        {s.summary && (
          <Button variant="text" size="sm" aria-expanded={open} onClick={onToggle}>
            {open ? "Hide" : "What they said"}
          </Button>
        )}
      </div>
      {open && s.summary && (
        <div className="mt-2 mb-4 pl-11">
          <MarkdownContent content={s.summary} className="max-w-4xl text-sm" />
          <ModelBadge model={s.summaryModel} />
        </div>
      )}
    </li>
  );
}
