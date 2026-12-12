// The terminal that watches you. Everything here stays in this tab: no storage, no requests.
// The exceptions are the shell's wake, knock, send and check commands: they load hub.js, which
// talks to my server, and only when you type one.
// The pure parts (formatting, the closing verdict, reading the shell, ?focus=) live in js/ and
// are tested with `node --test`.
import { clock, secs, dur } from './js/format.js?v=20261212150434';
import { countFacts, verdict } from './js/verdict.js?v=20261212150434';
import { classify, probeReply, wordReply } from './js/shell.js?v=20261212150434';
import { focusFolder, ink as glyphInk } from './js/focus.js?v=20261212150434';
import { auditReport } from './js/audit.js?v=20261212150434';

(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s) => document.querySelector(s);
  const start = Date.now();
  const root = document.documentElement;
  const plainNow = () => root.classList.contains('plain');

  /* ---------- what it counts ---------- */
  const seen = { scroll: 0, travel: 0, clicks: 0, keys: 0, left: 0, stare: 0 };
  let lastY = scrollY, lastX = null, lastPY = null, lastMove = Date.now(), hiddenAt = 0;
  const since = $('#since');
  let echoUntil = 0, heroInView = true, selections = 0, jumpedAt = 0, opened = 0;


  /* ---------- the field: "you", printed in glyphs, stirred by your cursor ---------- */
  const gc = $('#glyphs');
  const field = gc.parentElement;
  const g = gc.getContext('2d');
  let CW = 7, CH = 12; // cells about 1.7 times as tall as wide; smaller on phones so the word still reads
  let glyphText = 'you '; // rewritten from what the page sees, once it has looked
  let inkText = 'you'; // the same, without spaces: a space would punch a hole in the letters
  // tokens are built from the phosphor hue, so read each colour as the browser resolves it, and again when the phosphor changes
  const probe = document.body.appendChild(document.createElement('i'));
  probe.hidden = true;
  const resolve = (name) => { probe.style.color = `var(${name})`; return getComputedStyle(probe).color; };
  let tones, flare;
  const readInk = () => { tones = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => resolve(`--glyph-${i}`)); flare = resolve('--color-accent'); };
  readInk();
  let cols = 0, rows = 0, base = null, trail = null, born = 0, raf = 0;

  function layout() {
    const w = gc.clientWidth, h = gc.clientHeight;
    if (!w || !h) return; // hidden: plain mode
    const fine = w / 7 < 60;
    CW = fine ? 5 : 7; CH = fine ? 9 : 12;
    const dpr = devicePixelRatio || 1;
    gc.width = Math.round(w * dpr); gc.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = Math.floor(w / CW); rows = Math.floor(h / CH);
    // the picture: the word, as large as the field allows, sampled once per cell
    const off = document.createElement('canvas');
    off.width = cols * CW; off.height = rows * CH;
    const o = off.getContext('2d');
    let size = off.height * 1.15;
    o.font = `700 ${size}px "Martian Mono", monospace`;
    const fit = (off.width * 0.98) / o.measureText('you').width;
    if (fit < 1) { size *= fit; o.font = `700 ${size}px "Martian Mono", monospace`; }
    o.fillStyle = flare; o.textBaseline = 'alphabetic'; o.textAlign = 'right';
    const narrow = cols < 90;
    let m = o.measureText('you');
    const tall = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, room = off.height - 2 * CH;
    if (tall > room) { size *= room / tall; o.font = `700 ${size}px "Martian Mono", monospace`; m = o.measureText('you'); }
    const want = narrow ? off.height / 2 + size * 0.36 : off.height * 0.86;
    const sit = Math.max(m.actualBoundingBoxAscent + CH, Math.min(want, off.height - m.actualBoundingBoxDescent - CH));
    o.fillText('you', off.width, sit);
    const px = o.getImageData(0, 0, off.width, off.height).data;
    base = new Float32Array(cols * rows); trail = new Float32Array(cols * rows);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = ((y * CH + (CH >> 1)) * off.width + (x * CW + (CW >> 1))) * 4 + 3;
      const lit = px[i] / 255;
      const grain = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      base[y * cols + x] = lit ? 0.42 + Math.abs(grain) * 0.3 : (Math.abs(grain) > 0.93 ? 0.12 : 0);
    }
  }

  function paint(now) {
    raf = 0;
    const w = gc.clientWidth, h = gc.clientHeight;
    g.clearRect(0, 0, w, h);
    g.textBaseline = 'top';
    const reveal = reduced ? rows : Math.min(rows, ((now - born) / 1500) * rows);
    let busy = reveal < rows, n = 0;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const k = y * cols + x;
      const t = trail[k];
      if (t > 0.01) { trail[k] = t * 0.93; busy = true; } else trail[k] = 0;
      let v = Math.max(base[k], t);
      if (y > reveal) v = Math.random() < 0.06 ? 0.2 : 0; // noise above the resolving line
      n++;
      if (v < 0.08) continue;
      const level = Math.min(7, Math.floor(v * 8));
      const small = level < 3;
      g.font = `${small ? 400 : 700} ${small ? Math.round(CH * 0.6) : CH - 1}px "Martian Mono", monospace`;
      g.fillStyle = t > 0.45 ? flare : tones[level];
      g.fillText(inkText[(n + y) % inkText.length], x * CW + (small ? CW / 7 : 0), y * CH + (small ? CH / 4 : 0));
    }
    if (busy) raf = requestAnimationFrame(paint);
  }
  const wake = () => { if (!raf) raf = requestAnimationFrame(paint); };

  field.parentElement.addEventListener('pointermove', (e) => {
    if (reduced || !trail) return;
    const r = gc.getBoundingClientRect();
    const cx = Math.floor((e.clientX - r.left) / CW), cy = Math.floor((e.clientY - r.top) / CH);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -3; dx <= 3; dx++) {
      const x = cx + dx, y = cy + dy;
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      const k = y * cols + x;
      trail[k] = Math.min(1, trail[k] + 0.5 / (1 + dx * dx * 0.5 + dy * dy));
    }
    wake();
  }, { passive: true });

  // the word resolves as the screen finishes opening (the power-on in style.css), not underneath it
  const booting = !reduced && !plainNow();
  document.fonts.ready.then(() => { layout(); born = Math.max(performance.now(), booting ? 450 : 0); wake(); });
  let rt, boxW = 0, boxH = 0;
  new ResizeObserver(() => {
    if (gc.clientWidth === boxW && gc.clientHeight === boxH) return;
    if (!gc.clientWidth || !gc.clientHeight) { boxW = boxH = 0; return; }
    boxW = gc.clientWidth; boxH = gc.clientHeight;
    clearTimeout(rt); rt = setTimeout(() => { layout(); wake(); }, 150);
  }).observe(gc);

  /* ---------- the log ---------- */
  const log = $('#log');
  const MAX = 9;
  const queue = [];
  let typing = false;

  const age = () => {
    const lines = [...log.children];
    lines.forEach((l, i) => {
      const a = lines.length - 1 - i;
      l.classList.toggle('ln--new', a === 0 && !l.classList.contains('ln--cmd'));
      if (a > 0) l.dataset.age = String(Math.min(a, 4)); else delete l.dataset.age;
    });
    while (log.children.length > MAX) log.firstElementChild.remove();
  };

  // heard: a milestone, read out once in full by screen readers (true, or a sentence of its own)
  const say = (text, { heard = false, banner = true } = {}) => {
    queue.push({ text: `${clock()}  ${text}`, heard: heard === true ? text : heard });
    if (!typing) next();
    if (banner) echo(text);
  };

  let lastHeard = -Infinity;
  function next() {
    const item = queue.shift();
    if (!item) { typing = false; return; }
    typing = true;
    const { text, heard } = item;
    const ln = document.createElement('span');
    ln.className = 'ln';
    const shown = document.createElement('span');
    shown.setAttribute('aria-hidden', 'true');
    ln.append(shown);
    // screen readers hear at most one milestone every 20 s, so the page never talks over the reader
    if (heard && Date.now() - lastHeard >= 20000) { lastHeard = Date.now(); const sr = document.createElement('span'); sr.className = 'visually-hidden'; sr.textContent = heard; ln.append(sr); }
    log.append(ln);
    age();
    if (reduced) { shown.textContent = text; return setTimeout(next, 0); }
    let i = 0;
    const step = () => {
      shown.textContent = text.slice(0, ++i);
      if (i < text.length) setTimeout(step, 14);
      else setTimeout(next, 260);
    };
    step();
  }

  log.innerHTML = '<span class="ln ln--cmd"><span class="prompt">$</span> watch --you</span>';

  const ref = document.referrer ? new URL(document.referrer).hostname : '';
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'an unnamed zone';
  const coarse = matchMedia('(pointer: coarse)').matches;
  say(`you arrived${ref ? ` from ${ref}` : ', by a direct link'}`, {
    heard: `This page is watching. It noted that you arrived${ref ? ` from ${ref}` : ' by a direct link'}, with a ${innerWidth} by ${innerHeight} window, a clock set to ${tz}, and ${coarse ? 'a finger' : 'a mouse'}.`,
  });
  say(`window ${innerWidth} x ${innerHeight}, ${devicePixelRatio}x pixels`);
  say(`clock set to ${tz}`);
  say(coarse ? 'a finger, not a mouse' : 'a mouse, probably');
  if (reduced) say('you asked for less motion. noted.');
  const arrivedAt = clock();
  glyphText = `${tz} ${innerWidth}x${innerHeight} ${ref || 'no referrer'} ${coarse ? 'finger' : 'mouse'} ${arrivedAt} ${navigator.language} `;
  say('printing you with what I know');
  // what it knows, as notes: items split by '/', the words inside one by '_' (a space would punch a hole in the letters)
  const notes = [tz, `${innerWidth}x${innerHeight}`, ref || 'no referrer', coarse ? 'finger' : 'mouse', arrivedAt, navigator.language];
  const inkOf = () => glyphInk(notes);
  inkText = inkOf();
  const feedGlyphs = (words) => { notes.unshift(words); while (inkOf().length > 480) notes.pop(); glyphText = notes.join(' '); inkText = inkOf(); if (trail) { base && wake(); } };
  setTimeout(() => { if (seen.travel === 0 && seen.scroll === 0) say('you have not moved yet', { heard: true }); }, 9000);

  /* ---------- banner clock ---------- */
  const banner = $('.banner');
  const tick = () => { if (plainNow()) { since.textContent = 'not watching. you asked me to stop.'; banner.classList.remove('is-speaking'); return; } if (Date.now() > echoUntil) { since.textContent = `watching for ${dur(secs(Date.now() - start))}`; banner.classList.remove('is-speaking'); } };
  tick(); setInterval(tick, 1000);
  // past the hero the screen effects step back, so the reading parts stay easy on the eyes
  new IntersectionObserver(([e]) => { heroInView = e.isIntersecting; root.classList.toggle('reading', !heroInView); }, { threshold: 0.15 }).observe($('.hero'));
  // a line the log writes while you are elsewhere on the page types itself into the banner
  function echo(text) {
    if (heroInView || plainNow()) return;
    echoUntil = Date.now() + 7000 + text.length * 30;
    banner.classList.add('is-speaking');
    if (reduced) { since.textContent = text; return; }
    let i = 0;
    const step = () => { since.textContent = text.slice(0, ++i); if (i < text.length && Date.now() < echoUntil) setTimeout(step, 22); };
    step();
  }


  /* ---------- the takeover: past 20 s of stillness the watcher fills the screen ---------- */
  const veil = $('#interrupt'), veilLine = $('#interrupt-line');
  // a line that takes the screen for a moment and leaves by itself: the watcher's word when you switch it off or on
  function flash(text, ms) {
    clearTimeout(veilOff);
    veil.classList.add('is-on');
    typeVeil(text);
    veilOff = setTimeout(() => veil.classList.remove('is-on'), ms);
  }
  let taken = false, veilTyping = 0, veilOff = 0;
  function typeVeil(text) {
    clearTimeout(veilTyping);
    if (reduced) { veilLine.textContent = text; return; }
    let i = 0;
    const step = () => { veilLine.textContent = text.slice(0, ++i); if (i < text.length) veilTyping = setTimeout(step, 32); };
    step();
  }
  function take(text) {
    if (plainNow()) return;
    clearTimeout(veilOff);
    taken = true;
    veil.classList.add('is-on');
    typeVeil(text);
  }
  function release() {
    taken = false;
    typeVeil('there you are.');
    veilOff = setTimeout(() => veil.classList.remove('is-on'), reduced ? 900 : 1400);
  }

  /* ---------- glitch: each heading jolts once as it comes on screen ---------- */
  function glitch(el) {
    if (reduced) return;
    el.classList.remove('is-glitching'); void el.offsetWidth; el.classList.add('is-glitching');
  }
  document.addEventListener('animationend', (e) => { if (e.animationName === 'jolt') e.target.classList.remove('is-glitching'); });
  const jolted = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { jolted.unobserve(e.target); setTimeout(() => glitch(e.target), 120); }
  }, { threshold: 0.6 });
  document.querySelectorAll('h2[data-text]').forEach((el) => jolted.observe(el));

  /* ---------- stillness: any input ends a stare ---------- */
  const touch = coarse;
  const PLACES = [['who', '#who', 'at who is watching'], ['receipt', '#receipt', 'at your receipt'], ['keeps', '.diff-sec', 'at what it keeps'], ['mail', '#mail', 'at the email'], ['hero', '.hero', 'at the word you']];
  const placeNow = () => {
    const mid = innerHeight / 2;
    for (const p of PLACES) {
      const r = document.querySelector(p[1]).getBoundingClientRect();
      if (r.top <= mid && r.bottom >= mid) return p;
    }
    return null;
  };
  const where = () => (placeNow() || [, , 'at nothing'])[2];
  // how long each part of the page has actually been in front of you
  const lingered = { hero: 0, who: 0, receipt: 0, keeps: 0, mail: 0 };
  setInterval(() => { if (document.hidden) return; const p = placeNow(); if (p) lingered[p[0]] += 500; }, 500);
  let stares = 0, lastStareLine = 0, lastWhere = 'at the word you', whereAt = 0;
  let stillSaid = 0, lastStillLine = 0; // how far it has spoken into this stare: 0 nothing, 1 stopped, 2 still there, 3 waiting
  let stirred = false; // sitting still before your first input is arriving, not staring
  let tookOver = false; // the full-screen takeover happens once a visit, at most
  const TAKE_AT = 60000, TAKE_AGAIN = 90000;
  // reading a README or typing to me is not idling: the takeover keeps out of the way
  const busyReading = () => document.activeElement === $('#shell-in') || [...document.querySelectorAll('.readme.is-open')].some((r) => { const b = r.getBoundingClientRect(); return b.bottom > innerHeight * 0.2 && b.top < innerHeight * 0.8; });
  function stir() {
    const still = Date.now() - lastMove;
    const first = !stirred; stirred = true;
    if (taken) release();
    if (still > 4000 && (stillSaid || (!first && Date.now() - lastStareLine > 30000))) {
      lastStareLine = Date.now(); stares++;
      const s = secs(still);
      say(stillSaid ? `there you are. ${s} s ${lastWhere}.` : stares === 1 ? `you ${touch ? 'paused' : 'stared'} ${lastWhere} for ${s} s` : stares === 2 ? `again. ${s} s ${lastWhere}.` : `you read slowly. ${s} s ${lastWhere}.`, { heard: true });
    }
    stillSaid = 0;
    // where you are now is where the next stare will have happened
    clearTimeout(whereAt); whereAt = setTimeout(() => { lastWhere = where(); }, 250);
    seen.stare = Math.max(seen.stare, still);
    lastMove = Date.now();
  }
  // during a stare: it says so while it is happening, and the word pulses where your cursor stopped
  setInterval(() => {
    if (document.hidden) return;
    const still = Date.now() - lastMove;
    const movedEver = seen.travel || seen.scroll || seen.keys || seen.clicks; // before that, "you have not moved yet" speaks
    if (still >= 6000 && movedEver && !stillSaid && Date.now() - lastStillLine > 45000) {
      stillSaid = 1; lastStillLine = Date.now();
      say(`you stopped moving ${where()}.`, { heard: true });
    } else if (still >= TAKE_AT && stillSaid < 2 && (stillSaid === 1 || Date.now() - lastStillLine > 45000)) {
      stillSaid = 2; lastStillLine = Date.now();
      say('still there?', { heard: true });
      if (!tookOver && !busyReading()) { tookOver = true; take('still there?'); }
    } else if (still >= TAKE_AGAIN && stillSaid === 2) {
      stillSaid = 3; lastStillLine = Date.now();
      const line = `${secs(still)} s. I can wait longer than you.`;
      say(line, { heard: true });
      if (taken) take(line); // only inside the one takeover; otherwise it stays in the log
    }
    if (still >= 6000 && !reduced && !touch && heroInView && lastX != null && trail) {
      const r = gc.getBoundingClientRect();
      const cx = Math.floor((lastX - r.left) / CW), cy = Math.floor((lastPY - r.top) / CH);
      const reach = Math.min(6, 2 + Math.floor(still / 5000));
      for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach * 2; dx <= reach * 2; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
        trail[y * cols + x] = Math.min(1, trail[y * cols + x] + 0.35 / (1 + (dx * dx) / 4 + dy * dy));
      }
      wake();
    }
  }, 1000);

  /* ---------- the bar tucks away on the way down ---------- */
  const bar = document.querySelector('.bar');
  let scrollNoted = 0;
  addEventListener('scroll', () => {
    const y = scrollY;
    seen.scroll += Math.abs(y - lastY);
    stir();
    if (!reduced) bar.classList.toggle('is-tucked', y > lastY && y > 160);
    lastY = y;
    if (!touch && lastX != null) restOn(cellAt(lastX + scrollX, lastPY + y));
    const pct = Math.round((y / Math.max(1, document.documentElement.scrollHeight - innerHeight)) * 100);
    if (pct >= scrollNoted + 34) { scrollNoted = pct; say(`you scrolled to ${pct}%`); }
  }, { passive: true });

  /* ---------- cursor: travel, stares, and the heat map ---------- */
  const COLS = 88, ROWS = 64; // the paper's full width, 4 px a dot
  const heat = new Float32Array(COLS * ROWS);
  let cell = -1, cellSince = Date.now();
  // close out the cell you were resting on and start the clock on the new one
  const restOn = (c) => { if (c === cell) return; if (cell >= 0) heat[cell] += Date.now() - cellSince; cell = c; cellSince = Date.now(); };
  addEventListener('pointermove', (e) => {
    if (lastX != null) seen.travel += Math.hypot(e.clientX - lastX, e.clientY - lastPY);
    lastX = e.clientX; lastPY = e.clientY;
    stir();
    if (e.pointerType === 'touch') return;
    restOn(cellAt(e.pageX, e.pageY));
  }, { passive: true });
  // capture phase: counted before any button's own handler prints the count
  addEventListener('click', () => { seen.clicks++; }, true);
  addEventListener('keydown', () => { seen.keys++; stir(); });

  /* ---------- fingers: no cursor to follow, so it watches the screen instead ---------- */
  const cellAt = (px, py) => {
    const doc = document.documentElement;
    const cx = Math.min(COLS - 1, Math.max(0, Math.floor((px / doc.scrollWidth) * COLS)));
    const cy = Math.min(ROWS - 1, Math.max(0, Math.floor((py / doc.scrollHeight) * ROWS)));
    return cy * COLS + cx;
  };
  let tx = null, ty = null;
  addEventListener('touchstart', (e) => { const t = e.touches[0]; tx = t.clientX; ty = t.clientY; stir(); }, { passive: true });
  addEventListener('touchmove', (e) => {
    const t = e.touches[0];
    if (tx != null) seen.travel += Math.hypot(t.clientX - tx, t.clientY - ty);
    tx = t.clientX; ty = t.clientY; stir();
  }, { passive: true });
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') heat[cellAt(e.pageX, e.pageY)] += 4000; }, { passive: true });
  if (touch) {
    // every half second, the band of page on screen gets a little more ink
    setInterval(() => {
      if (document.hidden) return;
      const h = document.documentElement.scrollHeight;
      const r0 = Math.floor((scrollY / h) * ROWS), r1 = Math.min(ROWS - 1, Math.floor(((scrollY + innerHeight) / h) * ROWS));
      for (let y = r0; y <= r1; y++) for (let x = 0; x < COLS; x++) {
        const mid = Math.abs(x - COLS / 2) / (COLS / 2);
        heat[y * COLS + x] += 500 / (r1 - r0 + 1) * (1 - mid * 0.7);
      }
    }, 500);
    $('#l-travel').textContent = 'thumb travel';
    $('#l-stare').textContent = 'longest pause';
    $('#r-cap-text').textContent = 'where you lingered';
    $('#heat').setAttribute('aria-label', 'Which parts of this page were on your screen, and where you tapped, printed as a dithered map');
  }
  document.addEventListener('selectionchange', () => {
    const s = String(getSelection()).trim();
    if (s === document.querySelector('.mail').textContent.trim()) return; // it selected that itself
    if (s.length > 3) { clearTimeout(window.__sel); window.__sel = setTimeout(() => { selections++; say(`you selected "${s.slice(0, 28)}${s.length > 28 ? '...' : ''}"`); feedGlyphs(s.slice(0, 60)); }, 700); }
  });

  /* ---------- leaving and coming back: the one glitch ---------- */
  const h1 = $('#hero-h');
  const title = document.title;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); document.title = 'still watching. come back.'; return; }
    document.title = title;
    lastMove = Date.now(); stillSaid = 0;
    if (!hiddenAt) return; // opened in a background tab: nobody left
    const gone = secs(Date.now() - hiddenAt);
    hiddenAt = 0;
    if (gone < 1) return;
    seen.left++;
    say(`you left for ${gone} s. I waited.`, { heard: true });
    const inView = [...document.querySelectorAll('[data-text]')].find((el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
    if (inView) glitch(inView);
  });

  /* ---------- the receipt ---------- */
  const out = (k, v) => { const el = document.querySelector(`[data-k="${k}"]`); if (el) el.textContent = v; };
  const canvas = $('#heat');
  const ctx = canvas.getContext('2d');
  let ink = resolve('--color-thermal-ink');
  // 4x4 ordered dither: a thermal printer has one colour and no greys
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  const keys = [...document.querySelectorAll('.map__keys li')];

  // where each section starts, as a share of the page: the map's bands and its labels
  const marks = () => {
    const h = document.documentElement.scrollHeight;
    return keys.map((li) => {
      const at = (document.querySelector(li.dataset.sec).getBoundingClientRect().top + scrollY) / h;
      li.style.setProperty('--at', `${(at * 100).toFixed(2)}%`);
      return at;
    });
  };

  function drawHeat() {
    const live = heat.slice();
    if (cell >= 0) live[cell] += Date.now() - cellSince;
    // soften so a single resting spot reads as a smudge, not a dot
    const soft = new Float32Array(COLS * ROWS);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      let sum = 0, w = 0;
      // wider than tall: a column of the map is narrower than a row, so the smudge spreads sideways
      for (let dy = -2; dy <= 2; dy++) for (let dx = -6; dx <= 6; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= COLS || yy >= ROWS) continue;
        const k = 1 / (1 + (dx * dx) / 6 + dy * dy);
        sum += live[yy * COLS + xx] * k; w += k;
      }
      soft[y * COLS + x] = sum / w;
    }
    const max = Math.max(1, ...soft);
    ctx.clearRect(0, 0, COLS, ROWS);
    ctx.fillStyle = ink;
    for (const at of marks()) if (at > 0) for (let x = 0; x < COLS; x += 3) ctx.fillRect(x, Math.round(at * ROWS), 1, 1);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const v = Math.log1p(soft[y * COLS + x] / 250) / Math.log1p(max / 250);
      if (v > BAYER[(y % 4) * 4 + (x % 4)]) ctx.fillRect(x, y, 1, 1);
    }
  }

  // the map's bands and labels are there before anything is printed on it
  document.fonts.ready.then(drawHeat);
  let mt;
  addEventListener('resize', () => { clearTimeout(mt); mt = setTimeout(drawHeat, 200); });

  // what the tab is holding about you right now, in bytes: the counts, the map, the log, the word
  const held = () => heat.byteLength + new Blob([JSON.stringify(seen), glyphText, log.textContent]).size;

  let printedAt = '';
  function count() {
    const s = secs(Date.now() - start);
    out('time', dur(s));
    out('scroll', `${Math.round(seen.scroll).toLocaleString()} px`);
    out('travel', `${(seen.travel * 0.000264).toFixed(2)} m`);
    out('clicks', String(seen.clicks));
    out('keys', String(seen.keys));
    out('left', String(seen.left));
    out('stare', `${secs(Math.max(seen.stare, Date.now() - lastMove))} s`);
    $('#r-held').textContent = `${held().toLocaleString()} bytes`;
    drawHeat();
  }
  function printReceipt() {
    printedAt = `printed ${new Date().toLocaleDateString()}  ${clock()}`;
    $('#r-time').textContent = `${printedAt}\nstill counting.`; // two lines in both states: printing never changes its height
    count();
  }

  const paper = $('#paper');
  const reprint = $('#reprint');
  const status = $('#r-status');
  $('#r-time').textContent = 'not printed yet.\nkeep scrolling.';
  const feed = () => {
    if (reduced) return;
    reprint.setAttribute('aria-busy', 'true');
    paper.classList.remove('is-printing'); void paper.offsetWidth; paper.classList.add('is-printing');
  };
  // print only once most of the paper has been in view for a moment, so a fast scroll does not miss it
  let dwell = 0, printed = false;
  const firstPrint = () => {
    io.disconnect(); clearTimeout(dwell);
    printed = true;
    printReceipt(); feed();
    reprint.textContent = 'Print it again';
    status.textContent = 'Receipt printed.';
    say('printing your receipt');
  };
  const need = Math.min(0.6, (innerHeight * 0.7) / Math.max(1, paper.offsetHeight));
  const io = new IntersectionObserver(([e]) => {
    clearTimeout(dwell);
    if (e.intersectionRatio < need) return;
    dwell = setTimeout(firstPrint, 300);
  }, { threshold: [0, need] });

  let reprints = 0;
  // a real printer: the paper feeds out on screen, then the print dialog takes the receipt alone
  let printAsked = 0;
  const toPrinter = () => { printAsked = Date.now(); setTimeout(() => print(), reduced ? 0 : 950); };
  reprint.addEventListener('click', () => {
    if (!printed) { firstPrint(); return toPrinter(); }
    printReceipt();
    reprints++;
    status.textContent = `Receipt reprinted at ${clock()}. Opening the print dialog.`;
    say(reprints === 1 ? 'you wanted a copy to keep' : `copy ${reprints + 1}. you like being counted.`);
    feed();
    toPrinter();
  });
  reprint.hidden = false;
  paper.addEventListener('animationend', () => { paper.classList.remove('is-printing'); reprint.removeAttribute('aria-busy'); });
  io.observe(paper);

  /* ---------- what it keeps: the plus lines are you, live ---------- */
  const live = (k, v) => { const el = document.querySelector(`[data-live="${k}"]`); if (el) el.textContent = v; };
  if (touch) live('where', 'a map of what was on your screen, printed on your receipt');
  function keeps() {
    live('who', `${tz}, ${innerWidth} x ${innerHeight}, ${coarse ? 'a finger' : 'a mouse'}`);
    const stared = stares ? `stared ${stares === 1 ? 'once' : `${stares} times`}` : 'not one stare yet';
    live('how', `${dur(secs(Date.now() - start))} here, ${Math.round(seen.scroll).toLocaleString()} px scrolled, ${stared}`);
  }
  keeps();

  // while you can see them, the receipt and the diff keep counting, once a second
  const inView = new Set();
  const diffSec = $('.diff-sec');
  // counting starts the moment either one comes into view, not up to a second later
  const watching = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return inView.delete(e.target);
    inView.add(e.target);
    if (e.target === diffSec) keeps(); else if (printed) count();
  }));
  watching.observe(paper); watching.observe(diffSec);
  setInterval(() => {
    if (document.hidden) return;
    if (printed && inView.has(paper)) count();
    if (inView.has(diffSec)) keeps();
  }, 1000);

  /* ---------- the ask: it noticed you got here, and says so where you are looking ---------- */
  const close = $('#mail');
  const said = $('#said');
  const addCaret = () => {
    const caret = document.createElement('span');
    caret.className = 'caret'; caret.setAttribute('aria-hidden', 'true');
    $('#caret-slot').append(caret);
  };
  // the line is laid out in full but invisible first, so typing it never pushes the address down
  // the line is laid out in full but invisible before you reach it, so it never pushes the address down
  let here = null;
  function layHere(text) {
    if (here) { here.ghost.textContent = text; here.sr.textContent = text; here.text = text; return; }
    const at = document.createElement('span');
    at.className = 'said__at'; at.setAttribute('aria-hidden', 'true'); at.textContent = clock();
    const line = document.createElement('span');
    line.className = 'said__line'; line.setAttribute('aria-hidden', 'true');
    const ghost = document.createElement('span');
    ghost.className = 'said__ghost'; ghost.textContent = text;
    const typed = document.createElement('span');
    typed.className = 'said__typed';
    line.append(ghost, typed);
    const sr = document.createElement('span');
    sr.className = 'visually-hidden'; sr.textContent = text;
    said.append(at, line, sr);
    here = { ghost, typed, sr, text };
  }
  function typeHere() {
    const { typed, text } = here;
    if (reduced) { typed.textContent = text; return addCaret(); }
    let i = 0;
    const step = () => {
      typed.textContent = text.slice(0, ++i);
      if (i < text.length) setTimeout(step, 14); else setTimeout(addCaret, 260);
    };
    step();
  }
  // every fact this tab actually holds about you right now: counted, not claimed
  const facts = () => countFacts({
    referrer: ref, seen, selections, opened,
    rested: heat.some((v) => v > 0) || cell >= 0,
    lookedAt: Object.values(lingered).some((v) => v >= 1000),
  });
  const closeLine = () => verdict({
    took: secs(Date.now() - start), sinceJump: Date.now() - jumpedAt,
    lingered, opened, left: seen.left, stares, known: facts(),
  });
  // as the line's place scrolls in from below, it is laid out; once the ask is half in view, it types
  const term = $('.term');
  const nearClose = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    nearClose.disconnect();
    layHere(closeLine());
    seenClose.observe(said); // only once it has a size: an empty line counts as fully in view
  }, { rootMargin: '0px 0px 60% 0px' }); // laid out well before it scrolls into sight
  const seenClose = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    seenClose.disconnect(); nearClose.disconnect();
    const line = closeLine();
    layHere(line);
    say(line, { heard: true, banner: false });
    typeHere();
  }, { threshold: 1 });
  nearClose.observe(term);
  // a jump by link is not the same as skipping: it followed the page's own invitation
  // and the line takes its place before the jump lands, so the address does not move under the visitor
  document.querySelectorAll('a[href="#mail"]').forEach((a) => a.addEventListener('click', () => { jumpedAt = Date.now(); if (here && here.typed.textContent) return; layHere(closeLine()); seenClose.observe(said); }));

  /* ---------- a way to reach me that does not need a mail app ---------- */
  const mail = $('.mail');
  const copy = $('#copy');
  const label = copy.textContent;
  copy.hidden = false;
  let copyReset = 0;
  copy.addEventListener('click', async () => {
    const address = (mail.getAttribute('href') || '').replace(/^mailto:/, '') || mail.textContent.trim();
    clearTimeout(copyReset);
    try {
      await navigator.clipboard.writeText(address);
      copy.textContent = 'Copied';
      say('you copied my address. noted.', { heard: 'Address copied. noted.' });
    } catch {
      const range = document.createRange();
      range.selectNodeContents(mail);
      getSelection().removeAllRanges(); getSelection().addRange(range);
      copy.textContent = 'Selected. Copy it';
      say('my clipboard is not mine to touch. I selected it for you.', { heard: 'The address could not be copied, so it is selected for you to copy.' });
    }
    copyReset = setTimeout(() => { copy.textContent = label; }, 3000);
  });

  /* ---------- the two switches: stop watching, and the phosphor ---------- */
  const toggle = $('#watch-toggle');
  const phos = $('#phosphor');
  const keepInURL = () => {
    const q = new URLSearchParams(location.search);
    if (plainNow()) q.set('plain', ''); else q.delete('plain');
    if (root.dataset.phosphor) q.set('phosphor', root.dataset.phosphor); else q.delete('phosphor');
    const qs = q.toString().replace(/=(?=&|$)/g, '');
    history.replaceState(null, '', `${location.pathname}${qs ? `?${qs}` : ''}${location.hash}`);
  };
  const showToggle = () => {
    toggle.textContent = plainNow() ? 'Watch me again' : 'Stop watching';
    toggle.setAttribute('aria-pressed', String(plainNow()));
  };
  // a palette swap must land at once: colour transitions caught mid-swap can stick halfway
  const swap = (fn) => { root.classList.add('swapping'); fn(); requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('swapping'))); };
  // the phone's status bar takes the colour of the banner, in whatever palette is on
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const paintBar = () => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = resolve('--color-paper-2'); c.fillRect(0, 0, 1, 1); const [r, gr, b] = c.getImageData(0, 0, 1, 1).data; themeMeta.content = `rgb(${r}, ${gr}, ${b})`; };
  paintBar();
  const setPlain = (on) => { swap(() => root.classList.toggle('plain', on)); showToggle(); keepInURL(); tick(); paintBar(); };
  showToggle();
  toggle.addEventListener('click', () => {
    if (!plainNow()) {
      say('you asked me to stop. fine.', { heard: 'It stopped watching. The page is now plain.', banner: false });
      if (reduced) return setPlain(true);
      flash("fine. I'll stop looking.", 2100);
      setTimeout(() => setPlain(true), 1900);
    } else {
      setPlain(false);
      say('you came back to be watched.', { heard: 'It is watching again.', banner: false });
      flash('I kept counting anyway.', reduced ? 1200 : 1800);
    }
  });

  const PHOSPHOR = { pink: 'pink. the default. you trust defaults.', green: 'green. you remember terminals.', amber: 'amber. warm light for a cold watcher.', white: 'white. nowhere left to hide.' };
  phos.value = root.dataset.phosphor || 'pink';
  phos.addEventListener('change', () => {
    const v = phos.value;
    swap(() => { if (v === 'pink') delete root.dataset.phosphor; else root.dataset.phosphor = v; });
    readInk(); ink = resolve('--color-thermal-ink');
    wake(); drawHeat(); keepInURL(); paintBar();
    say(PHOSPHOR[v], { banner: false });
  });
  /* ---------- the folders: each one opens its README, typed out in place ---------- */
  // the full text is laid out first (clear, but readable by screen readers), so typing never moves anything
  function typeOver(el, ms = 8) {
    if (reduced || el.dataset.typed) return;
    el.dataset.typed = '1';
    const text = el.textContent;
    el.textContent = '';
    el.classList.add('typing');
    const ghost = document.createElement('span'); ghost.className = 'typing__ghost'; ghost.textContent = text;
    const typed = document.createElement('span'); typed.className = 'typing__typed'; typed.setAttribute('aria-hidden', 'true');
    el.append(ghost, typed);
    let i = 0;
    const step = () => {
      typed.textContent = text.slice(0, ++i);
      if (i < text.length) setTimeout(step, ms); else { el.classList.remove('typing'); el.textContent = text; }
    };
    step();
  }
  document.querySelectorAll('.dir').forEach((btn) => {
    const panel = document.getElementById(btn.getAttribute('aria-controls'));
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      panel.classList.toggle('is-open', open);
      if (open) {
        opened++;
        typeOver(panel.querySelector('.readme__text'));
        say(`you opened ${btn.querySelector('.ls__name').textContent}`);
      }
    });
  });
  /* ---------- ?focus=voice: a link I sent opens on the work that matters to its reader ---------- */
  const focus = focusFolder(location.search, [...document.querySelectorAll('.dir')].map((b) => b.closest('li').id.replace('dir-', '')));
  if (focus) {
    // set directly, not clicked: opening it for you is not you reading it
    document.querySelectorAll('.dir').forEach((btn) => {
      const open = btn.closest('li').id === `dir-${focus.dir}`;
      btn.setAttribute('aria-expanded', String(open));
      document.getElementById(btn.getAttribute('aria-controls')).classList.toggle('is-open', open);
    });
    say(`your link says ${focus.tag}. I opened ${focus.dir}/ for you.`);
  }

  /* ---------- the shell: commands, or a message to send ---------- */
  const shOut = $('#shell-out'), shIn = $('#shell-in');
  const MAIL = 'prakhar224pratap@gmail.com';
  const shHistory = [];
  let shAt = 0, shMessage = '', shTicket = '';
  const hashTicket = () => (location.hash.match(/^#drop=([a-z2-7]{26})$/i) || [])[1] || '';
  let hubLoaded = false;
  const viaHub = (fn) => { hubLoaded = true; return import('./hub.js?v=20261212150434').then(fn); }; // the version stops browsers using a stale copy
  const slow = () => shPrint('my server is slow to answer. it may be waking up...', 'echo');
  const storeKeys = (k) => { try { return window[k].length; } catch { return null; } };
  const audit = () => auditReport({
    entries: [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')],
    pageOrigin: location.origin,
    cookie: document.cookie,
    localKeys: storeKeys('localStorage'),
    sessionKeys: storeKeys('sessionStorage'),
    hubLoaded,
    animating: Boolean(raf),
    serviceWorker: Boolean(navigator.serviceWorker && navigator.serviceWorker.controller),
  });
  const shPrint = (text, cls) => {
    for (const line of String(text).split('\n')) {
      const ln = document.createElement('span');
      ln.textContent = line || ' '; // a block per line; a space keeps an empty line's height
      if (cls) ln.className = cls;
      shOut.append(ln);
    }
    while (shOut.children.length > 18) shOut.firstElementChild.remove();
  };
  const dirKeys = [...document.querySelectorAll('.dir')].map((b) => b.closest('li').id.replace('dir-', ''));
  const readmeOf = (k) => { const r = document.querySelector(`#readme-${k}`); const log = [...r.querySelectorAll('.readme__log li')].map((li) => { const who = li.querySelector('.readme__who').textContent; return `- ${who}: ${li.textContent.replace(who, '').trim()}`; }); return [r.querySelector('.readme__text').textContent.trim(), ...log].join('\n'); };
  const COMMANDS = {
    help: () => 'whoami     who is on the other end\nls         what I work on\ncat <dir>  read one, e.g. cat voice\nsend       leave me a message (or just type a sentence)\ncheck      see if I replied\nwatch      follow your message until I answer (watch off to stop)\nmail       write to me from your mail app instead\ngithub     my code\nplay       race my arcade game, Sunset Apex\nlinkedin   my work history\nyou        what this page knows about you\naudit      check what this page sent and stored\nphosphor   green, amber, white or pink\nreceipt    your receipt\nwake       wake my server and see what it keeps\nknock      see what your browser told it\nstop       stop watching\nclear      clear this',
    whoami: () => 'Prakhar Pratap. software engineer: ERP, voice, integrations, automation, applied AI.',
    ls: () => dirKeys.map((k) => `${k}/`).join('  '),
    cd: (arg) => (arg && !/^(~|\.\.?|\/)\/?$/.test(arg) ? COMMANDS.cat(arg) : 'there is only ~/work here. try ls'),
    cat: (arg) => {
      const k = (arg || '').replace(/^~?\/?(work\/)?/, '').replace(/\/?(README)?$/i, '').toLowerCase();
      if (!k) return 'cat what? try: cat voice';
      return dirKeys.includes(k) ? readmeOf(k) : `cat: ${arg}: no such folder. try ls`;
    },
    mail: () => {
      const body = shMessage ? `&body=${encodeURIComponent(shMessage)}` : '';
      location.href = `mailto:${MAIL}?subject=${encodeURIComponent('Hello from your site')}${body}`;
      return shMessage ? `opening your mail app with your message in it.\n(if nothing opens: ${MAIL})` : `opening your mail app. (if nothing opens: ${MAIL})`;
    },
    github: () => { window.open('https://github.com/prakhar224pratap', '_blank', 'noopener'); return 'github.com/prakhar224pratap'; },
    play: () => { window.open('/sunset-apex/', '_blank', 'noopener'); return 'opening Sunset Apex in a new tab. three laps, one ghost. beat it.'; },
    linkedin: () => { window.open('https://www.linkedin.com/in/prakhar224pratap', '_blank', 'noopener'); return 'linkedin.com/in/prakhar224pratap'; },
    you: () => `${tz}, ${innerWidth} x ${innerHeight}, ${coarse ? 'a finger' : 'a mouse'}, ${dur(secs(Date.now() - start))} here, ${Math.round(seen.scroll).toLocaleString()} px scrolled, ${seen.keys} ${seen.keys === 1 ? 'key' : 'keys'} pressed.\nyou know what I build. this is what I know about you.`,
    phosphor: (arg) => {
      const v = (arg || '').toLowerCase();
      if (!PHOSPHOR[v]) return 'phosphor pink | green | amber | white';
      phos.value = v; phos.dispatchEvent(new Event('change'));
      return PHOSPHOR[v];
    },
    wake: () => viaHub((hub) => hub.wake({ onSlow: slow })),
    knock: () => viaHub((hub) => hub.knock({ onSlow: slow })),
    send: (arg) => {
      const message = arg || shMessage;
      if (!message) return 'type a sentence and press Send, or: send <your message>. it comes straight to me.';
      sendMessage(message);
      return null;
    },
    watch: (arg) => {
      if (/^(off|stop)$/i.test(arg)) { if (!following) return 'not watching anything.'; following.stop(); return null; }
      const ticket = (arg || shTicket || hashTicket()).trim();
      if (!ticket) return 'watch follows a message you sent. type a sentence and press Send first.';
      if (following) return 'already watching for my reply.';
      follow(ticket, shStatus('watching for my reply.'), '');
      return null;
    },
    check: (arg) => {
      const ticket = (arg || shTicket || hashTicket()).trim();
      if (!ticket) return 'check needs your ticket: check <ticket>';
      return viaHub((hub) => hub.check(ticket, { onSlow: slow })).then((r) => {
        if (r.reply) { shRow('prakhar', r.reply); shStatus(REPLY_NOTE); keep.hidden = true; return null; }
        return r.note;
      });
    },
    audit: () => audit(),
    receipt: () => { $('#receipt').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); return 'scrolling up to your receipt.'; },
    stop: () => { setTimeout(() => { if (!plainNow()) toggle.click(); }, 400); return 'fine.'; },
    clear: () => { shOut.textContent = ''; return null; },
    sudo: () => 'nice try. this terminal answers to nobody.',
    exit: () => 'there is no exit. there is stop.',
    hello: () => 'hello. type a sentence and press Send: it comes straight to me.',
    echo: (arg) => arg || '',
    history: () => shHistory.join('\n') || 'nothing yet.',
  };
  Object.assign(COMMANDS, { hi: COMMANDS.hello, hey: COMMANDS.hello, open: COMMANDS.cat, game: COMMANDS.play, race: COMMANDS.play, quit: COMMANDS.exit, kill: COMMANDS.stop, email: COMMANDS.mail, contact: COMMANDS.mail });
  const commandNames = new Set(Object.keys(COMMANDS));

  /* ---------- the conversation: your message, one status line that updates, my reply ---------- */
  const REPLY_NOTE = 'deleted from my server ten minutes after you first see it. copy it if you want to keep it.';
  const keep = $('#shell-keep');
  let following = null;
  const hhmm = () => clock().slice(0, 5);
  function shRow(who, text) {
    const row = document.createElement('span');
    row.className = `msg msg--${who}`;
    const name = document.createElement('span');
    name.className = 'msg__who';
    name.textContent = who;
    const body = document.createElement('span');
    body.className = 'msg__text';
    body.textContent = text;
    row.append(name, body);
    shOut.append(row);
    while (shOut.children.length > 18) shOut.firstElementChild.remove();
  }
  // one muted line under the last message; later news replaces it instead of piling up
  function shStatus(text) {
    const line = document.createElement('span');
    line.className = 'msg__status';
    line.textContent = text;
    shOut.append(line);
    return (next) => { line.textContent = next; };
  }
  function follow(ticket, status, sent) {
    following = { stop: () => {} }; // taken at once, so a second watch does not start another
    viaHub((hub) => {
      following = hub.watch(ticket, {
        onRead: () => status(`${sent}read ${hhmm()}. writing back...`),
        onReply: (text) => { shRow('prakhar', text); status = shStatus(REPLY_NOTE); keep.hidden = true; say('I wrote back.'); },
        onEnd: (why) => {
          following = null;
          const end = {
            unread: `${sent}not read yet. I stopped watching; come back with your link.`,
            read: `${sent}read, not answered yet. come back with your link later.`,
            collected: 'you already read my reply somewhere else.',
            slow: 'my server asks me to slow down. type check in a while.',
            gone: 'this message is no longer on my server.',
            stopped: 'stopped watching. your link still works.',
          }[why];
          if (end) status(end);
        },
      });
    }).catch(() => { following = null; status('could not reach my server. your link still works.'); });
  }
  function sendMessage(text) {
    if (following) following.stop('');
    shRow('you', text);
    const status = shStatus('sending...');
    viaHub((hub) => hub.send(text, { onSlow: () => status('my server is waking up...') })).then((r) => {
      if (r.error) { status(r.error); return; }
      shTicket = r.ticket; shMessage = '';
      history.replaceState(null, '', `#drop=${r.ticket}`); // the address bar is now the way back to my reply
      keep.hidden = false;
      const sent = `sent ${hhmm()}. ${r.notified ? 'my phone buzzed. ' : ''}`;
      status(`${sent}not read yet.`);
      say('now you watch me.');
      follow(r.ticket, status, sent);
    }, () => status('not sent: could not reach my server. try again in a moment.'));
  }
  $('#keep-copy').addEventListener('click', async (e) => {
    const link = `${location.origin}${location.pathname}#drop=${shTicket || hashTicket()}`;
    try { await navigator.clipboard.writeText(link); e.currentTarget.textContent = 'Copied'; }
    catch { e.currentTarget.textContent = 'It is in your address bar'; }
  });
  shIn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (!shHistory.length) return;
      e.preventDefault();
      shAt = Math.max(0, Math.min(shHistory.length, shAt + (e.key === 'ArrowUp' ? -1 : 1)));
      shIn.value = shHistory[shAt] || '';
      return;
    }
  });
  $('#shell-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = shIn.value.trim();
    shIn.value = '';
    if (!raw) return;
    shHistory.push(raw); shAt = shHistory.length;
    const said = classify(raw, commandNames);
    if (said.kind !== 'message') shPrint(`$ ${raw}`, 'echo');
    let reply, pending = said.name;
    if (said.kind === 'command') reply = COMMANDS[said.name](said.arg);
    else if (said.kind === 'probe') reply = probeReply(said); // what a developer types into any terminal: answered, never sent
    else if (said.kind === 'word') reply = wordReply(said);
    else {
      // a sentence: it goes straight to my dead drop (mail stays as the other way)
      shMessage = raw;
      reply = COMMANDS.send(raw);
    }
    if (reply && typeof reply.then === 'function') {
      shPrint(pending === 'check' ? 'checking for my reply...' : 'knocking on my server...', 'echo');
      reply.then((text) => { if (text) shPrint(text); }, () => shPrint('could not reach the server. nothing else on this page needs it.'));
    } else if (reply != null) shPrint(reply);
    say(`you typed "${raw.slice(0, 32)}${raw.length > 32 ? '...' : ''}"`);
  });
  if (hashTicket()) { shPrint('welcome back. type check for my reply.'); keep.hidden = false; }
  /* ---------- the audit button under the diff: the same report the shell prints ---------- */
  const auditRow = $('#audit-row'), auditOut = $('#audit-out');
  auditRow.hidden = false;
  $('#audit-btn').addEventListener('click', () => {
    auditOut.textContent = audit();
    auditOut.hidden = false;
    say('you checked my claims. good.');
  });

  /* ---------- for the engineers: what the page notices about how you read it ---------- */
  const accent = getComputedStyle(root).getPropertyValue('--color-accent').trim();
  console.log(
    `%cyou opened the console. nothing here is minified.%c\n\napp.js       everything you see, plain modules, no build step\nhub.js       not loaded until you ask the shell to talk to my server\naudit        type it in the shell: what this page sent and stored\n\nsource:      github.com/prakhar224pratap/prakhar224pratap.github.io\nthe server:  github.com/prakhar224pratap/vending-machine`,
    `color: ${accent}; font-weight: bold;`, '',
  );
  let toldDevtools = false;
  addEventListener('keydown', (e) => {
    const inspect = e.key === 'F12' || ((e.ctrlKey || e.metaKey) && (e.shiftKey || e.altKey) && /^Key[IJC]$/.test(e.code));
    if (!inspect || toldDevtools) return;
    toldDevtools = true;
    say('opening devtools? nothing is minified. have a look around.');
  });
  document.addEventListener('copy', () => {
    const text = String(getSelection() || '').trim();
    if (!text) return;
    if (text.includes(MAIL)) say('you copied my address by hand. good.');
    else say(`you copied "${text.slice(0, 28)}${text.length > 28 ? '...' : ''}". taking notes. so am I.`);
  });
  addEventListener('beforeprint', () => {
    if (Date.now() - printAsked > 5000) say('printing? you get your receipt, not the page. the rest stays on screen.');
  });

  // "/" anywhere jumps to the prompt, as in a real terminal
  addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || plainNow()) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable) return;
    e.preventDefault();
    shIn.focus({ preventScroll: true });
    shIn.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
  });
})();
