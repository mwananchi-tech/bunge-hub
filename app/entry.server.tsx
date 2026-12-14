import type { EntryContext } from "react-router";
import { ServerRouter } from "react-router";

import { isbot } from "isbot";
import { renderToReadableStream } from "react-dom/server";

import { EDGE_TTL, EDGE_TTL_HEADER } from "~/lib/edge-cache";

export const streamTimeout = 5_000;

/** /sittings/123, /bills/45, /members/6, /topics/7, and their .data twins. */
const DETAIL_PATH = /^\/(sittings|bills|members|topics)\/(?!map(\.data)?$)[^/]+$/;

/** Marks a successful GET for the edge cache (see lib/edge-cache.ts). */
function setEdgeCache(request: Request, status: number, headers: Headers) {
  if (request.method !== "GET" || status !== 200) return;
  // A route that set its own caching (e.g. the sitemap) keeps it.
  if (headers.has(EDGE_TTL_HEADER)) return;
  const { pathname } = new URL(request.url);
  headers.set(EDGE_TTL_HEADER, String(EDGE_TTL[DETAIL_PATH.test(pathname) ? "detail" : "list"]));
}

/** Single-fetch `.data` responses for client-side navigation. */
export function handleDataRequest(response: Response, { request }: { request: Request }) {
  setEdgeCache(request, response.status, response.headers);
  return response;
}

export default async function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  routerContext: EntryContext
) {
  // https://httpwg.org/specs/rfc9110.html#HEAD
  if (request.method.toUpperCase() === "HEAD") {
    return new Response(null, {
      status: responseStatusCode,
      headers: responseHeaders,
    });
  }

  let shellRendered = false;
  const userAgent = request.headers.get("user-agent");

  // Abort the render after `streamTimeout`, leaving time to flush the
  // rejected boundaries.
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), streamTimeout + 1000);

  const body = await renderToReadableStream(
    <ServerRouter context={routerContext} url={request.url} />,
    {
      signal: controller.signal,
      onError(error: unknown) {
        responseStatusCode = 500;
        // Errors in the initial shell reject and are logged by React Router;
        // log only those raised while streaming inside the shell.
        if (shellRendered) console.error(error);
      },
    }
  );
  shellRendered = true;

  // Crawlers and SPA mode get the whole page at once.
  // https://react.dev/reference/react-dom/server/renderToReadableStream#waiting-for-all-content-to-load-for-crawlers-and-static-generation
  if ((userAgent && isbot(userAgent)) || routerContext.isSpaMode) {
    await body.allReady;
  }
  body.allReady.then(
    () => clearTimeout(timeoutId),
    () => clearTimeout(timeoutId)
  );

  responseHeaders.set("Content-Type", "text/html");
  setEdgeCache(request, responseStatusCode, responseHeaders);

  return new Response(body, {
    headers: responseHeaders,
    status: responseStatusCode,
  });
}
