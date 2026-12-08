import type { EntryContext } from "react-router";
import { ServerRouter } from "react-router";

import { createReadableStreamFromReadable } from "@react-router/node";
import { isbot } from "isbot";
import { PassThrough } from "node:stream";
import type { RenderToPipeableStreamOptions } from "react-dom/server";
import { renderToPipeableStream } from "react-dom/server";

export const streamTimeout = 5_000;

// Every page renders the same for every visitor (theme lives in
// localStorage), so successful GETs can be shared from Vercel's edge cache:
// repeat requests, from people or crawlers, then never reach the function,
// Redis or Postgres. Vercel-CDN-Cache-Control is read by Vercel's CDN only;
// browsers still revalidate, and a new deployment purges the edge cache.
//
// msingi writes in scheduled batches, a few times a day at most (see TTL in
// cache.server.ts), so pages can be held for a while. stale-while-revalidate
// serves the held copy and refreshes it in the background, so a visitor never
// waits on the database for a page that was cached before.
const EDGE_CACHE = {
  /** Home, lists, search and the map. */
  list: "max-age=1800, stale-while-revalidate=86400",
  /** One sitting, member, bill or topic. */
  detail: "max-age=21600, stale-while-revalidate=86400",
} as const;

/** /sittings/123, /bills/45, /members/6, /topics/7, and their .data twins. */
const DETAIL_PATH = /^\/(sittings|bills|members|topics)\/(?!map(\.data)?$)[^/]+$/;

function setEdgeCache(request: Request, status: number, headers: Headers) {
  if (request.method !== "GET" || status !== 200) return;
  // A route that set its own caching (e.g. the sitemap) keeps it.
  if (headers.has("Cache-Control") || headers.has("Vercel-CDN-Cache-Control")) return;
  const { pathname } = new URL(request.url);
  headers.set(
    "Vercel-CDN-Cache-Control",
    EDGE_CACHE[DETAIL_PATH.test(pathname) ? "detail" : "list"]
  );
}

/** Single-fetch `.data` responses for client-side navigation. */
export function handleDataRequest(response: Response, { request }: { request: Request }) {
  setEdgeCache(request, response.status, response.headers);
  return response;
}

export default function handleRequest(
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

  return new Promise((resolve, reject) => {
    let shellRendered = false;
    const userAgent = request.headers.get("user-agent");

    // Ensure requests from bots and SPA Mode renders wait for all content to load before responding
    // https://react.dev/reference/react-dom/server/renderToPipeableStream#waiting-for-all-content-to-load-for-crawlers-and-static-generation
    const readyOption: keyof RenderToPipeableStreamOptions =
      (userAgent && isbot(userAgent)) || routerContext.isSpaMode ? "onAllReady" : "onShellReady";

    // Abort the rendering stream after the `streamTimeout` so it has time to
    // flush down the rejected boundaries
    let timeoutId: ReturnType<typeof setTimeout> | undefined = setTimeout(
      () => abort(),
      streamTimeout + 1000
    );

    const { pipe, abort } = renderToPipeableStream(
      <ServerRouter context={routerContext} url={request.url} />,
      {
        [readyOption]() {
          shellRendered = true;
          const body = new PassThrough({
            final(callback) {
              // Clear the timeout to prevent retaining the closure and memory leak
              clearTimeout(timeoutId);
              timeoutId = undefined;
              callback();
            },
          });
          const stream = createReadableStreamFromReadable(body);

          responseHeaders.set("Content-Type", "text/html");
          setEdgeCache(request, responseStatusCode, responseHeaders);

          pipe(body);

          resolve(
            new Response(stream, {
              headers: responseHeaders,
              status: responseStatusCode,
            })
          );
        },
        onShellError(error: unknown) {
          reject(error);
        },
        onError(error: unknown) {
          responseStatusCode = 500;
          // Log streaming rendering errors from inside the shell.  Don't log
          // errors encountered during initial shell rendering since they'll
          // reject and get logged in handleDocumentRequest.
          if (shellRendered) {
            console.error(error);
          }
        },
      }
    );
  });
}
