import { ProcessingError } from "../errors";

interface Options {
  timeoutMs?: number;
  retries?: number;
}
/** POST JSON with a timeout and backoff on rate limits and server errors. */
export const postJson = <T>(service: string, url: string, headers: Record<string, string>, payload: unknown, options?: Options) =>
  post<T>(service, url, { "Content-Type": "application/json", ...headers }, JSON.stringify(payload), options);

export const post = <T>(service: string, url: string, headers: Record<string, string>, body: string | FormData, options?: Options) =>
  request<T>(service, url, { method: "POST", headers, body }, options);
export const getJson = <T>(service: string, url: string, headers: Record<string, string>, options?: Options) => request<T>(service, url, { method: "GET", headers }, options);

async function request<T>(service: string, url: string, init: RequestInit, { timeoutMs = 120_000, retries = 3 }: Options = {}): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    let failure: string;
    let retryable = true;
    let retryAfter = 0;
    let code = "ai_failed";
    try {
      const res = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) return (await res.json()) as T;
      const detail = (await res.text()).slice(0, 300);
      retryable = res.status === 429 || res.status >= 500;
      retryAfter = Number(res.headers.get("retry-after")) * 1000 || 0;
      if (res.status === 401 || res.status === 403) failure = `${service} rejected the server's API key.`;
      else if (res.status === 402) failure = `The ${service} account is out of credits.`;
      else if (res.status === 429) failure = `${service} is rate limiting requests. Try again in a few minutes.`;
      else failure = `${service} returned an error (${res.status}).`;
      if (res.status === 400) code = "bad_request";
      console.error(`${service} ${res.status}: ${detail}`);
    } catch (e) {
      failure = `${service} could not be reached.`;
      console.error(`${service} request failed: ${e instanceof Error ? e.name : "unknown"}`);
    }
    if (!retryable || attempt >= retries) throw new ProcessingError(code, failure);
    await new Promise((r) => setTimeout(r, Math.min(30_000, retryAfter || 1000 * 2 ** attempt) + Math.random() * 400));
  }
}
