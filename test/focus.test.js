import { test } from 'node:test';
import assert from 'node:assert/strict';
import { focusFolder, ink } from '../js/focus.js';

const folders = ['erp', 'voice', 'integrations', 'automation', 'slm', 'play'];

test('?focus= opens only known folders, by any of their names', () => {
  assert.deepEqual(focusFolder('?focus=voice', folders), { tag: 'voice', dir: 'voice' });
  assert.deepEqual(focusFolder('?plain&focus=AI', folders), { tag: 'ai', dir: 'slm' });
  assert.deepEqual(focusFolder('?focus=odoo', folders), { tag: 'odoo', dir: 'erp' });
  assert.deepEqual(focusFolder('?focus=game', folders), { tag: 'game', dir: 'play' });
  assert.equal(focusFolder('?focus=../etc', folders), null);
  assert.equal(focusFolder('?focus=constructor', folders), null);
  assert.equal(focusFolder('', folders), null);
  assert.equal(focusFolder('?focus=slm', ['erp']), null); // a hidden folder is not opened
});

test('the glyph text keeps items apart without spaces', () => {
  assert.equal(ink(['Asia/Calcutta', '1440x900', 'no referrer', 'mouse']), 'Asia/Calcutta/1440x900/no_referrer/mouse/');
});
