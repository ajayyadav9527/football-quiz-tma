// Adsterra & Monetag Dual-Network Manager (Zero-Popup Fixed Header + Rewarded TMA Ads)
let monetagPromise;

export const HEADER_AD_CREATIVES = [
  { tag: '[SPONSOR]', icon: '⚽', text: 'Apex Football Quiz sponsor offer', cta: 'Visit sponsor ↗' },
  { tag: '[SPONSOR]', icon: '🏆', text: 'Featured sponsor offer', cta: 'Visit sponsor ↗' },
  { tag: '[SPONSOR]', icon: '⚡', text: 'Explore a sponsor offer', cta: 'Visit sponsor ↗' },
  { tag: '[SPONSOR]', icon: '🔥', text: 'Support Apex Football Quiz', cta: 'Visit sponsor ↗' }
];

export const HEADER_AD_INTERVAL_MS = 8000;
export const HEADER_AD_SMARTLINK = 'https://www.profitablecpmrate.com/fptf61s1k?key=c6c4c05ef1c8dfb208da70557431b997';
export const MONETAG_ZONE = '12360467';

export function getNextAdIndex(currentIndex, totalCount) {
  return (currentIndex + 1) % totalCount;
}

// Track head/existing Monetag SDK script state as early as possible
if (typeof document !== 'undefined') {
  const initialSdkScript = document.querySelector(`script[data-sdk="show_${MONETAG_ZONE}"]`);
  if (initialSdkScript) {
    initialSdkScript.addEventListener('load', () => {
      initialSdkScript.dataset.sdkState = typeof window?.[`show_${MONETAG_ZONE}`] === 'function' ? 'ready' : 'loaded';
    }, { once: true });
    initialSdkScript.addEventListener('error', () => {
      initialSdkScript.dataset.sdkState = 'error';
    }, { once: true });
  }
}

export function completedMonetagReward(result) {
  // Monetag's documented payable completion signal; generic booleans are not proof.
  return result?.reward_event_type === 'valued';
}

function buildRewardPayload(requestVar) {
  const ymid = (typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID)
    ? globalThis.crypto.randomUUID()
    : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return { type: 'end', ymid, requestVar, timeout: 10 };
}

function normalizeRewardOutcome(res) {
  if (completedMonetagReward(res)) {
    return { completed: true, reward_event_type: 'valued', raw: res };
  }
  return {
    completed: false,
    reward_event_type: (res && typeof res === 'object' && res.reward_event_type) ? res.reward_event_type : 'closed',
    reason: 'not_completed',
    raw: res
  };
}

function waitForExistingSdk(existingScript, functionName, timeoutMs) {
  return new Promise((resolve, reject) => {
    if (typeof window !== 'undefined' && typeof window[functionName] === 'function') {
      resolve(window[functionName]);
      return;
    }
    let settled = false;
    let pollId = null;
    let timerId = null;

    const cleanup = () => {
      if (pollId) clearInterval(pollId);
      if (timerId) clearTimeout(timerId);
      existingScript.removeEventListener('load', onLoad);
      existingScript.removeEventListener('error', onError);
      if (typeof window !== 'undefined') {
        window.removeEventListener('load', onWindowLoad);
      }
    };

    const succeed = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(window[functionName]);
    };

    const fail = (message) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(message));
    };

    const checkReady = () => {
      if (typeof window !== 'undefined' && typeof window[functionName] === 'function') {
        succeed();
        return true;
      }
      if (existingScript.dataset.sdkState === 'error') {
        fail('Monetag SDK failed to load.');
        return true;
      }
      return false;
    };

    const onLoad = () => {
      if (!checkReady()) {
        existingScript.dataset.sdkState = 'loaded';
        fail('Monetag SDK unavailable.');
      }
    };
    const onError = () => {
      existingScript.dataset.sdkState = 'error';
      fail('Monetag SDK failed to load.');
    };
    const onWindowLoad = () => {
      if (!checkReady()) {
        fail('Monetag SDK unavailable.');
      }
    };

    existingScript.addEventListener('load', onLoad, { once: true });
    existingScript.addEventListener('error', onError, { once: true });
    if (typeof window !== 'undefined') {
      window.addEventListener('load', onWindowLoad, { once: true });
    }
    pollId = setInterval(() => { checkReady(); }, 50);
    timerId = setTimeout(() => fail('Monetag SDK timed out.'), timeoutMs);
  });
}

export async function showMonetagRewarded({ zone, scriptUrl, requestVar = 'quiz_reward', timeoutMs = 4500 } = {}) {
  const targetZone = zone || MONETAG_ZONE;
  const functionName = 'show_' + targetZone;
  if (!/^\d+$/.test(targetZone)) {
    return { completed: false, reward_event_type: 'error', reason: 'Invalid Monetag zone.' };
  }

  const payload = buildRewardPayload(requestVar);

  if (typeof window !== 'undefined' && typeof window[functionName] === 'function') {
    try {
      const res = await window[functionName](payload);
      return normalizeRewardOutcome(res);
    } catch (err) {
      return { completed: false, reward_event_type: 'error', reason: err?.message || 'ad_failed' };
    }
  }

  if (typeof document === 'undefined') {
    return { completed: false, reward_event_type: 'error', reason: 'Monetag SDK unavailable outside browser.' };
  }

  try {
    const existingScript = document.querySelector(`script[data-sdk="${functionName}"]`);
    if (
      existingScript &&
      !scriptUrl &&
      existingScript.dataset.sdkState !== 'error' &&
      existingScript.dataset.sdkState !== 'loaded' &&
      document.readyState !== 'complete'
    ) {
      const showExisting = await waitForExistingSdk(existingScript, functionName, timeoutMs);
      const res = await showExisting(payload);
      return normalizeRewardOutcome(res);
    }

    const targetScript = scriptUrl || 'https://libtl.com/sdk.js';
    const source = new URL(targetScript);
    if (source.protocol !== 'https:') {
      return { completed: false, reward_event_type: 'error', reason: 'Monetag SDK requires HTTPS.' };
    }

    if (!monetagPromise) {
      monetagPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.async = true;
        script.src = source.href;
        script.dataset.zone = targetZone;
        script.dataset.sdk = functionName;
        const fail = (message) => {
          clearTimeout(timer);
          script.onload = script.onerror = null;
          script.remove();
          reject(new Error(message));
        };
        const timer = setTimeout(() => fail('Monetag SDK timed out.'), timeoutMs);
        script.onload = () => {
          if (typeof window[functionName] !== 'function') {
            fail('Monetag SDK unavailable.');
            return;
          }
          clearTimeout(timer);
          resolve(window[functionName]);
        };
        script.onerror = () => fail('Monetag SDK failed to load.');
        document.head.append(script);
      }).catch((error) => {
        monetagPromise = null;
        throw error;
      });
    }

    const show = await monetagPromise;
    const res = await show(payload);
    return normalizeRewardOutcome(res);
  } catch (err) {
    monetagPromise = null;
    return { completed: false, reward_event_type: 'error', reason: err?.message || 'ad_failed' };
  }
}

export function triggerHeaderSmartlink() {
  try {
    const tg = window.Telegram?.WebApp;
    if (tg && typeof tg.openLink === 'function') {
      tg.openLink(HEADER_AD_SMARTLINK);
    } else {
      window.open(HEADER_AD_SMARTLINK, '_blank', 'noopener,noreferrer');
    }
  } catch {
    window.open(HEADER_AD_SMARTLINK, '_blank', 'noopener,noreferrer');
  }
}
