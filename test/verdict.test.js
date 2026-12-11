import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countFacts, verdict } from '../js/verdict.js';
import { dur } from '../js/format.js';

const none = { scroll: 0, travel: 0, clicks: 0, keys: 0, left: 0, stare: 0 };
const base = { took: 120, sinceJump: Infinity, lingered: {}, opened: 0, left: 0, stares: 0, known: 9 };

test('durations read like a terminal', () => {
  assert.equal(dur(0), '0 s');
  assert.equal(dur(75), '1 min 15 s');
  assert.equal(dur(3725), '1 h 2 min');
});

test('a visitor who landed on the contact section is not told they know my work', () => {
  const line = verdict({ ...base, took: 0 });
  assert.match(line, /^0 s\. you came straight here\./);
  assert.match(line, /you have not looked at what I build yet/);
  assert.doesNotMatch(line, /you know what I build/);
});

test('following the page\'s own link is noticed, not called skipping', () => {
  assert.match(verdict({ ...base, sinceJump: 1000 }), /you came straight here\. it noticed\./);
});

test('reading everything, including the work, earns the full line', () => {
  const line = verdict({ ...base, lingered: { who: 5000, receipt: 2000, keeps: 2000 }, left: 1, stares: 2, known: 14 });
  assert.equal(line, '2 min 0 s. you read all of it. you left once and came back. stared 2 times. you know what I build. I know 14 things about you. say something.');
});

test('opening a folder counts as seeing the work', () => {
  assert.match(verdict({ ...base, opened: 1 }), /you know what I build/);
});

test('skipping the receipt or the diff is named', () => {
  assert.match(verdict({ ...base, lingered: { receipt: 2000 } }), /you never looked at what it keeps\./);
  assert.match(verdict({ ...base, lingered: { keeps: 2000 } }), /you never looked at your receipt\./);
  assert.match(verdict({ ...base }), /you skipped to the end\./);
});

test('facts are counted, never claimed', () => {
  assert.equal(countFacts({ referrer: '', seen: none, selections: 0, opened: 0, rested: false, lookedAt: false }), 7);
  const busy = { scroll: 900, travel: 12, clicks: 2, keys: 5, left: 1, stare: 4000 };
  assert.equal(countFacts({ referrer: 'linkedin.com', seen: busy, selections: 1, opened: 2, rested: true, lookedAt: true }), 18);
});
