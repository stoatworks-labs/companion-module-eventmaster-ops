/**
 * Event Master JSON-RPC: one POST per call to http://<frame>:9999/.
 *
 * Calls go one at a time. Commands (a key press) jump ahead of polls, so a
 * press never waits behind a round of listContent. Only commands carry the
 * operator id or password; reads need neither.
 *
 * A reply is `{ result: { success: 0, response } }`. Any other `success`, an
 * `error` member (the frame's "Unknown RPC call"), or no reply in time is
 * thrown as an Error whose message says which call and why.
 */

const TIMEOUT_MS = 3000;

export class Rpc {
  /** @param {() => {host?: string, port?: number, auth?: object}} target */
  constructor(target) {
    this.target = target;
    this.urgent = [];
    this.normal = [];
    this.busy = false;
    this.seq = 0;
  }

  /** A command from a key: goes before any waiting poll. */
  command(method, params = {}) {
    return this.enqueue(this.urgent, method, params, true);
  }

  /** A read for the poll. */
  read(method, params = {}) {
    return this.enqueue(this.normal, method, params, false);
  }

  /** Drop everything not yet sent (the connection is being torn down). */
  clear() {
    for (const job of [...this.urgent, ...this.normal])
      job.reject(new Error(`${job.method}: cancelled`));
    this.urgent = [];
    this.normal = [];
  }

  enqueue(queue, method, params, signed) {
    return new Promise((resolve, reject) => {
      queue.push({ method, params, signed, resolve, reject });
      this.pump();
    });
  }

  async pump() {
    if (this.busy) return;
    this.busy = true;
    try {
      for (;;) {
        const job = this.urgent.shift() || this.normal.shift();
        if (!job) break;
        try {
          job.resolve(await this.post(job.method, job.params, job.signed));
        } catch (e) {
          job.reject(e);
        }
      }
    } finally {
      this.busy = false;
    }
  }

  async post(method, params, signed) {
    const { host, port, auth } = this.target();
    if (!host) throw new Error(`${method}: no frame address set`);
    const body = JSON.stringify({
      params: signed ? { ...params, ...(auth || {}) } : params,
      method,
      id: String(++this.seq),
      jsonrpc: "2.0",
    });
    let res;
    try {
      res = await fetch(`http://${host}:${port || 9999}/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (e) {
      const why =
        e?.name === "TimeoutError"
          ? "no reply from the frame"
          : e?.cause?.code || e?.message || String(e);
      throw new Error(`${method}: ${why}`);
    }
    let reply;
    try {
      reply = await res.json();
    } catch {
      throw new Error(`${method}: the frame's reply was not JSON`);
    }
    if (reply?.error) {
      const m = reply.error.message || JSON.stringify(reply.error);
      throw new Error(`${method}: ${m}`);
    }
    const result = reply?.result;
    if (!result || result.success !== 0) {
      const detail =
        typeof result?.response === "string" && result.response
          ? `: ${result.response}`
          : "";
      throw new Error(
        `${method}: the frame refused (success ${result?.success})${detail}`,
      );
    }
    return result.response;
  }
}
