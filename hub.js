// The only code on this site that talks to a server. app.js loads it when you type a
// command that needs one, never before, so a visit that does not ask sends nothing.
const BASE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
  ? 'http://127.0.0.1:8080'
  : 'https://prakhar.alwaysdata.net';

const TIMEOUT_MS = 8000; // a sleeping server takes about a second to start; give it room

async function call(path, onSlow) {
  const ctl = new AbortController();
  const stop = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  const slow = setTimeout(onSlow, 600);
  try {
    const res = await fetch(BASE + path, { signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) throw new Error(`status ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(stop);
    clearTimeout(slow);
  }
}

const span = (s) => {
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.round(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ${Math.round(s / 60) % 60} min`;
  return `${Math.floor(s / 86400)} days ${Math.floor(s / 3600) % 24} h`;
};
const size = (b) => (b < 1024 ? `${b} bytes` : b < 1048576 ? `${Math.round(b / 1024)} KB` : `${(b / 1048576).toFixed(1)} MB`);

function opening(d) {
  if (!d.woke_me) return `it was already awake: up for ${span(d.awake_s)}, ${d.requests_since_boot} requests since it last woke.`;
  const b = d.boot;
  if (b.kind === 'nap') return `you woke my server up. it had been asleep for ${span(b.slept_s)}, after ${span(b.idle_before_s)} with nobody here.`;
  if (b.kind === 'restart') return 'you woke my server up. I had restarted it, so it never really slept.';
  if (b.kind === 'first') return 'you woke my server up for the very first time.';
  return 'you woke my server up. it went down without saying when, so I cannot tell how long it slept.';
}

export async function wake({ onSlow }) {
  let d;
  try {
    d = await call('/portfolio/wake', onSlow);
  } catch {
    return 'no answer from the server. it may still be waking up, so try wake again.\nnothing else on this page needs it.';
  }
  const days = d.wakes_30d.map((n) => (n === 0 ? '.' : n === 1 ? ':' : '|')).join('');
  const total = d.wakes_30d.reduce((a, n) => a + n, 0);
  const kept = d.visitor_data.map((h) => `  ${h.rows}  ${h.what} (${h.kept})`);
  return [
    opening(d),
    `woken ${total} ${total === 1 ? 'time' : 'times'} in 30 days  ${days}`,
    `memory ${size(d.memory.heap_bytes)} in use, of 256 MB. disk ${d.disk.map((f) => `${f.file} ${size(f.bytes)}`).join(', ')}.`,
    'what it keeps about anyone:',
    ...kept,
    'what it kept from this request: nothing.',
    'the catch: alwaysdata, its host, logs every request (your IP address, browser and the path). my code cannot switch that off.',
  ].join('\n');
}
