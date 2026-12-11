// audit: the page checks its own privacy claims with what the browser itself recorded, and
// prints the result. Nothing here sends anything; it only reads.

const kb = (b) => (b < 1024 ? `${b} bytes` : `${(b / 1024).toFixed(1)} KB`);
const row = (label, value) => `${label.padEnd(20)}${value}`;
// other pages on this origin (github.io/vending-machine) may store things; this page writes nothing
const stored = (n) => (n == null ? 'blocked' : n === 0 ? 'none' : `${n} ${n === 1 ? 'key' : 'keys'} here, none written by this page`);

// entries: PerformanceResourceTiming-like objects ({ name, initiatorType, transferSize,
// encodedBodySize }), the page's own navigation entry first.
export function auditReport({ entries, pageOrigin, cookie, localKeys, sessionKeys, hubLoaded, animating, serviceWorker }) {
  const originOf = (u) => { try { return new URL(u).origin; } catch { return pageOrigin; } };
  const origins = [...new Set(entries.map((e) => originOf(e.name)))];
  const others = origins.filter((o) => o !== pageOrigin);
  const thirdScripts = entries.filter((e) => originOf(e.name) !== pageOrigin && (e.initiatorType === 'script' || /\.m?js(\?|$)/.test(e.name)));
  const sent = entries.reduce((n, e) => n + (e.transferSize || 0), 0);
  const cached = entries.filter((e) => !e.transferSize && e.encodedBodySize > 0).length;
  const host = (o) => o.replace(/^https?:\/\//, '');
  return [
    '$ audit --self',
    row('origins contacted', `${origins.length} (${[pageOrigin, ...others].map(host).join(', ')})`),
    row('third-party scripts', String(thirdScripts.length)),
    row('transferred', `${kb(sent)} in ${entries.length} files${cached ? `, ${cached} from your cache` : ''}`),
    row('cookies', cookie ? `${cookie.split(';').length} visible here, none set by this page` : 'none'),
    row('local storage', stored(localKeys)),
    row('session storage', stored(sessionKeys)),
    row('service worker', serviceWorker ? 'yes' : 'none'),
    row('hub.js loaded', hubLoaded ? 'yes, because you asked the shell to talk to my server' : 'no (it loads only when you ask)'),
    row('animating now', animating ? 'yes' : 'no, idle'),
    'read from your own browser just now. this audit sent nothing.',
  ].join('\n');
}
