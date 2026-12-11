// The closing line: what the page says about your visit as you reach the contact section.
import { dur, times } from './format.js?v=20261212023431';

// The six facts every visit gives away (zone, window, pixel ratio, hand, language, arrival)
// plus the time spent here.
const ALWAYS = 7;

// countFacts counts what this tab really holds about you, one per fact. Nothing is claimed
// that was not observed.
export function countFacts({ referrer, seen, selections, opened, rested, lookedAt }) {
  const observed = [referrer, seen.scroll, seen.travel, seen.clicks, seen.keys, seen.left, seen.stare, selections, opened];
  return ALWAYS + observed.filter(Boolean).length + (rested ? 1 : 0) + (lookedAt ? 1 : 0);
}

// verdict builds the line. lingered holds milliseconds each part of the page sat mid-screen.
export function verdict({ took, sinceJump, lingered, opened, left, stares, known }) {
  const read = (k) => (lingered[k] || 0) >= 1000;
  const sawWork = (lingered.who || 0) >= 3000 || opened > 0;
  let line;
  if (took < 3) line = 'you came straight here.';
  else if (sinceJump < 4000) line = 'you came straight here. it noticed.';
  else if (read('receipt') && read('keeps')) line = 'you read all of it.';
  else if (!read('receipt') && !read('keeps')) line = 'you skipped to the end.';
  else line = read('receipt') ? 'you never looked at what it keeps.' : 'you never looked at your receipt.';
  const bits = [`${dur(took)}.`, line];
  if (left) bits.push(`you left ${times(left)} and came back.`);
  if (stares) bits.push(`stared ${times(stares)}.`);
  bits.push(sawWork
    ? `you know what I build. I know ${known} things about you. say something.`
    : `I know ${known} things about you. you have not looked at what I build yet. it is just above. or say something.`);
  return bits.join(' ');
}
