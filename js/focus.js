// Links I send carry ?focus=voice (or erp, ai...) so the page opens on the work that matters
// to that reader. Only these names are honoured; anything else is ignored.
const FOCUS = { erp: 'erp', odoo: 'erp', voice: 'voice', voip: 'voice', telephony: 'voice', integrations: 'integrations', automation: 'automation', ai: 'slm', slm: 'slm', play: 'play', game: 'play', games: 'play' };

export function focusFolder(search, folders) {
  const want = (new URLSearchParams(search).get('focus') || '').toLowerCase().trim();
  const dir = FOCUS[want];
  return dir && folders.includes(dir) ? { tag: want, dir } : null;
}

// ink turns what the page knows into the text the glyph "you" is printed with: items split
// by '/', the words inside one joined by '_' (a space would punch a hole in the letters).
export const ink = (notes) => `${notes.map((n) => String(n).trim().replace(/\s+/g, '_')).join('/')}/`;
