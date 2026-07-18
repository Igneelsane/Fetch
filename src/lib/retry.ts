/**
 * Reliable fetch wrapper: exponential backoff + jitter + hard timeout.
 * Used for every external API call so transient failures don't break the app.
 */

export interface RetryOptions {
  /** Maximum number of attempts (including the first). */
  maxAttempts?: number;
  /** Initial delay in ms before the first retry. */
  initialDelayMs?: number;
  /** Multiplier applied to the delay after each attempt. */
  backoffFactor?: number;
  /** Maximum delay between attempts, in ms. */
  maxDelayMs?: number;
  /** Hard timeout for each individual attempt, in ms. */
  perAttemptTimeoutMs?: number;
  /** Retry on which status codes? */
  retryOnStatus?: number[];
}

const DEFAULT_OPTS: Required<Omit<RetryOptions, "retryOnStatus">> & { retryOnStatus: number[] } = {
  maxAttempts: 3,
  initialDelayMs: 250,
  backoffFactor: 2.2,
  maxDelayMs: 6000,
  perAttemptTimeoutMs: 12000,
  retryOnStatus: [408, 425, 429, 500, 502, 503, 504],
};

export class RetryableError extends Error {
  constructor(message: string, public readonly attempt: number, public readonly cause?: unknown) {
    super(message);
    this.name = "RetryableError";
  }
}

export async function withRetry<T>(
  fn: (attempt: number) => Promise<T>,
  opts: RetryOptions = {},
  onError?: (err: unknown, attempt: number, delayMs: number) => void,
): Promise<T> {
  const config = { ...DEFAULT_OPTS, ...opts };
  let lastErr: unknown;

  for (let attempt = 1; attempt <= config.maxAttempts; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastErr = err;
      const isRetryable =
        err instanceof TypeError /* network */ ||
        err instanceof DOMException /* timeout */ ||
        (err instanceof ResponseError && config.retryOnStatus.includes(err.status)) ||
        err instanceof RetryableError;

      if (!isRetryable || attempt === config.maxAttempts) break;

      const rawDelay = config.initialDelayMs * Math.pow(config.backoffFactor, attempt - 1);
      const capped = Math.min(rawDelay, config.maxDelayMs);
      // Full jitter to avoid thundering herd
      const jittered = Math.floor(capped * (0.5 + Math.random() * 0.5));
      onError?.(err, attempt, jittered);
      await new Promise((r) => setTimeout(r, jittered));
    }
  }

  if (lastErr instanceof Error) throw lastErr;
  throw new RetryableError("Request failed after retries", config.maxAttempts, lastErr);
}

export class ResponseError extends Error {
  constructor(
    public readonly status: number,
    public readonly url: string,
    body?: string,
  ) {
    super(`HTTP ${status} for ${url}${body ? ` — ${body.slice(0, 120)}` : ""}`);
    this.name = "ResponseError";
  }
}

/**
 * Fetch wrapper with per-attempt timeout + retry + structured error logging.
 */
export async function reliableFetch(
  input: string | URL,
  init: RequestInit & { timeoutMs?: number } = {},
  retryOpts: RetryOptions = {},
  onError?: (err: unknown, attempt: number, delayMs: number) => void,
): Promise<Response> {
  const { timeoutMs, ...fetchInit } = init;
  const url = typeof input === "string" ? input : input.toString();

  return withRetry(
    async () => {
      const controller = new AbortController();
      const t = setTimeout(
        () => controller.abort(new DOMException("Timeout", "TimeoutError")),
        timeoutMs ?? retryOpts.perAttemptTimeoutMs ?? DEFAULT_OPTS.perAttemptTimeoutMs,
      );
      try {
        const res = await fetch(input, { ...fetchInit, signal: controller.signal });
        if (!res.ok) {
          let body = "";
          try {
            body = await res.text();
          } catch {
            /* ignore */
          }
          throw new ResponseError(res.status, url, body);
        }
        return res;
      } finally {
        clearTimeout(t);
      }
    },
    retryOpts,
    (err, attempt, delay) => {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(
        `[reliableFetch] attempt ${attempt} failed for ${url}: ${msg}. retrying in ${delay}ms`,
      );
      onError?.(err, attempt, delay);
    },
  );
}
