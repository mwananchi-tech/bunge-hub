import { type MouseEvent, useCallback, useState } from "react";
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
import { BillStageBadge, formatStageDate } from "~/components/BillStageBadge";
import { MemberAvatar } from "~/components/MemberAvatar";
import { ModelBadge } from "~/components/ModelBadge";
import { NewsCoverage } from "~/components/NewsCoverage";
import { Breadcrumb } from "~/components/ui/Breadcrumb";
import { buttonClasses } from "~/components/ui/Button";
import { InfoTooltip } from "~/components/ui/InfoTooltip";
import { MarkdownContent } from "~/components/ui/MarkdownContent";
import { billViewsEmail } from "~/lib/bill-views";
import { breadcrumbTrail } from "~/lib/breadcrumb-trail.server";
import { useResolvedTheme } from "~/lib/hooks/use-resolved-theme";
import { getFromParam } from "~/lib/navigation";
import {
  type BillJourneyItem,
  type BillJourneySpeaker,
  getBill,
  getBillJourney,
  getBillReports,
} from "~/lib/queries/bills.server";
import { getBillNews } from "~/lib/queries/news.server";
import { resolveSourceUrl, sourceHost } from "~/lib/source-urls";

import type { Route } from "./+types/bills.$id";

const STAGE_COLORS: Record<string, string> = {
  "First Reading": "#78716C",
  "Second Reading": "#C8A45F",
  "Committee Stage": "#2D6A4F",
  "Report Stage": "#C8A45F",
  "Third Reading": "#2D6A4F",
  "Mediation Approval": "#9B6DF0",
  "Presidential Reservations": "#DC2626",
  "Publication Period Reduction": "#78716C",
};

export async function loader({ params, request }: Route.LoaderArgs) {
  const bill = await getBill(params.id!);
  if (!bill) throw data("Bill not found", { status: 404 });
  const [journey, news, reports] = await Promise.all([
    getBillJourney(params.id!),
    getBillNews(params.id!),
    getBillReports(params.id!),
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
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="currentColor"
      style={{ color: "var(--color-gold)", flexShrink: 0 }}
    >
      <path d="M12 2l2.09 7.91L22 12l-7.91 2.09L12 22l-2.09-7.91L2 12l7.91-2.09z" />
    </svg>
  );
}

type BillNodeData = BillJourneyItem & { isSelected?: boolean };
type BillNode = Node<BillNodeData, "billNode">;

function BillStageNode({ data: d }: NodeProps<BillNode>) {
  const color = STAGE_COLORS[d.stage ?? ""] ?? "var(--color-muted)";
  const isSelected = !!d.isSelected;
  return (
    <div
      style={{
        position: "relative",
        padding: "12px 16px",
        borderRadius: "10px",
        minWidth: "180px",
        maxWidth: "200px",
        backgroundColor: "var(--color-bg)",
        border: `2px solid ${isSelected ? "var(--color-accent)" : "var(--color-border)"}`,
        boxShadow: isSelected ? "0 0 0 3px var(--color-accent)33" : "0 1px 4px rgba(0,0,0,.08)",
        cursor: "pointer",
        transition: "all .15s",
      }}
    >
      <Handle type="target" position={Position.Left} style={{ opacity: 0 }} />
      {d.nodeSummary && (
        <div style={{ position: "absolute", top: "7px", right: "8px" }}>
          <SparkleIcon />
        </div>
      )}
      <div
        style={{
          fontSize: "11px",
          fontWeight: 600,
          color,
          marginBottom: "4px",
          textTransform: "uppercase",
          letterSpacing: ".04em",
        }}
      >
        {d.stage ?? "Debate"}
      </div>
      <div
        style={{
          fontSize: "12px",
          fontWeight: 500,
          color: "var(--color-text)",
          marginBottom: "2px",
        }}
      >
        {new Date(d.date).toLocaleDateString("en-KE", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })}
      </div>
      <div style={{ fontSize: "11px", color: "var(--color-muted)" }}>{d.house}</div>
      <div style={{ fontSize: "11px", color: "var(--color-muted)", marginTop: "4px" }}>
        {d.speechCount} speech{d.speechCount !== 1 ? "es" : ""}
      </div>
      <Handle type="source" position={Position.Right} style={{ opacity: 0 }} />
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

  const onNodeClick = useCallback((_: MouseEvent, node: BillNode) => {
    setSelected((s) => {
      const next = s?.id === node.id ? null : node.data;
      setSelectedId(next ? node.id : null);
      setShownCount(BATCH);
      setExpandedSpeaker(null);
      return next;
    });
  }, []);

  const sittingHref = selected?.sittingUrl
    ? resolveSourceUrl(selected.sittingUrl, selected.sittingSourceBaseUrl)
    : null;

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
      <div className="mb-8">
        <Breadcrumb className="mb-1" trail={trail} current="Bill overview" />
        <h1 className="font-serif text-3xl mb-2">{bill.name}</h1>
        <div className="flex flex-wrap gap-4 text-sm text-muted">
          {bill.billNumber && <span>{bill.billNumber}</span>}
          {bill.year && <span>{bill.year}</span>}
          {bill.sponsor && (
            <span>
              Moved by{" "}
              {bill.sponsorId ? (
                <Link to={`/members/${bill.sponsorId}`} className="hover:underline text-accent">
                  {bill.sponsor}
                </Link>
              ) : (
                <span className="text-text">{bill.sponsor}</span>
              )}{" "}
              <InfoTooltip
                width="w-64"
                text="The member who moved the bill in the House: stood up to introduce it for debate. Government bills are usually moved by the Leader of the Majority, so this is not always who wrote or proposed the bill."
              />
            </span>
          )}
          {bill.documentUrl && (
            <a
              href={bill.documentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline text-accent"
            >
              {bill.documentKind === "tracker" ? "Bills Tracker (PDF) ↗" : "Read the bill (PDF) ↗"}
            </a>
          )}
        </div>
      </div>

      {/* Where the bill stands, from mzalendo's tracker. Hansard stops at the
          last debate, so a bill that passed or lapsed simply stops appearing. */}
      {(bill.stageKind || (bill.stageHistory?.length ?? 0) > 0) && (
        <div className="mb-8 rounded-xl border border-border bg-surface p-5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="text-xs font-medium uppercase tracking-widest text-muted">
              Where the bill stands
            </span>
            <BillStageBadge kind={bill.stageKind} stage={bill.stage} date={bill.stageDate} />
            {bill.trackerUrl && (
              <a
                href={bill.trackerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-muted hover:text-accent"
              >
                mzalendo tracker ↗
              </a>
            )}
          </div>
          {(bill.stageHistory?.length ?? 0) > 1 && (
            <ol className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-2 text-xs">
              {bill.stageHistory!.map((step, i) => (
                <li key={`${step.label}-${step.date ?? i}`} className="flex items-center gap-2">
                  {i > 0 && (
                    <span aria-hidden="true" className="text-muted">
                      →
                    </span>
                  )}
                  <span className="text-text">{step.label}</span>
                  {step.date && (
                    <span className="tabular-nums text-muted">{formatStageDate(step.date)}</span>
                  )}
                </li>
              ))}
            </ol>
          )}
          {/* Have your say: only while the bill is still before a committee in
              the House it started in (see billViewsEmail). */}
          {viewsEmail && (
            <div className="mt-4 border-t border-border pt-4">
              <div className="flex flex-wrap gap-2">
                <a
                  href={viewsEmail.href}
                  className={buttonClasses({ variant: "outlined", size: "sm" })}
                >
                  Email your views to Parliament
                </a>
                {viewsEmail.civicAiUrl && (
                  <a
                    href={viewsEmail.civicAiUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonClasses({ variant: "outlined", size: "sm" })}
                  >
                    Comment on CivicAI ↗
                  </a>
                )}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                The email opens your email app with a memorandum to {viewsEmail.clerk} (
                {viewsEmail.email}).
                {viewsEmail.civicAiUrl &&
                  " CivicAI is the National Assembly's own platform: find the bill there to read it and comment clause by clause."}{" "}
                Committees take written views on a bill after its First Reading, by a deadline in
                Parliament&apos;s call for views; check that the call is still open before you send.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Bill journey AI summary — populated by enrichment pipeline */}
      <div
        className="mb-8 p-5 rounded-xl"
        style={{ border: "1px solid var(--color-border)", backgroundColor: "var(--color-surface)" }}
      >
        <div className="flex items-center justify-between mb-2">
          <div
            className="text-xs font-medium uppercase tracking-widest"
            style={{ color: "var(--color-muted)" }}
          >
            Bill Summary
          </div>
          {!bill.summary && (
            <span
              className="text-xs px-2 py-0.5 rounded"
              style={{
                backgroundColor: "var(--color-gold)22",
                color: "var(--color-gold)",
                border: "1px solid var(--color-gold)44",
              }}
            >
              AI enrichment pending
            </span>
          )}
        </div>
        {bill.summary ? (
          <>
            <MarkdownContent content={bill.summary} />
            <ModelBadge model={bill.summaryModel} />
          </>
        ) : (
          <p className="text-sm" style={{ color: "var(--color-muted)" }}>
            A plain-language summary of this bill&apos;s full legislative journey will appear here
            once the enrichment pipeline runs — covering stages reached, key debates, and the
            outcome.
          </p>
        )}
      </div>

      <NewsCoverage stories={news} />

      <BillReports reports={reports} />

      {journey.length === 0 ? (
        <p style={{ color: "var(--color-muted)" }}>No journey data yet.</p>
      ) : (
        <>
          <p className="text-sm mb-4" style={{ color: "var(--color-muted)" }}>
            Click a node to see speakers and discussion.
          </p>

          {/* React Flow graph */}
          <div
            style={{
              height: 220,
              borderRadius: 12,
              border: "1px solid var(--color-border)",
              overflow: "hidden",
              backgroundColor: "var(--color-surface)",
            }}
          >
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
              <Background color="var(--color-border)" gap={20} size={1} />
              <Controls
                showInteractive={false}
                style={{
                  backgroundColor: "var(--color-bg)",
                  border: "1px solid var(--color-border)",
                }}
              />
            </ReactFlow>
          </div>

          {/* Detail panel */}
          {selected && (
            <div
              className="mt-6 rounded-xl p-6"
              style={{
                border: "1px solid var(--color-border)",
                backgroundColor: "var(--color-surface)",
              }}
            >
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-4">
                <div>
                  <div
                    className="text-xs font-semibold uppercase tracking-widest mb-1"
                    style={{ color: STAGE_COLORS[selected.stage ?? ""] ?? "var(--color-muted)" }}
                  >
                    {selected.stage ?? "Debate"}
                  </div>
                  <div className="font-serif text-xl">
                    {new Date(selected.date).toLocaleDateString("en-KE", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </div>
                  <div className="text-sm mt-0.5" style={{ color: "var(--color-muted)" }}>
                    {selected.house} · {selected.sessionType} · {selected.speechCount} speeches
                  </div>
                </div>
                <div className="flex gap-2 shrink-0">
                  {transcriptUrl && (
                    <Link
                      to={transcriptUrl}
                      className="text-xs px-3 py-1.5 rounded"
                      style={{ backgroundColor: "var(--color-accent)", color: "white" }}
                    >
                      Jump to debate
                    </Link>
                  )}
                  {sittingHref && (
                    <a
                      href={sittingHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs px-3 py-1.5 rounded transition-colors"
                      style={{
                        border: "1px solid var(--color-border)",
                        color: "var(--color-muted)",
                        backgroundColor: "var(--color-bg)",
                      }}
                    >
                      {sourceHost(sittingHref)} ↗
                    </a>
                  )}
                  <button
                    onClick={() => setSelected(null)}
                    className="text-xs px-2 py-1.5 rounded"
                    style={{ border: "1px solid var(--color-border)", color: "var(--color-muted)" }}
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Node-level debate summary (bill_mentions.summary) */}
              <div
                className="mb-5 p-4 rounded-lg"
                style={{
                  backgroundColor: "var(--color-surface)",
                  border: "1px solid var(--color-border)",
                }}
              >
                <div
                  className="text-xs font-medium uppercase tracking-widest mb-2"
                  style={{ color: "var(--color-muted)" }}
                >
                  Summary
                </div>
                {selected.nodeSummary ? (
                  <>
                    <MarkdownContent content={selected.nodeSummary} />
                    <ModelBadge model={selected.nodeSummaryModel} />
                  </>
                ) : (
                  <p className="text-sm" style={{ color: "var(--color-muted)" }}>
                    No AI summary yet for this debate segment.
                  </p>
                )}
              </div>

              <div>
                {/* Speakers */}
                <div>
                  <div
                    className="text-xs font-medium uppercase tracking-widest mb-3"
                    style={{ color: "var(--color-muted)" }}
                  >
                    Contributors
                  </div>
                  <div className="space-y-1">
                    {selected.speakers.slice(0, shownCount).map((s: BillJourneySpeaker, i) => (
                      <div key={i}>
                        <div
                          className="flex items-center gap-2.5 py-1.5"
                          style={{ cursor: s.summary ? "pointer" : "default" }}
                          onClick={() =>
                            s.summary && setExpandedSpeaker(expandedSpeaker === i ? null : i)
                          }
                        >
                          <MemberAvatar
                            name={s.name ?? "Unknown speaker"}
                            src={s.photo}
                            className="w-8 h-8 rounded-full object-cover shrink-0"
                            fallbackClassName="font-serif text-xs"
                            style={{ border: "1px solid var(--color-border)" }}
                            fallbackStyle={{ backgroundColor: "var(--color-bg)" }}
                          />
                          <div className="flex-1 min-w-0">
                            {s.memberId ? (
                              <Link
                                to={`/members/${s.memberId}`}
                                className="text-sm font-medium hover:underline"
                                style={{ color: "var(--color-accent)" }}
                                onClick={(e) => e.stopPropagation()}
                              >
                                {s.name}
                              </Link>
                            ) : (
                              <span className="text-sm font-medium">{s.name}</span>
                            )}
                            {s.party && (
                              <div className="text-xs" style={{ color: "var(--color-muted)" }}>
                                {s.party}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {s.summary && <SparkleIcon />}
                            <span className="text-xs" style={{ color: "var(--color-muted)" }}>
                              {s.speeches} sp.
                            </span>
                            <svg
                              className="w-3.5 h-3.5 transition-transform"
                              style={{
                                color: "var(--color-muted)",
                                transform:
                                  expandedSpeaker === i ? "rotate(180deg)" : "rotate(0deg)",
                                opacity: s.summary ? 1 : 0,
                              }}
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M19 9l-7 7-7-7"
                              />
                            </svg>
                          </div>
                        </div>
                        {expandedSpeaker === i && s.summary && (
                          <div
                            className="ml-10 mb-2 p-3 rounded-lg text-xs"
                            style={{
                              backgroundColor: "var(--color-surface)",
                              color: "var(--color-muted)",
                            }}
                          >
                            <MarkdownContent content={s.summary} />
                            <ModelBadge model={s.summaryModel} />
                          </div>
                        )}
                      </div>
                    ))}
                    {shownCount < selected.speakers.length && (
                      <button
                        onClick={() => setShownCount((c) => c + BATCH)}
                        className="text-xs w-full py-1.5 rounded border border-border bg-surface text-muted transition-colors hover:text-accent"
                      >
                        + {Math.min(BATCH, selected.speakers.length - shownCount)} more contributors
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Journey list fallback */}
          <div className="mt-8">
            <div
              className="text-xs font-medium uppercase tracking-widest mb-4"
              style={{ color: "var(--color-muted)" }}
            >
              Full journey: {journey.length} session{journey.length !== 1 ? "s" : ""}
            </div>
            <div className="divide-y divide-border">
              {journey.map((j) => (
                <div key={j.id} className="py-3 flex items-center gap-4">
                  <span
                    className="text-xs font-medium w-32 shrink-0"
                    style={{ color: STAGE_COLORS[j.stage ?? ""] ?? "var(--color-muted)" }}
                  >
                    {j.stage ?? "Debate"}
                  </span>
                  <span className="text-sm">
                    {new Date(j.date).toLocaleDateString("en-KE", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                  <span className="text-sm" style={{ color: "var(--color-muted)" }}>
                    {j.house}
                  </span>
                  <span className="text-xs ml-auto" style={{ color: "var(--color-muted)" }}>
                    {j.speechCount} speeches
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
