// The only code on this site that talks to a server. app.js loads it when you type a
// command that needs one, never before, so a visit that does not ask sends nothing.
const BASE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
  ? 'http://127.0.0.1:8080'
  : 'https://prakhar.alwaysdata.net';

const TIMEOUT_MS = 8000; // a sleeping server takes about a second to start; give it room

class HubError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function call(path, onSlow = () => {}, body) {
  const ctl = new AbortController();
  const stop = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  const slow = setTimeout(onSlow, 1500); // only when it is really slow, as when the server wakes up
  try {
    const opts = { signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' };
    if (body) Object.assign(opts, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const res = await fetch(BASE + path, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new HubError(res.status, data.error || `status ${res.status}`);
    return data;
  } finally {
    clearTimeout(stop);
    clearTimeout(slow);
  }
}

const unreachable = 'no answer from the server. it may still be waking up, so try again.\nnothing else on this page needs it.';
const ago = (unix) => `${span(Math.max(0, Math.round(Date.now() / 1000 - unix)))} ago`;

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
    return unreachable;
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

// What reached the server before any script ran, handed back and not kept.
export async function knock({ onSlow }) {
  let d;
  try {
    d = await call('/portfolio/wake', onSlow);
  } catch {
    return unreachable;
  }
  const q = d.your_request;
  const platform = q.client_hints['sec-ch-ua-platform'];
  return [
    'this reached my server before any of my code ran:',
    `  ip address  ${q.ip}`,
    `  browser     ${q.user_agent || 'not sent'}`,
    `  languages   ${q.accept_language || 'not sent'}`,
    ...(platform ? [`  platform    ${platform.replaceAll('"', '')}`] : []),
    `  privacy     ${q.privacy_signal ? 'you asked not to be tracked. noted.' : 'no do-not-track signal'}`,
    `  headers     ${q.header_names.length}: ${q.header_names.join(' ')}`,
    'my code kept none of it. alwaysdata, the host, keeps your ip address and browser in its access log.',
  ].join('\n');
}

// The dead drop: the message waits on my server until I read it once, then it is deleted.
export async function send(message, { onSlow, onTicket }) {
  try {
    const { token, wait_ms: wait } = await call('/portfolio/token', onSlow);
    await new Promise((r) => setTimeout(r, wait + 150));
    const { ticket, chars, notified } = await call('/portfolio/drop', () => {}, { message, token, website: '' });
    onTicket(ticket, { chars, notified });
    const link = `${location.origin}${location.pathname}#drop=${ticket}`;
    return [
      'sent. it waits on my server, unread, until I open it. ten minutes after I read it, it is deleted\n(a day, if I keep it to reply. my host\'s own nightly backups may hold a copy for up to 3 days).',
      `your ticket: ${ticket}`,
      'to read my reply, come back with this link. nothing on this page keeps it for you:',
      link,
      'or type: check',
    ].join('\n');
  } catch (e) {
    if (e instanceof HubError) return `not sent: ${e.message}.`;
    return unreachable;
  }
}

export async function check(ticket, { onSlow }) {
  let st;
  try {
    ({ status: st } = await call('/portfolio/drop/check', onSlow, { ticket }));
  } catch (e) {
    if (e instanceof HubError && e.status === 404) return 'no message with that ticket. unread messages expire after 14 days.';
    if (e instanceof HubError) return `${e.message}.`;
    return unreachable;
  }
  if (st.state === 'unread') return 'not read yet. it is still waiting for me.';
  if (st.state === 'read') return `I read it ${ago(st.read_at)}. your message is deleted from my server ten minutes after I read it, or a day if I kept it to reply. no reply yet, so check again later.`;
  if (st.reply) return `my reply, from ${ago(st.replied_at)}:\n\n${st.reply}\n\nit is deleted from my server ten minutes after you first saw it. copy it if you want to keep it.`;
  return `you collected my reply ${ago(st.collected_at)}. it is deleted. nothing of this conversation is left on my server.`;
}

// Now you watch me. After a send, and only if the visitor asks, the pane follows the message
// until I open it and answer, while this tab stays open. It asks the same check endpoint a
// returning visitor uses, gently: every 15 s for the first minute, every 30 s until four
// minutes, then once a minute, for ten minutes at most (16 checks; the limit is 30 an hour).
// It pauses while the tab is hidden and nothing about it is stored anywhere.
const WATCH_FOR = 10 * 60 * 1000;
const gap = (t) => (t < 60000 ? 15000 : t < 240000 ? 30000 : 60000);

export function watch(ticket, { print, done = () => {} }) {
  const started = Date.now();
  const at = () => {
    const s = Math.floor((Date.now() - started) / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };
  let last = 'unread', timer = 0, stopped = false, looking = false;

  const stop = (line) => {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onShow);
    if (line) print(line);
    done();
  };

  async function look() {
    timer = 0;
    if (stopped || document.hidden) return; // a hidden tab waits; coming back looks at once
    let st;
    looking = true;
    try {
      ({ status: st } = await call('/portfolio/drop/check', () => {}, { ticket }));
    } catch (e) {
      looking = false;
      if (e instanceof HubError && e.status === 429) return stop(`${at()}  my server asks me to slow down. type check in a while.`);
      if (e instanceof HubError && e.status === 404) return stop(`${at()}  the drop no longer has this message.`);
      // a dropped connection: try again on the next round
    }
    looking = false;
    if (stopped) return;
    if (st && st.state !== last) {
      last = st.state;
      if (st.state === 'read') print(`${at()}  I opened it. reading it now. writing back takes longer than reading.`);
      if (st.reply) {
        print(`${at()}  my reply:\n\n${st.reply}\n\nit is deleted from my server ten minutes after you first see it. copy it if you want to keep it.`);
        return stop(`${at()}  done. nothing of this conversation stays on my server for long.`);
      }
      if (st.state === 'collected') return stop(`${at()}  you already collected my reply somewhere else.`);
    }
    if (Date.now() - started >= WATCH_FOR) {
      return stop(last === 'unread'
        ? `${at()}  I have not opened it yet. it waits for me. come back with your link, or type check later.`
        : `${at()}  I read it but have not answered yet. come back with your link later.`);
    }
    timer = setTimeout(look, gap(Date.now() - started));
  }
  const onShow = () => { if (!document.hidden && !timer && !stopped && !looking) look(); };
  document.addEventListener('visibilitychange', onShow);
  timer = setTimeout(look, 3000);
  return { stop: () => stop(`${at()}  stopped watching. your link still works.`) };
}
