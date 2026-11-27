import { CATEGORIES, DIFFICULTIES, QUESTIONS } from './questions.js';
import {
  HEADER_AD_INTERVAL_MS,
  getNextAdIndex,
  showMonetagRewarded,
  completedMonetagReward,
  triggerHeaderSmartlink
} from './ads.js';

const STORAGE_KEY = 'apex_football_quiz_v1';
const CIRCUMFERENCE = 2 * Math.PI * 20; // r=20 -> 125.66
const DAY_MS = 24 * 60 * 60 * 1000;

export const MISSIONS = [
  { id: 1, title: 'Mission 1: Score 200 Points', target: 200, check: (s) => s.best >= 200, prog: (s) => `${Math.min(200, s.best)} / 200`, reward: '+1 Hint' },
  { id: 2, title: 'Mission 2: 3-Answer Streak', target: 3, check: (s) => s.bestStreak >= 3, prog: (s) => `${Math.min(3, s.bestStreak)} / 3`, reward: '+1 Extra Time' },
  { id: 3, title: 'Mission 3: Answer 5 Correctly', target: 5, check: (s) => s.totalCorrect >= 5, prog: (s) => `${Math.min(5, s.totalCorrect)} / 5`, reward: '+1 Hint' },
  { id: 4, title: 'Mission 4: Play 2 Matches', target: 2, check: (s) => s.games >= 2, prog: (s) => `${Math.min(2, s.games)} / 2`, reward: '+1 Extra Time' },
  { id: 5, title: 'Mission 5: Score 600+ Points', target: 600, check: (s) => s.best >= 600, prog: (s) => `${Math.min(600, s.best)} / 600`, reward: 'Golden Trophy' }
];

export const LOGIN_STREAK_REWARDS = [
  { day: 1, hints: 1, times: 0, label: '+1🔍' },
  { day: 2, hints: 0, times: 1, label: '+1⏱️' },
  { day: 3, hints: 1, times: 1, label: '+1🔍+1⏱️' },
  { day: 4, hints: 2, times: 0, label: '+2🔍' },
  { day: 5, hints: 0, times: 2, label: '+2⏱️' },
  { day: 6, hints: 2, times: 1, label: '+2🔍+1⏱️' },
  { day: 7, hints: 3, times: 3, theme: 'gold_trophy', label: '+3🔍+3⏱️' }
];

export const DAILY_MISSIONS = [
  { id: 'dm_play', title: 'Daily: Play 1 Match', target: 1, metric: 'games', reward: { hints: 1, times: 0 }, label: '+1 Hint' },
  { id: 'dm_correct', title: 'Daily: 5 Correct Answers', target: 5, metric: 'correct', reward: { hints: 0, times: 1 }, label: '+1 Extra Time' },
  { id: 'dm_score', title: 'Daily: Score 300+ Points', target: 300, metric: 'bestScore', reward: { hints: 1, times: 1 }, label: '+1 Hint & +1 Time' }
];

export const THEMES = [
  { id: 'classic', name: 'Neon Stadium', icon: '🏟️', unlockDesc: 'Default', checkUnlock: () => true },
  { id: 'emerald_pitch', name: 'Champions Turf', icon: '🌿', unlockDesc: 'Play 3 matches', checkUnlock: (s) => s.games >= 3 },
  { id: 'gold_trophy', name: 'Golden Ballon', icon: '🏆', unlockDesc: 'Score 600+ or Day 7', checkUnlock: (s) => s.best >= 600 || (s.loginStreak?.count || 0) >= 7 },
  { id: 'crimson_derby', name: 'Derby Crimson', icon: '🔥', unlockDesc: '15+ correct answers', checkUnlock: (s) => s.totalCorrect >= 15 }
];

export function getDayKey(ts = Date.now()) {
  return new Date(ts).toISOString().slice(0, 10);
}
export const getLocalDateKey = getDayKey;

export function diffDays(dayA, dayB) {
  if (!dayA || !dayB) return 999;
  const msA = Date.parse(`${dayA}T00:00:00Z`);
  const msB = Date.parse(`${dayB}T00:00:00Z`);
  if (!Number.isFinite(msA) || !Number.isFinite(msB)) return 999;
  return Math.round((msB - msA) / DAY_MS);
}

export function shiftDayKey(dayKey, deltaDays) {
  const ms = Date.parse(`${dayKey}T00:00:00Z`);
  if (!Number.isFinite(ms)) return getDayKey();
  return getDayKey(ms + deltaDays * DAY_MS);
}

function toNonNegInt(val, fallback = 0) {
  if (typeof val !== 'number' && (typeof val !== 'string' || val.trim() === '')) {
    return fallback;
  }
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.floor(num));
}

export function normalizeState(raw) {
  const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
  const ls = (src.loginStreak && typeof src.loginStreak === 'object' && !Array.isArray(src.loginStreak)) ? src.loginStreak : {};
  const dm = (src.dailyMissions && typeof src.dailyMissions === 'object' && !Array.isArray(src.dailyMissions)) ? src.dailyMissions : {};
  const th = (src.themes && typeof src.themes === 'object' && !Array.isArray(src.themes)) ? src.themes : {};
  const validThemeIds = new Set(THEMES.map((t) => t.id));
  const unlocked = Array.isArray(th.unlocked)
    ? Array.from(new Set(['classic', ...th.unlocked.filter((id) => validThemeIds.has(id))]))
    : ['classic'];
  const trials = {};
  if (th.trials && typeof th.trials === 'object' && !Array.isArray(th.trials)) {
    for (const [k, v] of Object.entries(th.trials)) {
      if (validThemeIds.has(k)) {
        const exp = toNonNegInt(v, 0);
        if (exp > 0) trials[k] = exp;
      }
    }
  }
  return {
    best: toNonNegInt(src.best, 0),
    games: toNonNegInt(src.games, 0),
    totalCorrect: toNonNegInt(src.totalCorrect, 0),
    bestStreak: toNonNegInt(src.bestStreak, 0),
    missionIdx: Math.min(MISSIONS.length, toNonNegInt(src.missionIdx, 0)),
    hints: toNonNegInt(src.hints, 2),
    times: toNonNegInt(src.times, 2),
    lastDailyTs: toNonNegInt(src.lastDailyTs, 0),
    lastDaily2xTs: toNonNegInt(src.lastDaily2xTs, 0),
    shareBonusClaimed: Boolean(src.shareBonusClaimed),
    muted: Boolean(src.muted),
    loginStreak: {
      count: toNonNegInt(ls.count, 0),
      lastClaimDay: typeof ls.lastClaimDay === 'string' ? ls.lastClaimDay : '',
      lastDoubleDay: typeof ls.lastDoubleDay === 'string' ? ls.lastDoubleDay : '',
      brokenCount: toNonNegInt(ls.brokenCount, 0)
    },
    dailyMissions: {
      date: typeof dm.date === 'string' ? dm.date : '',
      games: toNonNegInt(dm.games, 0),
      correct: toNonNegInt(dm.correct, 0),
      bestScore: toNonNegInt(dm.bestScore, 0),
      bestStreak: toNonNegInt(dm.bestStreak, 0),
      claimedIds: Array.isArray(dm.claimedIds) ? dm.claimedIds.filter((id) => typeof id === 'string') : []
    },
    themes: {
      active: typeof th.active === 'string' && validThemeIds.has(th.active) ? th.active : 'classic',
      unlocked,
      trials
    }
  };
}

export function getStreakReward(day) {
  const idx = ((Math.max(1, Math.floor(day)) - 1) % LOGIN_STREAK_REWARDS.length);
  return LOGIN_STREAK_REWARDS[idx];
}

export function evaluateLoginStreak(stateObj, todayKey = getDayKey()) {
  const ls = stateObj?.loginStreak || { count: 0, lastClaimDay: '', lastDoubleDay: '', brokenCount: 0 };
  if (!ls.lastClaimDay) {
    const canRepair = (ls.brokenCount || 0) >= 1;
    return {
      canClaim: true,
      claimedToday: false,
      nextDay: 1,
      currentCount: 0,
      canRepair,
      brokenCount: ls.brokenCount || 0,
      canBoostToday: false
    };
  }
  const delta = diffDays(ls.lastClaimDay, todayKey);
  if (delta <= 0) {
    const currentDay = ((Math.max(1, ls.count) - 1) % 7) + 1;
    return {
      canClaim: false,
      claimedToday: true,
      nextDay: currentDay,
      currentCount: ls.count,
      canRepair: false,
      brokenCount: 0,
      canBoostToday: ls.lastDoubleDay !== todayKey
    };
  }
  if (delta === 1) {
    const nextCount = ls.count + 1;
    return {
      canClaim: true,
      claimedToday: false,
      nextDay: ((nextCount - 1) % 7) + 1,
      currentCount: ls.count,
      canRepair: false,
      brokenCount: 0,
      canBoostToday: false
    };
  }
  const brokenCount = Math.max(ls.brokenCount || 0, ls.count || 0);
  return {
    canClaim: true,
    claimedToday: false,
    nextDay: 1,
    currentCount: 0,
    canRepair: brokenCount >= 1,
    brokenCount,
    canBoostToday: false
  };
}

export function claimLoginStreak(stateObj, todayKey = getDayKey()) {
  const status = evaluateLoginStreak(stateObj, todayKey);
  if (!status.canClaim) return { claimed: false, status };
  const ls = stateObj.loginStreak;
  const delta = ls.lastClaimDay ? diffDays(ls.lastClaimDay, todayKey) : 0;
  const newCount = delta === 1 ? ls.count + 1 : 1;
  ls.count = newCount;
  ls.lastClaimDay = todayKey;
  ls.brokenCount = 0;
  const reward = getStreakReward(newCount);
  stateObj.hints += reward.hints;
  stateObj.times += reward.times;
  if (reward.theme && !stateObj.themes.unlocked.includes(reward.theme)) {
    stateObj.themes.unlocked.push(reward.theme);
  }
  return { claimed: true, day: ((newCount - 1) % 7) + 1, count: newCount, reward };
}

export function doubleLoginStreakReward(stateObj, todayKey = getDayKey()) {
  const ls = stateObj.loginStreak;
  if (ls.lastClaimDay !== todayKey || ls.lastDoubleDay === todayKey) {
    return { doubled: false };
  }
  ls.lastDoubleDay = todayKey;
  const reward = getStreakReward(ls.count);
  stateObj.hints += reward.hints;
  stateObj.times += reward.times;
  return { doubled: true, reward };
}

export function repairLoginStreak(stateObj, todayKey = getDayKey()) {
  const status = evaluateLoginStreak(stateObj, todayKey);
  if (!status.canRepair || status.brokenCount < 1) {
    return { repaired: false };
  }
  const ls = stateObj.loginStreak;
  ls.count = status.brokenCount;
  ls.brokenCount = 0;
  ls.lastClaimDay = shiftDayKey(todayKey, -1);
  return { repaired: true, restoredCount: ls.count };
}

export function syncDailyMissions(stateObj, todayKey = getDayKey()) {
  if (!stateObj.dailyMissions || stateObj.dailyMissions.date !== todayKey) {
    stateObj.dailyMissions = {
      date: todayKey,
      games: 0,
      correct: 0,
      bestScore: 0,
      bestStreak: 0,
      claimedIds: []
    };
  }
  const dm = stateObj.dailyMissions;
  const newlyClaimed = [];
  for (const m of DAILY_MISSIONS) {
    if (!dm.claimedIds.includes(m.id) && (dm[m.metric] || 0) >= m.target) {
      dm.claimedIds.push(m.id);
      stateObj.hints += m.reward.hints;
      stateObj.times += m.reward.times;
      newlyClaimed.push(m);
    }
  }
  const activeMission = DAILY_MISSIONS.find((m) => !dm.claimedIds.includes(m.id)) || null;
  return {
    daily: dm,
    newlyClaimed,
    activeMission,
    completedCount: dm.claimedIds.length,
    totalCount: DAILY_MISSIONS.length
  };
}

export function syncThemeUnlocks(stateObj) {
  if (!stateObj.themes) stateObj.themes = { active: 'classic', unlocked: ['classic'], trials: {} };
  for (const theme of THEMES) {
    if (theme.checkUnlock(stateObj) && !stateObj.themes.unlocked.includes(theme.id)) {
      stateObj.themes.unlocked.push(theme.id);
    }
  }
  return stateObj.themes.unlocked;
}

export function isThemeAvailable(stateObj, themeId, now = Date.now()) {
  syncThemeUnlocks(stateObj);
  const unlocked = stateObj.themes.unlocked.includes(themeId);
  const trialExpires = Number(stateObj.themes.trials?.[themeId] || 0);
  const trialActive = trialExpires > now;
  return {
    unlocked,
    trialActive,
    available: unlocked || trialActive,
    trialRemainingMs: trialActive ? trialExpires - now : 0
  };
}

export function activateThemeTrial(stateObj, themeId, now = Date.now(), durationMs = DAY_MS) {
  if (!THEMES.some((t) => t.id === themeId)) return false;
  if (!stateObj.themes) stateObj.themes = { active: 'classic', unlocked: ['classic'], trials: {} };
  if (!stateObj.themes.trials) stateObj.themes.trials = {};
  stateObj.themes.trials[themeId] = now + durationMs;
  stateObj.themes.active = themeId;
  return true;
}

export function parseChallengeScore(rawParam) {
  if (!rawParam) return 0;
  const str = String(rawParam).trim();
  const match = str.match(/^(?:beat_)?(\d+)$/i);
  if (!match) return 0;
  const val = Number(match[1]);
  return Number.isSafeInteger(val) && val > 0 ? val : 0;
}

export function buildShareUrl(score) {
  const safeScore = Math.max(200, Math.round(Number(score) || 0));
  return `https://t.me/ApexFootballQuizAjayBot?startapp=beat_${safeScore}`;
}

export function buildWebChallengeUrl(score) {
  const target = parseChallengeScore(score);
  const url = new URL('https://ajayyadav9527.github.io/football-quiz-tma/');
  if (target) url.searchParams.set('beat', String(target));
  return url.href;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return null;
}

const state = normalizeState(loadState());

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
}

// Procedural Web Audio SFX
let audioCtx = null;
function playTone(freq, type = 'sine', duration = 0.14) {
  if (state.muted) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.16, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch {}
}

// Pure Quiz Helpers (exported for unit tests)
export function selectQuestions(catId, diffId, count = 10) {
  let pool = QUESTIONS.filter((q) =>
    (catId === 'all' || q.cat === catId) &&
    (diffId === 'all' || q.diff === diffId)
  );
  if (pool.length < count) {
    pool = QUESTIONS.filter((q) => catId === 'all' || q.cat === catId);
  }
  if (pool.length < count) {
    pool = [...QUESTIONS];
  }
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

export function calcPoints(timeLeft, streak, mult) {
  const base = 100;
  const speedBonus = Math.max(0, Math.round(timeLeft * 5));
  const streakBonus = Math.min(streak, 5) * 25;
  return Math.round((base + speedBonus + streakBonus) * mult);
}

// Runtime UI controller (browser only)
if (typeof document !== 'undefined') {
  const $ = (sel) => document.querySelector(sel);
  let selectedCat = 'all';
  let selectedDiff = 'all';
  let matchQuestions = [];
  let qIdx = 0;
  let matchScore = 0;
  let matchCorrect = 0;
  let streak = 0;
  let prevStreakBeforeMiss = 0;
  let reviveUsedThisMatch = false;
  let doubledThisMatch = false;
  let timeLeft = 15;
  let maxTime = 15;
  let timerId = null;
  let answered = false;
  let toastTimer = null;
  let matchSeq = 0;
  let questionSeq = 0;
  let adInFlightKey = null;
  let adLoadingText = 'LOADING AD...';

  function showToast(msg, isWarn = false) {
    const el = $('#toast-banner');
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle('warn', Boolean(isWarn));
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 3500);
  }

  // Telegram WebApp integration & deep-link challenge parsing
  const tg = window.Telegram?.WebApp;
  const qs = new URLSearchParams(location.search);
  const startParam = tg?.initDataUnsafe?.start_param || qs.get('tgWebAppStartParam') || qs.get('beat') || qs.get('startapp') || '';
  if (tg) {
    try {
      tg.ready();
      tg.expand();
      const user = tg.initDataUnsafe?.user;
      if (user) {
        const displayName = (user.username || user.first_name || 'PLAYER').toUpperCase();
        const playerTagName = $('#player-tag-name');
        const playerAvatar = $('#player-avatar');
        const avatarFallback = $('#player-avatar-fallback');
        if (playerTagName) playerTagName.textContent = `💬 ${displayName}`;

        const initials = [user.first_name, user.last_name]
          .filter(Boolean)
          .map((part) => String(part).trim()[0] || '')
          .join('')
          .slice(0, 2)
          .toUpperCase() || displayName.slice(0, 1) || '⚽';
        if (avatarFallback) avatarFallback.textContent = initials;

        let photoUrl = '';
        try {
          const candidate = new URL(user.photo_url || '');
          if (candidate.protocol === 'https:' && candidate.hostname === 't.me' && candidate.pathname.startsWith('/i/userpic/')) {
            photoUrl = candidate.href;
          }
        } catch {}

        if (photoUrl && playerAvatar) {
          playerAvatar.addEventListener('error', () => {
            playerAvatar.hidden = true;
            if (avatarFallback) avatarFallback.hidden = false;
          }, { once: true });
          playerAvatar.src = photoUrl;
          playerAvatar.hidden = false;
        } else if (avatarFallback) {
          avatarFallback.hidden = false;
        }
      }
      if (typeof tg.addToHomeScreen === 'function') {
        const pinBtn = $('#btn-pin-home');
        if (pinBtn) {
          pinBtn.hidden = false;
          pinBtn.onclick = () => { try { tg.addToHomeScreen(); } catch {} };
        }
      }
    } catch {}
  }
  const targetPts = parseChallengeScore(startParam);
  if (targetPts > 0) {
    $('#challenge-target').textContent = targetPts.toLocaleString();
    $('#challenge-banner').hidden = false;
  }

  function updateChallengeResult() {
    const result = $('#challenge-result');
    result.hidden = !targetPts;
    if (!targetPts) return;
    result.textContent = matchScore > targetPts
      ? 'Challenge beaten!'
      : `Score ${(targetPts + 1 - matchScore).toLocaleString()} more to beat the challenge.`;
  }

  function openTelegramTarget(url) {
    try {
      if (tg && typeof tg.openTelegramLink === 'function') {
        tg.openTelegramLink(url);
        return;
      }
    } catch {}
    window.open(url, '_blank', 'noopener');
  }

  function openExternalTarget(url) {
    try {
      if (tg && typeof tg.openLink === 'function') {
        tg.openLink(url);
        return;
      }
    } catch {}
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function applyInFlightAdLocks() {
    const locked = Boolean(adInFlightKey);
    const adBtns = [
      { el: $('#btn-daily-supply-2x'), key: 'daily_supply_2x' },
      { el: $('#btn-sponsor-drop'), key: 'sponsor_drop', defaultText: '🎬 WATCH AD' },
      { el: $('#btn-streak-2x-ad'), key: 'login_streak_2x' },
      { el: $('#btn-streak-repair-ad'), key: 'login_streak_repair' },
      { el: $('#btn-revive-ad'), key: 'streak_shield_revive' },
      { el: $('#btn-double-score'), key: 'double_match_score' }
    ];
    for (const { el, key, defaultText } of adBtns) {
      if (!el) continue;
      if (locked) {
        el.disabled = true;
        if (adInFlightKey === key) el.textContent = adLoadingText;
      } else if (defaultText && !el.dataset.lockedDone) {
        el.disabled = false;
        el.textContent = defaultText;
      }
    }
    document.querySelectorAll('#theme-grid button[data-theme-trial="1"]').forEach((el) => {
      if (locked) {
        el.disabled = true;
        if (adInFlightKey === `theme_trial_${el.dataset.themeId}`) {
          el.textContent = adLoadingText;
        }
      }
    });
  }

  async function runGatedRewardedAd(btn, { loadingText = 'LOADING AD...', requestVar = 'quiz_reward', isValid, onComplete, onIncomplete } = {}) {
    if (adInFlightKey) {
      showToast('An ad is already in progress — please finish it first.', true);
      return false;
    }
    adInFlightKey = requestVar;
    adLoadingText = loadingText;
    const prevText = btn ? btn.textContent : '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = loadingText;
    }
    applyInFlightAdLocks();
    try {
      const res = await showMonetagRewarded({ requestVar });
      adInFlightKey = null;
      if (completedMonetagReward(res)) {
        if (onComplete) await onComplete(res);
        return true;
      }
      if (onIncomplete) onIncomplete(res);
      else showToast('Ad not completed — watch the full ad to claim your reward.', true);
      return false;
    } catch {
      adInFlightKey = null;
      if (onIncomplete) onIncomplete(null);
      else showToast('Ad unavailable right now — please try again.', true);
      return false;
    } finally {
      adInFlightKey = null;
      if (btn && !btn.dataset.lockedDone && (!isValid || isValid())) {
        btn.disabled = false;
        btn.textContent = prevText;
      }
      updateHUD();
    }
  }

  // Fixed Rotating Header Ad Banner
  const headerBar = $('#fixed-header-ad-bar');
  const adSlides = Array.from(document.querySelectorAll('.header-ad-slide'));
  let adIdx = 0;
  if (adSlides.length > 1) {
    setInterval(() => {
      adSlides[adIdx]?.classList.remove('active');
      adIdx = getNextAdIndex(adIdx, adSlides.length);
      adSlides[adIdx]?.classList.add('active');
    }, HEADER_AD_INTERVAL_MS);
  }
  headerBar?.addEventListener('click', () => triggerHeaderSmartlink());
  headerBar?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      triggerHeaderSmartlink();
    }
  });

  // Render Topic & Difficulty Pills
  function renderPills() {
    const catGrid = $('#cat-grid');
    catGrid.innerHTML = '';
    CATEGORIES.forEach((c) => {
      const btn = document.createElement('button');
      btn.className = `pill-btn${selectedCat === c.id ? ' active' : ''}`;
      btn.textContent = `${c.icon} ${c.name}`;
      btn.onclick = () => { selectedCat = c.id; renderPills(); };
      catGrid.appendChild(btn);
    });

    const diffGrid = $('#diff-grid');
    diffGrid.innerHTML = '';
    DIFFICULTIES.forEach((d) => {
      const btn = document.createElement('button');
      btn.className = `pill-btn${selectedDiff === d.id ? ' active' : ''}`;
      btn.textContent = d.name;
      btn.onclick = () => { selectedDiff = d.id; renderPills(); };
      diffGrid.appendChild(btn);
    });
  }

  function applyActiveTheme() {
    const now = Date.now();
    const activeId = state.themes?.active || 'classic';
    const check = isThemeAvailable(state, activeId, now);
    const resolved = check.available ? activeId : 'classic';
    if (resolved !== activeId) {
      state.themes.active = resolved;
      saveState();
    }
    if (resolved === 'classic') {
      delete document.body.dataset.theme;
    } else {
      document.body.dataset.theme = resolved;
    }
    const themeMeta = THEMES.find((t) => t.id === resolved) || THEMES[0];
    const activeLbl = $('#active-theme-label');
    if (activeLbl) activeLbl.textContent = themeMeta.name;
  }

  function renderLoginStreak() {
    const grid = $('#streak-grid');
    if (!grid) return;
    const todayKey = getDayKey();
    const status = evaluateLoginStreak(state, todayKey);
    const ls = state.loginStreak;
    const statusLbl = $('#streak-status-label');
    if (statusLbl) {
      if (status.canRepair) statusLbl.textContent = `Missed! Repair ${status.brokenCount}d`;
      else if (status.claimedToday) statusLbl.textContent = `Day ${status.nextDay} Claimed`;
      else statusLbl.textContent = `Day ${status.nextDay} Ready`;
    }

    grid.innerHTML = '';
    LOGIN_STREAK_REWARDS.forEach((item) => {
      const cell = document.createElement('div');
      let cls = 'streak-day';
      const completedDays = status.claimedToday ? status.nextDay : (status.currentCount % 7);
      if (item.day <= completedDays) cls += ' claimed';
      else if (status.canRepair && item.day === ((status.brokenCount % 7) + 1)) cls += ' missed';
      else if (status.canClaim && item.day === status.nextDay) cls += ' today';
      cell.className = cls;
      cell.innerHTML = `<b>D${item.day}</b><span>${item.label}</span>`;
      grid.appendChild(cell);
    });

    const claimBtn = $('#btn-claim-streak');
    const boostBtn = $('#btn-streak-2x-ad');
    const repairBtn = $('#btn-streak-repair-ad');
    if (claimBtn) {
      delete claimBtn.dataset.lockedDone;
      claimBtn.disabled = !status.canClaim;
      claimBtn.textContent = status.canClaim
        ? `CLAIM DAY ${status.nextDay}`
        : `DAY ${status.nextDay} CLAIMED`;
    }
    if (boostBtn) {
      delete boostBtn.dataset.lockedDone;
      boostBtn.hidden = !status.canBoostToday;
      boostBtn.disabled = false;
      boostBtn.textContent = '🎬 2X STREAK (AD)';
    }
    if (repairBtn) {
      delete repairBtn.dataset.lockedDone;
      repairBtn.hidden = !status.canRepair;
      repairBtn.disabled = false;
      repairBtn.textContent = `🛡️ REPAIR ${status.brokenCount}D (AD)`;
    }
  }

  function renderDailyMissionsList(dailyInfo) {
    const list = $('#daily-missions-list');
    const summary = $('#daily-missions-summary');
    if (summary) summary.textContent = `${dailyInfo.completedCount} / ${dailyInfo.totalCount}`;
    if (!list) return;
    list.innerHTML = '';
    DAILY_MISSIONS.forEach((m) => {
      const done = dailyInfo.daily.claimedIds.includes(m.id);
      const val = Math.min(m.target, dailyInfo.daily[m.metric] || 0);
      const row = document.createElement('div');
      row.className = `daily-mission-item${done ? ' done' : ''}`;
      row.innerHTML = `
        <div>
          <strong>${m.title}</strong>
          <small>Reward: ${m.label}</small>
        </div>
        <span class="daily-mission-prog">${done ? '✓ DONE' : `${val} / ${m.target}`}</span>
      `;
      list.appendChild(row);
    });
  }

  function renderThemeSelector() {
    const grid = $('#theme-grid');
    if (!grid) return;
    const now = Date.now();
    grid.innerHTML = '';
    THEMES.forEach((theme) => {
      const avail = isThemeAvailable(state, theme.id, now);
      const isActive = (state.themes?.active || 'classic') === theme.id && avail.available;
      const card = document.createElement('div');
      card.className = `theme-card${isActive ? ' active' : ''}`;
      let statusLine = theme.unlockDesc;
      if (avail.unlocked) statusLine = 'Unlocked';
      else if (avail.trialActive) {
        const hrs = Math.max(1, Math.ceil(avail.trialRemainingMs / (60 * 60 * 1000)));
        statusLine = `Trial active (${hrs}h left)`;
      }
      card.innerHTML = `
        <div class="theme-card-title">${theme.icon} ${theme.name}</div>
        <div class="theme-card-meta">${statusLine}</div>
      `;
      const btn = document.createElement('button');
      btn.dataset.themeId = theme.id;
      if (isActive) {
        btn.className = 'buy-btn theme-btn';
        btn.disabled = true;
        btn.textContent = '✓ EQUIPPED';
      } else if (avail.available) {
        btn.className = 'buy-btn gold theme-btn';
        btn.textContent = 'EQUIP';
        btn.onclick = () => {
          state.themes.active = theme.id;
          saveState();
          applyActiveTheme();
          renderThemeSelector();
          showToast(`${theme.icon} ${theme.name} equipped!`);
        };
      } else {
        btn.className = 'buy-btn theme-btn';
        btn.dataset.themeTrial = '1';
        btn.textContent = '🎬 24H TRIAL (AD)';
        btn.onclick = () => {
          runGatedRewardedAd(btn, {
            requestVar: `theme_trial_${theme.id}`,
            onComplete: () => {
              activateThemeTrial(state, theme.id, Date.now());
              saveState();
              applyActiveTheme();
              renderThemeSelector();
              playTone(784, 'triangle', 0.22);
              showToast(`${theme.icon} ${theme.name} 24h trial unlocked!`);
            },
            onIncomplete: () => {
              showToast('Ad not completed — theme trial not unlocked.', true);
            }
          });
        };
      }
      card.appendChild(btn);
      grid.appendChild(card);
    });
  }

  function updateHUD() {
    // Check one-time missions
    while (state.missionIdx >= 0 && state.missionIdx < MISSIONS.length && MISSIONS[state.missionIdx].check(state)) {
      if (state.missionIdx % 2 === 0) state.hints += 1;
      else state.times += 1;
      state.missionIdx += 1;
      playTone(880, 'triangle', 0.22);
      saveState();
    }

    // Check repeatable daily missions & theme unlocks
    const todayKey = getDayKey();
    const dailyInfo = syncDailyMissions(state, todayKey);
    if (dailyInfo.newlyClaimed.length > 0) {
      playTone(880, 'triangle', 0.22);
      saveState();
    }
    syncThemeUnlocks(state);

    $('#hud-score').textContent = matchScore;
    $('#hud-best').textContent = state.best;
    $('#cnt-hint').textContent = state.hints;
    $('#cnt-time').textContent = state.times;
    $('#inv-hints').textContent = state.hints;
    $('#inv-times').textContent = state.times;
    $('#rec-best').textContent = state.best;
    $('#rec-games').textContent = state.games;
    $('#rec-correct').textContent = state.totalCorrect;
    $('#rec-streak').textContent = state.bestStreak;
    $('#rec-missions').textContent = `${state.missionIdx} / ${MISSIONS.length}`;
    if ($('#rec-daily-missions')) {
      $('#rec-daily-missions').textContent = `${dailyInfo.completedCount} / ${dailyInfo.totalCount}`;
    }
    if ($('#rec-login-streak')) {
      $('#rec-login-streak').textContent = `${state.loginStreak.count} Day${state.loginStreak.count === 1 ? '' : 's'}`;
    }
    if ($('#btn-invite-friend') && state.shareBonusClaimed) {
      $('#btn-invite-friend').textContent = '✅ BONUS CLAIMED! INVITE MORE FRIENDS';
    }

    if (state.missionIdx >= MISSIONS.length) {
      if (dailyInfo.activeMission) {
        const dm = dailyInfo.activeMission;
        const val = Math.min(dm.target, dailyInfo.daily[dm.metric] || 0);
        $('#mission-title').textContent = `${dm.title} (${dm.label})`;
        $('#mission-prog').textContent = `${val} / ${dm.target}`;
      } else {
        $('#mission-title').textContent = 'Daily Hat-Trick Complete! ★';
        $('#mission-prog').textContent = `${dailyInfo.completedCount} / ${dailyInfo.totalCount}`;
      }
    } else {
      const cur = MISSIONS[state.missionIdx];
      $('#mission-title').textContent = cur.title;
      $('#mission-prog').textContent = cur.prog(state);
    }

    const now = Date.now();
    const canDaily = now - state.lastDailyTs >= DAY_MS;
    const canDaily2x = now - state.lastDaily2xTs >= DAY_MS;
    $('#btn-daily-supply').disabled = !canDaily;
    $('#btn-daily-supply').textContent = canDaily ? 'CLAIM' : 'CLAIMED';

    const daily2xBtn = $('#btn-daily-supply-2x');
    if (daily2xBtn) {
      delete daily2xBtn.dataset.lockedDone;
      daily2xBtn.disabled = !canDaily2x;
      if (!canDaily2x) daily2xBtn.textContent = '2X CLAIMED';
      else if (canDaily) daily2xBtn.textContent = '🎬 2X VIA AD';
      else daily2xBtn.textContent = '🎬 +1/+1 2X UPGRADE';
    }

    $('#daily-supply-status').textContent = canDaily
      ? 'Claim +1/+1 free or watch an ad for 2x (+2/+2)!'
      : (canDaily2x
          ? 'Free supply claimed! Watch an ad to upgrade to 2x (+1/+1).'
          : 'Daily & 2x supply claimed! Next drop in 24h.');

    applyActiveTheme();
    renderLoginStreak();
    renderDailyMissionsList(dailyInfo);
    renderThemeSelector();
    applyInFlightAdLocks();
  }

  function renderTimer() {
    $('#timer-val').textContent = Math.max(0, Math.ceil(timeLeft));
    const ratio = Math.max(0, timeLeft / maxTime);
    const offset = CIRCUMFERENCE * (1 - ratio);
    const ring = $('#timer-ring');
    ring.style.strokeDashoffset = offset;
    ring.style.stroke = timeLeft <= 5 ? '#ff3b6b' : '#00f3ff';
  }

  function startMatch(count = 10) {
    matchSeq += 1;
    matchQuestions = selectQuestions(selectedCat, selectedDiff, count);
    qIdx = 0;
    matchScore = 0;
    matchCorrect = 0;
    streak = 0;
    prevStreakBeforeMiss = 0;
    reviveUsedThisMatch = false;
    doubledThisMatch = false;
    state.games += 1;
    const daily = syncDailyMissions(state, getDayKey()).daily;
    daily.games += 1;
    saveState();

    delete $('#btn-revive-ad').dataset.lockedDone;
    delete $('#btn-double-score').dataset.lockedDone;
    $('#btn-double-score').hidden = true;
    $('#lobby-panel').hidden = true;
    $('#result-panel').hidden = true;
    $('#quiz-panel').hidden = false;
    loadQuestion();
    updateHUD();
    window.scrollTo(0, 0);
  }

  function loadQuestion() {
    questionSeq += 1;
    clearInterval(timerId);
    answered = false;
    const q = matchQuestions[qIdx];
    const diffObj = DIFFICULTIES.find((d) => d.id === (selectedDiff === 'all' ? q.diff : selectedDiff)) || DIFFICULTIES[0];
    maxTime = diffObj.timeSec;
    timeLeft = maxTime;

    $('#q-counter').textContent = `Question ${qIdx + 1} of ${matchQuestions.length}`;
    $('#q-streak').textContent = `🔥 ${streak}x`;
    $('#q-text').textContent = q.q;
    $('#q-exp').hidden = true;
    $('#btn-next-q').hidden = true;
    $('#btn-revive-ad').hidden = true;
    $('#use-hint').disabled = state.hints <= 0;
    $('#use-time').disabled = state.times <= 0;

    const optsList = $('#options-list');
    optsList.innerHTML = '';
    q.opts.forEach((opt, i) => {
      const btn = document.createElement('button');
      btn.className = 'opt-btn';
      btn.textContent = opt;
      btn.onclick = () => submitAnswer(i);
      optsList.appendChild(btn);
    });

    renderTimer();
    timerId = setInterval(() => {
      timeLeft -= 0.25;
      renderTimer();
      if (timeLeft <= 0) {
        clearInterval(timerId);
        submitAnswer(-1);
      }
    }, 250);
  }

  function submitAnswer(choiceIdx) {
    if (answered) return;
    answered = true;
    clearInterval(timerId);

    const q = matchQuestions[qIdx];
    const btns = Array.from($('#options-list').children);
    btns.forEach((b, i) => {
      b.disabled = true;
      if (i === q.ans) b.classList.add('correct');
      else if (i === choiceIdx) b.classList.add('wrong');
    });

    const daily = syncDailyMissions(state, getDayKey()).daily;
    const diffObj = DIFFICULTIES.find((d) => d.id === q.diff) || DIFFICULTIES[0];
    if (choiceIdx === q.ans) {
      streak += 1;
      matchCorrect += 1;
      state.totalCorrect += 1;
      daily.correct += 1;
      if (streak > state.bestStreak) state.bestStreak = streak;
      if (streak > daily.bestStreak) daily.bestStreak = streak;
      const pts = calcPoints(timeLeft, streak, diffObj.mult);
      matchScore += pts;
      if (matchScore > state.best) state.best = matchScore;
      if (matchScore > daily.bestScore) daily.bestScore = matchScore;
      playTone(660, 'sine', 0.14);
      setTimeout(() => playTone(880, 'triangle', 0.18), 90);
      $('#q-exp').textContent = `✅ +${pts} PTS! ${q.exp}`;
    } else {
      prevStreakBeforeMiss = streak;
      streak = 0;
      playTone(220, 'sawtooth', 0.22);
      $('#q-exp').textContent = `${choiceIdx === -1 ? '⏱️ Time up!' : '❌ Missed!'} ${q.exp}`;
      const reviveBtn = $('#btn-revive-ad');
      delete reviveBtn.dataset.lockedDone;
      reviveBtn.disabled = false;
      reviveBtn.textContent = prevStreakBeforeMiss > 0
        ? `🛡️ WATCH AD: STREAK SHIELD (${prevStreakBeforeMiss}x) +150 PTS`
        : '⚡ WATCH AD: SECOND CHANCE (+150 PTS)';
      reviveBtn.hidden = reviveUsedThisMatch;
    }

    $('#q-streak').textContent = `🔥 ${streak}x`;
    $('#q-exp').hidden = false;
    $('#btn-next-q').hidden = false;
    $('#btn-next-q').textContent = qIdx + 1 >= matchQuestions.length ? 'SEE FINAL RESULT 🏆' : 'NEXT QUESTION »';
    $('#use-hint').disabled = true;
    $('#use-time').disabled = true;
    saveState();
    updateHUD();
  }

  function finishMatch() {
    questionSeq += 1;
    clearInterval(timerId);
    $('#quiz-panel').hidden = true;
    $('#result-panel').hidden = false;
    $('#challenge-copy-link').hidden = true;
    $('#res-summary').textContent = `You answered ${matchCorrect} of ${matchQuestions.length} correctly!`;
    $('#res-final-score').textContent = `${matchScore} PTS`;
    updateChallengeResult();

    const dblBtn = $('#btn-double-score');
    if (dblBtn) {
      delete dblBtn.dataset.lockedDone;
      if (matchScore > 0 && !doubledThisMatch) {
        dblBtn.hidden = false;
        dblBtn.disabled = false;
        dblBtn.textContent = `🎬 WATCH AD: 2X SCORE (+${matchScore} PTS)`;
      } else {
        dblBtn.hidden = true;
      }
    }
    const storyBtn = $('#btn-share-story');
    if (storyBtn) {
      storyBtn.hidden = !(tg && typeof tg.shareToStory === 'function');
    }

    playTone(523, 'sine', 0.15);
    setTimeout(() => playTone(784, 'triangle', 0.28), 140);
    updateHUD();
    window.scrollTo(0, 0);
  }

  // Boosters inside match
  $('#use-hint').onclick = () => {
    if (answered || state.hints <= 0) return;
    const q = matchQuestions[qIdx];
    const btns = Array.from($('#options-list').children);
    const wrongIndices = btns.map((_, i) => i).filter((i) => i !== q.ans && !btns[i].classList.contains('eliminated'));
    if (wrongIndices.length < 2) return;
    state.hints -= 1;
    saveState();
    wrongIndices.sort(() => Math.random() - 0.5).slice(0, 2).forEach((i) => btns[i].classList.add('eliminated'));
    $('#use-hint').disabled = true;
    playTone(740, 'sine', 0.12);
    updateHUD();
  };

  $('#use-time').onclick = () => {
    if (answered || state.times <= 0) return;
    state.times -= 1;
    timeLeft = Math.min(maxTime + 10, timeLeft + 10);
    saveState();
    $('#use-time').disabled = true;
    playTone(587, 'sine', 0.12);
    renderTimer();
    updateHUD();
  };

  $('#btn-revive-ad').onclick = () => {
    if (reviveUsedThisMatch || adInFlightKey) return;
    const btn = $('#btn-revive-ad');
    const seq = matchSeq;
    const qSeq = questionSeq;
    runGatedRewardedAd(btn, {
      requestVar: 'streak_shield_revive',
      isValid: () => seq === matchSeq && qSeq === questionSeq && !$('#quiz-panel').hidden,
      onComplete: () => {
        if (seq !== matchSeq || qSeq !== questionSeq || $('#quiz-panel').hidden || reviveUsedThisMatch) return;
        reviveUsedThisMatch = true;
        btn.dataset.lockedDone = '1';
        streak = prevStreakBeforeMiss;
        if (streak > state.bestStreak) state.bestStreak = streak;
        matchScore += 150;
        if (matchScore > state.best) state.best = matchScore;
        const daily = syncDailyMissions(state, getDayKey()).daily;
        if (streak > daily.bestStreak) daily.bestStreak = streak;
        if (matchScore > daily.bestScore) daily.bestScore = matchScore;
        btn.hidden = true;
        $('#q-streak').textContent = `🔥 ${streak}x`;
        $('#q-exp').textContent = prevStreakBeforeMiss > 0
          ? `🛡️ Streak Shield (${streak}x restored) & +150 PTS awarded!`
          : '⚡ Second Chance Bonus: +150 PTS awarded!';
        playTone(784, 'triangle', 0.22);
        saveState();
        updateHUD();
      },
      onIncomplete: () => {
        if (seq !== matchSeq || qSeq !== questionSeq || $('#quiz-panel').hidden) return;
        showToast('Ad not completed — Streak Shield not activated.', true);
      }
    });
  };

  $('#btn-double-score').onclick = () => {
    if (doubledThisMatch || matchScore <= 0 || adInFlightKey) return;
    const btn = $('#btn-double-score');
    const seq = matchSeq;
    runGatedRewardedAd(btn, {
      requestVar: 'double_match_score',
      isValid: () => seq === matchSeq && !$('#result-panel').hidden,
      onComplete: () => {
        if (seq !== matchSeq || $('#result-panel').hidden || doubledThisMatch) return;
        doubledThisMatch = true;
        btn.dataset.lockedDone = '1';
        matchScore *= 2;
        if (matchScore > state.best) state.best = matchScore;
        const daily = syncDailyMissions(state, getDayKey()).daily;
        if (matchScore > daily.bestScore) daily.bestScore = matchScore;
        $('#res-final-score').textContent = `${matchScore} PTS`;
        updateChallengeResult();
        btn.disabled = true;
        btn.textContent = '✅ 2X MATCH SCORE APPLIED';
        playTone(880, 'triangle', 0.25);
        saveState();
        updateHUD();
        showToast('⚡ Match score doubled!');
      },
      onIncomplete: () => {
        if (seq !== matchSeq || $('#result-panel').hidden) return;
        showToast('Ad not completed — 2x Score not applied.', true);
      }
    });
  };

  // Armory Actions
  $('#btn-daily-supply').onclick = () => {
    if (Date.now() - state.lastDailyTs < DAY_MS) return;
    state.lastDailyTs = Date.now();
    state.hints += 1;
    state.times += 1;
    saveState();
    playTone(659, 'triangle', 0.25);
    updateHUD();
    showToast('🎁 Claimed +1 Hint & +1 Extra Time!');
  };

  $('#btn-daily-supply-2x').onclick = () => {
    const now = Date.now();
    const canDaily2x = now - state.lastDaily2xTs >= DAY_MS;
    if (!canDaily2x || adInFlightKey) return;
    const btn = $('#btn-daily-supply-2x');
    runGatedRewardedAd(btn, {
      requestVar: 'daily_supply_2x',
      onComplete: () => {
        const ts = Date.now();
        if (ts - state.lastDaily2xTs < DAY_MS) return;
        if (ts - state.lastDailyTs >= DAY_MS) {
          state.lastDailyTs = ts;
          state.lastDaily2xTs = ts;
          state.hints += 2;
          state.times += 2;
          showToast('🎬 2x Daily Supply claimed: +2 Hints & +2 Extra Time!');
        } else {
          state.lastDaily2xTs = ts;
          state.hints += 1;
          state.times += 1;
          showToast('🎬 2x Daily Upgrade claimed: +1 Hint & +1 Extra Time!');
        }
        playTone(784, 'triangle', 0.25);
        saveState();
        updateHUD();
      },
      onIncomplete: () => {
        showToast('Ad not completed — 2x Daily Supply not granted.', true);
      }
    });
  };

  $('#btn-sponsor-drop').onclick = () => {
    const btn = $('#btn-sponsor-drop');
    runGatedRewardedAd(btn, {
      requestVar: 'sponsor_drop',
      onComplete: () => {
        state.hints += 1;
        state.times += 1;
        playTone(784, 'triangle', 0.25);
        saveState();
        updateHUD();
        showToast('⚡ Sponsor Drop unlocked: +1 Hint & +1 Extra Time!');
      },
      onIncomplete: () => {
        showToast('Ad not completed — watch the full ad for +1/+1.', true);
      }
    });
  };

  // 7-Day Login Streak Actions
  $('#btn-claim-streak').onclick = () => {
    const res = claimLoginStreak(state, getDayKey());
    if (!res.claimed) return;
    playTone(659, 'triangle', 0.25);
    saveState();
    updateHUD();
    showToast(`📅 Day ${res.day} Streak Claimed (${res.reward.label})!`);
  };

  $('#btn-streak-2x-ad').onclick = () => {
    const btn = $('#btn-streak-2x-ad');
    runGatedRewardedAd(btn, {
      requestVar: 'login_streak_2x',
      onComplete: () => {
        const res = doubleLoginStreakReward(state, getDayKey());
        if (res.doubled) {
          playTone(784, 'triangle', 0.25);
          saveState();
          updateHUD();
          showToast(`🎬 2x Streak Bonus claimed (${res.reward.label})!`);
        }
      },
      onIncomplete: () => {
        showToast('Ad not completed — 2x Streak reward not granted.', true);
      }
    });
  };

  $('#btn-streak-repair-ad').onclick = () => {
    const btn = $('#btn-streak-repair-ad');
    runGatedRewardedAd(btn, {
      requestVar: 'login_streak_repair',
      onComplete: () => {
        const res = repairLoginStreak(state, getDayKey());
        if (res.repaired) {
          playTone(784, 'triangle', 0.25);
          saveState();
          updateHUD();
          showToast(`🛡️ ${res.restoredCount}-Day Streak repaired! Claim today's reward now.`);
        }
      },
      onIncomplete: () => {
        showToast('Ad not completed — streak not repaired.', true);
      }
    });
  };

  // Share & Viral Referral Bonus
  function shareGame({ preferStory = false, scoreOverride = 0, channel = 'telegram' } = {}) {
    const challengeScore = Math.max(200, scoreOverride || state.best);
    const telegramUrl = buildShareUrl(challengeScore);
    const webUrl = buildWebChallengeUrl(challengeScore);
    const text = `⚽ Can you beat ${challengeScore} points in Apex Football Quiz? Pick a topic and play a timed round.`;
    if (!state.shareBonusClaimed) {
      state.shareBonusClaimed = true;
      state.hints += 1;
      state.times += 1;
      saveState();
      updateHUD();
    }
    if (preferStory && tg && typeof tg.shareToStory === 'function') {
      try {
        tg.shareToStory('https://ajayyadav9527.github.io/football-quiz-tma/game_banner.png', {
          text,
          widget_link: { url: telegramUrl, name: 'Beat My Score ⚽' }
        });
        return;
      } catch {}
    }
    if (channel === 'whatsapp') {
      openExternalTarget(`https://api.whatsapp.com/send?text=${encodeURIComponent(`${text} ${webUrl}`)}`);
      return;
    }
    if (channel === 'x') {
      openExternalTarget(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(webUrl)}`);
      return;
    }
    const shareLink = `https://t.me/share/url?url=${encodeURIComponent(telegramUrl)}&text=${encodeURIComponent(text)}`;
    openTelegramTarget(shareLink);
  }

  async function copyChallengeUrl(scoreOverride, input, feedback, button) {
    const score = Math.max(200, scoreOverride || state.best);
    const url = buildWebChallengeUrl(score);
    const originalLabel = button.textContent;
    try {
      await navigator.clipboard.writeText(url);
      feedback.textContent = 'Challenge link copied.';
      showToast('Challenge link copied.');
      button.textContent = '✅ Copied';
      window.setTimeout(() => { button.textContent = originalLabel; }, 1400);
      return;
    } catch {}

    input.value = url;
    input.hidden = false;
    input.focus();
    input.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch {}
    feedback.textContent = copied ? 'Challenge link copied.' : 'Link selected. Copy it to share.';
    showToast(feedback.textContent);
  }

  // Cross-App Promotion Links
  const browserPromos = {
    orbit: 'https://ajayyadav9527.github.io/orbit-merge/?ref=from_quiz',
    serpent: 'https://ajayyadav9527.github.io/apex-serpent-royale/?ref=from_quiz'
  };
  document.querySelectorAll('.promo-link').forEach((link) => {
    if (!tg?.initData && !tg?.initDataUnsafe?.user) {
      link.href = browserPromos[link.dataset.promo] || link.href;
      return;
    }
    link.addEventListener('click', (e) => {
      e.preventDefault();
      openTelegramTarget(link.href);
    });
  });

  // Navigation Tabs
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.onclick = () => {
      document.querySelectorAll('.tab').forEach((t) => t.classList.remove('selected'));
      tab.classList.add('selected');
      const target = tab.dataset.view;
      document.querySelectorAll('.view').forEach((v) => { v.hidden = v.id !== `view-${target}`; });
      window.scrollTo(0, 0);
    };
  });

  // Button Bindings
  $('#btn-start-quiz').onclick = () => startMatch(10);
  $('#btn-daily-blitz').onclick = () => startMatch(5);
  $('#btn-next-q').onclick = () => {
    qIdx += 1;
    if (qIdx >= matchQuestions.length) finishMatch();
    else loadQuestion();
  };
  $('#btn-play-again').onclick = () => {
    $('#result-panel').hidden = true;
    $('#lobby-panel').hidden = false;
    window.scrollTo(0, 0);
  };
  $('#btn-share-result').onclick = () => shareGame({ scoreOverride: Math.max(matchScore, state.best) });
  $('#btn-share-whatsapp').onclick = () => shareGame({ channel: 'whatsapp', scoreOverride: Math.max(matchScore, state.best) });
  $('#btn-share-x').onclick = () => shareGame({ channel: 'x', scoreOverride: Math.max(matchScore, state.best) });
  $('#btn-copy-challenge').onclick = (event) => copyChallengeUrl(
    Math.max(matchScore, state.best), $('#challenge-copy-link'), $('#challenge-share-feedback'), event.currentTarget
  );
  if ($('#btn-share-story')) {
    $('#btn-share-story').onclick = () => shareGame({ preferStory: true, scoreOverride: Math.max(matchScore, state.best) });
  }
  $('#btn-share-stats').onclick = () => shareGame({ scoreOverride: state.best });
  $('#btn-share-stats-whatsapp').onclick = () => shareGame({ channel: 'whatsapp', scoreOverride: state.best });
  $('#btn-share-stats-x').onclick = () => shareGame({ channel: 'x', scoreOverride: state.best });
  $('#btn-share-stats-copy').onclick = (event) => copyChallengeUrl(
    state.best, $('#stats-copy-link'), $('#stats-share-feedback'), event.currentTarget
  );
  if ($('#btn-invite-friend')) $('#btn-invite-friend').onclick = () => shareGame({ scoreOverride: state.best });

  $('#btn-sound').onclick = () => {
    state.muted = !state.muted;
    $('#btn-sound').textContent = state.muted ? '🔇' : '🔊';
    saveState();
  };
  $('#btn-sound').textContent = state.muted ? '🔇' : '🔊';

  $('#btn-help').onclick = () => $('#help-dialog').showModal();
  $('#btn-close-help').onclick = () => $('#help-dialog').close();

  renderPills();
  updateHUD();
}
