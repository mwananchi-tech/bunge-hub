const DEFAULT_SOURCE_ORIGIN = "https://mzalendo.com";

export function resolveSourceUrl(value: string, baseUrl?: string | null): string {
  try {
    return new URL(value, baseUrl ?? DEFAULT_SOURCE_ORIGIN).toString();
  } catch {
    return value;
  }
}

/**
 * Whether a sitting's transcript was read from Parliament's own Hansard PDF.
 * Such a sitting links to that PDF; mzalendo's page is only a copy.
 */
export function isFromParliament(source?: string | null): boolean {
  return !!source && source.includes("parliament.go.ke");
}

export function sourceHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "Mzalendo";
  }
}
