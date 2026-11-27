import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { QUESTIONS, CATEGORIES, DIFFICULTIES } from '../questions.js';
import {
  MISSIONS,
  selectQuestions,
  calcPoints,
  normalizeState,
  getDayKey,
  getStreakReward,
  evaluateLoginStreak,
  claimLoginStreak,
  doubleLoginStreakReward,
  repairLoginStreak,
  syncDailyMissions,
  isThemeAvailable,
  activateThemeTrial,
  parseChallengeScore,
  buildShareUrl
} from '../app.js';
import {
  HEADER_AD_CREATIVES,
  HEADER_AD_INTERVAL_MS,
  HEADER_AD_SMARTLINK,
  HEADER_SMARTLINK_COOLDOWN_MS,
  canOpenHeaderSmartlink,
  markHeaderSmartlinkOpened,
  REWARDED_AD_COOLDOWN_MS,
  canShowRewardedAd,
  markRewardedAdValued,
  MONETAG_ZONE,
  getNextAdIndex,
  completedMonetagReward,
  showMonetagRewarded
} from '../ads.js';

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

test('completedMonetagReward strictly validates completion signals', () => {
  assert.equal(HEADER_AD_CREATIVES.length, 4);
  assert.equal(HEADER_AD_INTERVAL_MS, 8000);
  assert.equal(getNextAdIndex(3, 4), 0);

  assert.equal(completedMonetagReward(true), false);
  assert.equal(completedMonetagReward({ completed: true }), false);
  assert.equal(completedMonetagReward({ reward_event_type: 'valued' }), true);

  assert.equal(completedMonetagReward(false), false);
  assert.equal(completedMonetagReward(undefined), false);
  assert.equal(completedMonetagReward(null), false);
  assert.equal(completedMonetagReward(0), false);
  assert.equal(completedMonetagReward(''), false);
  assert.equal(completedMonetagReward({ completed: false }), false);
  assert.equal(completedMonetagReward({ reward_event_type: 'closed' }), false);
});

test('partner link is capped to one open per minute per app session', () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  };
  assert.equal(HEADER_SMARTLINK_COOLDOWN_MS, 60_000);
  assert.equal(canOpenHeaderSmartlink(100_000, storage), true);
  markHeaderSmartlinkOpened(100_000, storage);
  assert.equal(canOpenHeaderSmartlink(159_999, storage), false);
  assert.equal(canOpenHeaderSmartlink(160_000, storage), true);
});

test('valued rewarded ads have a one-minute session frequency cap', () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  };
  assert.equal(REWARDED_AD_COOLDOWN_MS, 60_000);
  assert.equal(canShowRewardedAd(100_000, storage), true);
  markRewardedAdValued(100_000, storage);
  assert.equal(canShowRewardedAd(159_999, storage), false);
  assert.equal(canShowRewardedAd(160_000, storage), true);
});

test('showMonetagRewarded enforces strict completion gating and never throws', async () => {
  const prevWindow = globalThis.window;
  try {
    globalThis.window = {
      show_12360467: async () => ({ reward_event_type: 'valued' })
    };
    let res = await showMonetagRewarded({ requestVar: 'test_ok' });
    assert.equal(res.completed, true);
    assert.equal(completedMonetagReward(res), true);

    globalThis.window.show_12360467 = async () => true;
    res = await showMonetagRewarded();
    assert.equal(res.completed, false);

    globalThis.window.show_12360467 = async () => ({ completed: true });
    res = await showMonetagRewarded();
    assert.equal(res.completed, false);

    // Falsy / closed / undefined must NEVER coerce to valued
    for (const badVal of [undefined, false, null, { reward_event_type: 'closed' }, { completed: false }, { completed: true }]) {
      globalThis.window.show_12360467 = async () => badVal;
      res = await showMonetagRewarded();
      assert.equal(res.completed, false);
      assert.equal(completedMonetagReward(res), false);
    }

    // Rejection / error resolves cleanly with completed: false
    globalThis.window.show_12360467 = async () => { throw new Error('ad aborted'); };
    res = await showMonetagRewarded();
    assert.equal(res.completed, false);
    assert.equal(res.reward_event_type, 'error');
  } finally {
    globalThis.window = prevWindow;
  }
});

test('R2 config, async Monetag SDK, cross-promo URLs, and R3 zero-popup/alert guardrails in source', () => {
  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
  const appCode = fs.readFileSync(path.resolve('app.js'), 'utf8');
  const adsCode = fs.readFileSync(path.resolve('ads.js'), 'utf8');

  assert.ok(html.includes('<meta name="monetag" content="4c82b2bde24b3d6a6930e54f5bb74228">'));
  assert.match(html, /<script[^>]*\basync\b[^>]*src="\/\/libtl\.com\/sdk\.js"[^>]*data-zone="12360467"[^>]*data-sdk="show_12360467"/);
  assert.ok(html.includes('telegram-web-app.js'));
  assert.ok(html.includes('id="fixed-header-ad-bar"'));
  assert.ok(html.includes('https://t.me/OrbitMergeAjayBot?startapp=from_quiz'));
  assert.ok(html.includes('https://t.me/ApexSerpent3DRoyaleBot?startapp=from_quiz'));

  assert.equal(MONETAG_ZONE, '12360467');
  assert.equal(HEADER_AD_SMARTLINK, 'https://www.profitablecpmrate.com/fptf61s1k?key=c6c4c05ef1c8dfb208da70557431b997');

  // Zero alert/confirm/prompt across source
  for (const src of [html, appCode, adsCode]) {
    assert.equal(/\b(?:alert|confirm|prompt)\s*\(/.test(src), false);
  }

  // triggerHeaderSmartlink may only be referenced inside headerBar click/keydown listeners in app.js
  const smartlinkMatches = appCode.match(/triggerHeaderSmartlink\s*\(/g) || [];
  assert.equal(smartlinkMatches.length, 2);
});

test('normalizeState migrates legacy v1 localStorage payloads safely', () => {
  const legacy = {
    best: 520,
    games: 4,
    totalCorrect: 18,
    bestStreak: 6,
    missionIdx: 5,
    hints: 3,
    times: 1,
    lastDailyTs: 123456,
    shareBonusClaimed: true,
    muted: true
  };
  const s = normalizeState(legacy);
  assert.equal(s.best, 520);
  assert.equal(s.games, 4);
  assert.equal(s.hints, 3);
  assert.equal(s.shareBonusClaimed, true);
  assert.equal(s.muted, true);
  assert.equal(s.lastDaily2xTs, 0);
  assert.equal(s.loginStreak.count, 0);
  assert.deepEqual(s.dailyMissions.claimedIds, []);
  assert.equal(s.themes.active, 'classic');
});

test('7-day login streak ladder supports claim, 2x boost, and missed-day ad repair', () => {
  const s = normalizeState(null);
  const d1 = '2026-11-20';
  const r1 = claimLoginStreak(s, d1);
  assert.equal(r1.claimed, true);
  assert.equal(r1.day, 1);
  assert.equal(s.hints, 3); // started with 2 + 1

  // Same-day duplicate claim blocked; 2x boost allowed once
  assert.equal(claimLoginStreak(s, d1).claimed, false);
  assert.equal(evaluateLoginStreak(s, d1).canBoostToday, true);
  assert.equal(doubleLoginStreakReward(s, d1).doubled, true);
  assert.equal(s.hints, 4);
  assert.equal(doubleLoginStreakReward(s, d1).doubled, false);

  // Consecutive day 2
  const d2 = '2026-11-21';
  const r2 = claimLoginStreak(s, d2);
  assert.equal(r2.claimed, true);
  assert.equal(r2.day, 2);
  assert.equal(s.loginStreak.count, 2);

  // Missed day 3 -> check on 2026-11-23
  const d4 = '2026-11-23';
  const evalMissed = evaluateLoginStreak(s, d4);
  assert.equal(evalMissed.canRepair, true);
  assert.equal(evalMissed.brokenCount, 2);

  const repaired = repairLoginStreak(s, d4);
  assert.equal(repaired.repaired, true);
  assert.equal(repaired.restoredCount, 2);
  const r3 = claimLoginStreak(s, d4);
  assert.equal(r3.claimed, true);
  assert.equal(r3.day, 3);
  assert.equal(getStreakReward(7).theme, 'gold_trophy');
});

test('daily missions reset per day and award boosters once per mission', () => {
  const s = normalizeState(null);
  const day1 = getDayKey(Date.UTC(2026, 10, 20));
  const info1 = syncDailyMissions(s, day1);
  assert.equal(info1.completedCount, 0);

  s.dailyMissions.games = 1;
  s.dailyMissions.correct = 5;
  s.dailyMissions.bestScore = 320;
  const info2 = syncDailyMissions(s, day1);
  assert.equal(info2.completedCount, 3);
  assert.equal(s.hints, 4); // +1 (play) +1 (score)
  assert.equal(s.times, 4); // +1 (correct) +1 (score)

  // Calling again same day does not re-award
  syncDailyMissions(s, day1);
  assert.equal(s.hints, 4);

  // Next day resets daily missions
  const day2 = getDayKey(Date.UTC(2026, 10, 21));
  const infoNext = syncDailyMissions(s, day2);
  assert.equal(infoNext.completedCount, 0);
  assert.equal(infoNext.daily.games, 0);
});

test('pitch themes unlock on milestones and support 24h ad trials with expiry', () => {
  const s = normalizeState(null);
  const now = Date.UTC(2026, 10, 20, 12, 0, 0);
  assert.equal(isThemeAvailable(s, 'classic', now).available, true);
  assert.equal(isThemeAvailable(s, 'emerald_pitch', now).available, false);

  activateThemeTrial(s, 'emerald_pitch', now, 24 * 60 * 60 * 1000);
  assert.equal(isThemeAvailable(s, 'emerald_pitch', now + 1000).trialActive, true);
  assert.equal(isThemeAvailable(s, 'emerald_pitch', now + 25 * 60 * 60 * 1000).available, false);

  s.games = 3;
  assert.equal(isThemeAvailable(s, 'emerald_pitch', now + 25 * 60 * 60 * 1000).unlocked, true);
});

test('parseChallengeScore ignores cross-promo params and buildShareUrl formats bot deep link', () => {
  assert.equal(parseChallengeScore('beat_450'), 450);
  assert.equal(parseChallengeScore('450'), 450);
  assert.equal(parseChallengeScore('from_serpent3d'), 0);
  assert.equal(parseChallengeScore('from_quiz'), 0);
  assert.equal(parseChallengeScore('from_orbit'), 0);
  assert.equal(parseChallengeScore(''), 0);
  assert.equal(parseChallengeScore('1000000000000000000000000'), 0);
  assert.equal(parseChallengeScore(1e24), 0);
  assert.equal(parseChallengeScore('beat_99999999999999999999'), 0);
  assert.equal(buildShareUrl(375), 'https://t.me/ApexFootballQuizAjayBot?startapp=beat_375');
  assert.equal(buildShareUrl(50), 'https://t.me/ApexFootballQuizAjayBot?startapp=beat_200');
});

test('normalizeState rejects null/empty/boolean/negative/float values and clamps missionIdx', () => {
  const bad = normalizeState({
    best: -50,
    games: -3,
    totalCorrect: NaN,
    bestStreak: Infinity,
    missionIdx: -1,
    hints: null,
    times: '',
    lastDailyTs: false,
    lastDaily2xTs: true,
    loginStreak: { count: -5, brokenCount: -2 },
    dailyMissions: { games: -1, correct: 'abc', bestScore: 12.9 }
  });
  assert.equal(bad.best, 0);
  assert.equal(bad.games, 0);
  assert.equal(bad.totalCorrect, 0);
  assert.equal(bad.bestStreak, 0);
  assert.equal(bad.missionIdx, 0);
  assert.equal(bad.hints, 2);
  assert.equal(bad.times, 2);
  assert.equal(bad.lastDailyTs, 0);
  assert.equal(bad.lastDaily2xTs, 0);
  assert.equal(bad.loginStreak.count, 0);
  assert.equal(bad.loginStreak.brokenCount, 0);
  assert.equal(bad.dailyMissions.games, 0);
  assert.equal(bad.dailyMissions.correct, 0);
  assert.equal(bad.dailyMissions.bestScore, 12);
  assert.equal(MISSIONS[bad.missionIdx].check(bad), false);

  const floatAndMax = normalizeState({ missionIdx: 1.5, hints: -10, times: true });
  assert.equal(floatAndMax.missionIdx, 1);
  assert.equal(floatAndMax.hints, 0);
  assert.equal(floatAndMax.times, 2);

  const over = normalizeState({ missionIdx: 999 });
  assert.equal(over.missionIdx, MISSIONS.length);
});
