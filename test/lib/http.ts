// Test-only HTTP backends for `SholatClient`.
//
// `src/api/sholat.ts` imports `gi://Soup` at the top level, so it cannot be
// loaded under Node. Instead, the production client accepts an injectable
// `HttpBackend` and we provide two implementations here:
//
//   - `MockHttpBackend`  — unit tests; fully synthetic, no network.
//   - `FetchHttpBackend` — integration tests; real `fetch` against the API.
//
// This module imports only from `src/api/sholat.ts` via a `.js` specifier so
// it shares the exact same `HttpBackend` / `HttpResponse` types the client
// uses at runtime. The `.js` -> `.ts` rewrite is handled by the loader in
// `test/register.mjs` (see `devbox run test`).

import type { HttpBackend, HttpResponse } from '../../src/api/sholat.js';

/**
 * Unit-test HTTP backend. Records every request URL and returns canned
 * responses from a queue. If the queue runs dry it throws, so tests fail
 * loudly on unexpected extra requests instead of silently returning `undefined`.
 */
export class MockHttpBackend implements HttpBackend {
  readonly requests: string[] = [];
  private _queue: HttpResponse[] = [];

  /** Schedule a response (or several) to be returned by `get()`. */
  enqueue(...responses: HttpResponse[]): this {
    this._queue.push(...responses);
    return this;
  }

  /** Shortcut: enqueue a 200 with a JSON-serialisable body. */
  enqueueJson(status: number, body: unknown): this {
    this._queue.push({ status, body: JSON.stringify(body) });
    return this;
  }

  async get(url: string): Promise<HttpResponse> {
    this.requests.push(url);
    const res = this._queue.shift();
    if (!res) {
      throw new Error(`MockHttpBackend: no queued response for ${url}`);
    }
    return res;
  }
}

/**
 * Integration-test HTTP backend backed by Node's global `fetch`.
 * Throws a `SholatError`-compatible shape is NOT synthesized here — the
 * client does status/JSON validation itself; we only transport bytes.
 */
export class FetchHttpBackend implements HttpBackend {
  async get(url: string): Promise<HttpResponse> {
    const res = await fetch(url);
    const body = await res.text();
    return { status: res.status, body };
  }
}