// Small formatters the page uses everywhere. Pure, so they can be tested in Node.
export const pad = (n) => String(n).padStart(2, '0');
export const clock = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
export const secs = (ms) => Math.round(ms / 1000);
export const dur = (s) => (s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${Math.floor(s / 3600)} h ${Math.floor(s / 60) % 60} min`);
export const times = (n) => (n === 1 ? 'once' : `${n} times`);
