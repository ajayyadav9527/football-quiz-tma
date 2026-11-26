import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { QUESTIONS, CATEGORIES, DIFFICULTIES } from '../questions.js';
import { selectQuestions, calcPoints } from '../app.js';
import { HEADER_AD_CREATIVES, HEADER_AD_INTERVAL_MS, getNextAdIndex, completedMonetagReward } from '../ads.js';

test('quiz question bank has valid structure across all categories', () => {
  assert.ok(QUESTIONS.length >= 40);
  for (const q of QUESTIONS) {
    assert.ok(CATEGORIES.some((c) => c.id === q.cat));
    assert.ok(DIFFICULTIES.some((d) => d.id === q.diff));
    assert.equal(q.opts.length, 4);
    assert.ok(q.ans >= 0 && q.ans < 4);
    assert.ok(q.q.length > 10);
  }
});

test('selectQuestions returns requested count and respects category filter', () => {
  const mixed = selectQuestions('all', 'all', 10);
  assert.equal(mixed.length, 10);
  const wc = selectQuestions('worldcup', 'all', 5);
  assert.equal(wc.length, 5);
  assert.ok(wc.every((q) => q.cat === 'worldcup'));
});

test('calcPoints rewards speed, streak, and difficulty multiplier', () => {
  assert.equal(calcPoints(10, 1, 1), 175);
  assert.equal(calcPoints(10, 3, 1.5), 338);
});

test('header ad creatives and Monetag reward helpers behave properly', () => {
  assert.equal(HEADER_AD_CREATIVES.length, 4);
  assert.equal(HEADER_AD_INTERVAL_MS, 8000);
  assert.equal(getNextAdIndex(3, 4), 0);
  assert.equal(completedMonetagReward({ reward_event_type: 'valued' }), true);
  assert.equal(completedMonetagReward({ reward_event_type: 'closed' }), false);
});

test('index.html includes Monetag meta, SDK, Adsterra header bar, and Telegram WebApp SDK', () => {
  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
  assert.ok(html.includes('name="monetag"'));
  assert.ok(html.includes('libtl.com/sdk.js'));
  assert.ok(html.includes('telegram-web-app.js'));
  assert.ok(html.includes('id="fixed-header-ad-bar"'));
});
