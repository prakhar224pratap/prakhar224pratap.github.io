import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, probeReply, wordReply } from '../js/shell.js';

const commands = new Set(['help', 'ls', 'cat', 'cd', 'send', 'check', 'whoami', 'hello', 'sudo', 'phosphor']);
const kind = (line) => classify(line, commands).kind;

test('commands run, with arguments only where they take them', () => {
  assert.deepEqual(classify('help', commands), { kind: 'command', name: 'help', arg: '' });
  assert.deepEqual(classify('cat voice', commands), { kind: 'command', name: 'cat', arg: 'voice' });
  assert.deepEqual(classify('Help', commands), { kind: 'command', name: 'help', arg: '' });
  assert.equal(kind('ls -la'), 'command');
  assert.equal(kind('send hi there'), 'command');
});

test('what developers type into any terminal is never sent as a message', () => {
  for (const line of ['pwd', 'uname -a', 'git status', 'rm -rf /', 'curl example.com', 'cd..']) {
    assert.equal(kind(line), 'probe', line);
  }
  assert.match(probeReply(classify('pwd', commands)), /^pwd: not a real shell/);
});

test('a command given words it does not take is not run', () => {
  assert.equal(kind('whoami are you'), 'probe'); // whoami is also a Unix word
  assert.equal(kind('hello there friend'), 'message');
});

test('one word is not a message, a sentence is', () => {
  assert.equal(kind('thanks'), 'word');
  assert.equal(wordReply(classify('thanks', commands)), 'one word is not much of a message. type a sentence, or: send thanks');
  assert.equal(kind('namaste aap kaise hain'), 'message');
  assert.equal(kind('who are you'), 'message');
  assert.equal(kind('make me a site'), 'message');
});

test('watch takes a ticket or off', () => {
  const withWatch = new Set([...commands, 'watch']);
  assert.deepEqual(classify('watch off', withWatch), { kind: 'command', name: 'watch', arg: 'off' });
  assert.deepEqual(classify('watch', withWatch), { kind: 'command', name: 'watch', arg: '' });
});
