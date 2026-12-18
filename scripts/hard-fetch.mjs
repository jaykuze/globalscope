// Every download in the news updater gets a hard time limit that also covers reading the body.
// (Node's own timeouts don't stop a download that stalls half-way, and a stalled one used to
// leave the whole updater stuck until it was killed — "exit code 13".)
const orig = globalThis.fetch;
const LIMIT = 25000;
globalThis.fetch = async (url, opt = {}) => {
  const ctl = new AbortController(); let t;
  if (opt.signal) { if (opt.signal.aborted) ctl.abort(opt.signal.reason); else opt.signal.addEventListener('abort', () => ctl.abort(opt.signal.reason), { once: true }); }
  const limit = new Promise((_, no) => { t = setTimeout(() => { ctl.abort(); no(Object.assign(new Error('timed out ' + String(url).slice(0, 80)), { name: 'TimeoutError' })); }, LIMIT); });
  limit.catch(() => {});
  try {
    const r = await Promise.race([orig(url, { ...opt, signal: ctl.signal }), limit]);
    const body = fn => (...a) => Promise.race([fn.apply(r, a), limit]).finally(() => clearTimeout(t));
    return new Proxy(r, { get(o, k) { const v = o[k]; if (k === 'text' || k === 'json' || k === 'arrayBuffer' || k === 'blob') return body(v); return typeof v === 'function' ? v.bind(o) : v; } });
  } catch (e) { clearTimeout(t); throw e; }
};
