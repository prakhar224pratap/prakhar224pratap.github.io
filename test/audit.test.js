import { test } from 'node:test';
import assert from 'node:assert/strict';
import { auditReport } from '../js/audit.js';

const page = 'https://prakhar224pratap.github.io';
const own = [
  { name: `${page}/`, initiatorType: 'navigation', transferSize: 6000, encodedBodySize: 5800 },
  { name: `${page}/style.css?v=1`, initiatorType: 'link', transferSize: 0, encodedBodySize: 9000 },
  { name: `${page}/app.js?v=1`, initiatorType: 'script', transferSize: 14000, encodedBodySize: 13800 },
];
const quiet = { pageOrigin: page, cookie: '', localKeys: 0, sessionKeys: 0, hubLoaded: false, animating: false, serviceWorker: false };

test('a quiet visit: one origin, nothing third-party, nothing stored', () => {
  const out = auditReport({ ...quiet, entries: own });
  assert.match(out, /origins contacted\s+1 \(prakhar224pratap\.github\.io\)/);
  assert.match(out, /third-party scripts\s+0/);
  assert.match(out, /transferred\s+19\.5 KB in 3 files, 1 from your cache/);
  assert.match(out, /cookies\s+none/);
  assert.match(out, /local storage\s+none/);
  assert.match(out, /hub\.js loaded\s+no/);
});

test('after the shell talks to my server, the audit says so', () => {
  const out = auditReport({ ...quiet, hubLoaded: true, entries: [...own,
    { name: `${page}/hub.js?v=1`, initiatorType: 'script', transferSize: 2000, encodedBodySize: 1900 },
    { name: 'https://prakhar.alwaysdata.net/portfolio/wake', initiatorType: 'fetch', transferSize: 0, encodedBodySize: 0 }] });
  assert.match(out, /origins contacted\s+2 \(prakhar224pratap\.github\.io, prakhar\.alwaysdata\.net\)/);
  assert.match(out, /third-party scripts\s+0/);
  assert.match(out, /hub\.js loaded\s+yes/);
});

test('a third-party script would be counted, and blocked storage is reported as blocked', () => {
  const out = auditReport({ ...quiet, localKeys: null, cookie: 'a=1; b=2', entries: [...own,
    { name: 'https://cdn.example.com/tracker.js', initiatorType: 'script', transferSize: 500, encodedBodySize: 480 }] });
  assert.match(out, /third-party scripts\s+1/);
  assert.match(out, /cookies\s+2 visible here, none set by this page/);
  assert.match(out, /local storage\s+blocked/);
});

test('a key left by another page on the same origin is counted, not claimed', () => {
  const out = auditReport({ ...quiet, localKeys: 1, sessionKeys: 2, entries: own });
  assert.match(out, /local storage\s+1 key here, none written by this page/);
  assert.match(out, /session storage\s+2 keys here/);
});
