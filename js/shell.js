// How the message box reads what you type: a command, a probe, one word, or a message to me.

// The first words people try in any terminal. A line starting with one is a probe, never a
// message. Everyday English words (who, find, make, open...) are left out on purpose.
export const UNIX = /^(pwd|ls|ll|la|cd|cat|rm|mv|cp|mkdir|rmdir|chmod|chown|sudo|su|uname|whoami|ps|htop|killall|df|du|uptime|ping|curl|wget|ssh|scp|git|npm|npx|node|python|python3|pip|vi|vim|nano|emacs|grep|whereis|ifconfig|ip|netstat|apt|apt-get|brew|yum|dnf|docker|kubectl|systemctl|shutdown|reboot|cd\.\.)$/i;

// Commands that read the rest of the line; any other command must stand alone.
const TAKES_ARGS = /^(cat|open|cd|ls|phosphor|echo|sudo|kill|send|check|watch)$/i;

// classify says what a line is. commands is the set of command names the shell knows.
export function classify(raw, commands) {
  const line = raw.trim();
  const [name = '', ...rest] = line.split(/\s+/);
  const arg = rest.join(' ');
  const key = name.toLowerCase();
  if (commands.has(key) && (TAKES_ARGS.test(name) || rest.length === 0)) return { kind: 'command', name: key, arg };
  if (UNIX.test(name)) return { kind: 'probe', name, line };
  if (rest.length === 0) return { kind: 'word', name, line };
  return { kind: 'message', line };
}

export const probeReply = ({ name, line }) => `${name}: not a real shell. to send that to me, type a sentence, or: send ${line}`;
export const wordReply = ({ line }) => `one word is not much of a message. type a sentence, or: send ${line}`;
