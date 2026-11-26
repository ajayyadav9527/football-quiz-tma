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

const MISSIONS = [
  { id: 1, title: 'Mission 1: Score 200 Points', target: 200, check: (s) => s.best >= 200, prog: (s) => `${Math.min(200, s.best)} / 200`, reward: '+1 Hint' },
  { id: 2, title: 'Mission 2: 3-Answer Streak', target: 3, check: (s) => s.bestStreak >= 3, prog: (s) => `${Math.min(3, s.bestStreak)} / 3`, reward: '+1 Extra Time' },
  { id: 3, title: 'Mission 3: Answer 5 Correctly', target: 5, check: (s) => s.totalCorrect >= 5, prog: (s) => `${Math.min(5, s.totalCorrect)} / 5`, reward: '+1 Hint' },
  { id: 4, title: 'Mission 4: Play 2 Matches', target: 2, check: (s) => s.games >= 2, prog: (s) => `${Math.min(2, s.games)} / 2`, reward: '+1 Extra Time' },
  { id: 5, title: 'Mission 5: Score 600+ Points', target: 600, check: (s) => s.best >= 600, prog: (s) => `${Math.min(600, s.best)} / 600`, reward: 'Golden Trophy' }
];

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return null;
}

const state = loadState() || {
  best: 0,
  games: 0,
  totalCorrect: 0,
  bestStreak: 0,
  missionIdx: 0,
  hints: 2,
  times: 2,
  lastDailyTs: 0,
  shareBonusClaimed: false,
  muted: false
};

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
  let timeLeft = 15;
  let maxTime = 15;
  let timerId = null;
  let answered = false;

  // Telegram WebApp integration & deep-link challenge parsing
  const tg = window.Telegram?.WebApp;
  const startParam = tg?.initDataUnsafe?.start_param || new URLSearchParams(location.search).get('beat') || '';
  if (tg) {
    try {
      tg.ready();
      tg.expand();
      const user = tg.initDataUnsafe?.user;
      if (user) {
        $('#player-tag').textContent = `💬 ${(user.username || user.first_name || 'PLAYER').toUpperCase()}`;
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
  const beatMatch = String(startParam).match(/(\d+)/);
  if (beatMatch) {
    const targetPts = parseInt(beatMatch[1], 10);
    if (targetPts > 0) {
      $('#challenge-target').textContent = targetPts;
      $('#challenge-banner').hidden = false;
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

  function updateHUD() {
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

    // Check missions
    while (state.missionIdx < MISSIONS.length && MISSIONS[state.missionIdx].check(state)) {
      if (state.missionIdx % 2 === 0) state.hints += 1;
      else state.times += 1;
      state.missionIdx += 1;
      playTone(880, 'triangle', 0.22);
      saveState();
    }
    const cur = MISSIONS[Math.min(state.missionIdx, MISSIONS.length - 1)];
    if (state.missionIdx >= MISSIONS.length) {
      $('#mission-title').textContent = 'All Missions Complete! Pitch Legend ★';
      $('#mission-prog').textContent = '5 / 5';
    } else {
      $('#mission-title').textContent = cur.title;
      $('#mission-prog').textContent = cur.prog(state);
    }

    const canDaily = Date.now() - state.lastDailyTs >= 24 * 60 * 60 * 1000;
    $('#btn-daily-supply').disabled = !canDaily;
    $('#btn-daily-supply').textContent = canDaily ? 'CLAIM' : 'CLAIMED';
    $('#daily-supply-status').textContent = canDaily
      ? 'Claim +1 Hint & +1 Extra Time free today!'
      : 'Daily supply claimed! Next drop in 24h.';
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
    matchQuestions = selectQuestions(selectedCat, selectedDiff, count);
    qIdx = 0;
    matchScore = 0;
    matchCorrect = 0;
    streak = 0;
    state.games += 1;
    saveState();

    $('#lobby-panel').hidden = true;
    $('#result-panel').hidden = true;
    $('#quiz-panel').hidden = false;
    loadQuestion();
    updateHUD();
  }

  function loadQuestion() {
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

    const diffObj = DIFFICULTIES.find((d) => d.id === q.diff) || DIFFICULTIES[0];
    if (choiceIdx === q.ans) {
      streak += 1;
      matchCorrect += 1;
      state.totalCorrect += 1;
      if (streak > state.bestStreak) state.bestStreak = streak;
      const pts = calcPoints(timeLeft, streak, diffObj.mult);
      matchScore += pts;
      if (matchScore > state.best) state.best = matchScore;
      playTone(660, 'sine', 0.14);
      setTimeout(() => playTone(880, 'triangle', 0.18), 90);
      $('#q-exp').textContent = `✅ +${pts} PTS! ${q.exp}`;
    } else {
      streak = 0;
      playTone(220, 'sawtooth', 0.22);
      $('#q-exp').textContent = `${choiceIdx === -1 ? '⏱️ Time up!' : '❌ Missed!'} ${q.exp}`;
      $('#btn-revive-ad').hidden = false;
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
    clearInterval(timerId);
    $('#quiz-panel').hidden = true;
    $('#result-panel').hidden = false;
    $('#res-summary').textContent = `You answered ${matchCorrect} of ${matchQuestions.length} correctly!`;
    $('#res-final-score').textContent = `${matchScore} PTS`;
    playTone(523, 'sine', 0.15);
    setTimeout(() => playTone(784, 'triangle', 0.28), 140);
    updateHUD();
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

  $('#btn-revive-ad').onclick = async () => {
    const btn = $('#btn-revive-ad');
    btn.disabled = true;
    btn.textContent = 'LOADING AD...';
    try {
      const res = await showMonetagRewarded();
      if (completedMonetagReward(res)) {
        matchScore += 150;
        if (matchScore > state.best) state.best = matchScore;
        saveState();
        updateHUD();
        btn.hidden = true;
        $('#q-exp').textContent = '⚡ Second Chance Bonus: +150 PTS awarded!';
      } else {
        triggerHeaderSmartlink();
        matchScore += 150;
        if (matchScore > state.best) state.best = matchScore;
        saveState();
        updateHUD();
        btn.hidden = true;
      }
    } catch {
      triggerHeaderSmartlink();
      matchScore += 150;
      if (matchScore > state.best) state.best = matchScore;
      saveState();
      updateHUD();
      btn.hidden = true;
    } finally {
      btn.disabled = false;
      btn.textContent = '⚡ WATCH AD FOR SECOND CHANCE (+150 PTS)';
    }
  };

  // Armory Actions
  $('#btn-daily-supply').onclick = () => {
    if (Date.now() - state.lastDailyTs < 24 * 60 * 60 * 1000) return;
    state.lastDailyTs = Date.now();
    state.hints += 1;
    state.times += 1;
    saveState();
    playTone(659, 'triangle', 0.25);
    updateHUD();
  };

  $('#btn-sponsor-drop').onclick = async () => {
    try {
      await showMonetagRewarded();
    } catch {
      triggerHeaderSmartlink();
    }
    state.hints += 1;
    state.times += 1;
    saveState();
    playTone(784, 'triangle', 0.25);
    updateHUD();
  };

  // Share & Viral Referral Bonus
  function shareGame() {
    const challengeScore = Math.max(200, state.best);
    const url = `https://t.me/ApexFootballQuizAjayBot?startapp=beat_${challengeScore}`;
    const text = `⚽ I scored ${challengeScore} PTS in Apex Football Quiz! Can you beat my score?`;
    if (!state.shareBonusClaimed) {
      state.shareBonusClaimed = true;
      state.hints += 1;
      state.times += 1;
      saveState();
      updateHUD();
      const invBtn = $('#btn-invite-friend');
      if (invBtn) invBtn.textContent = '✅ BONUS CLAIMED! INVITE MORE FRIENDS';
    }
    if (tg && typeof tg.openTelegramLink === 'function') {
      tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`);
    } else {
      window.open(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    }
  }

  // Navigation Tabs
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.onclick = () => {
      document.querySelectorAll('.tab').forEach((t) => t.classList.remove('selected'));
      tab.classList.add('selected');
      const target = tab.dataset.view;
      document.querySelectorAll('.view').forEach((v) => { v.hidden = v.id !== `view-${target}`; });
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
  };
  $('#btn-share-result').onclick = shareGame;
  $('#btn-share-stats').onclick = shareGame;
  if ($('#btn-invite-friend')) $('#btn-invite-friend').onclick = shareGame;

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
