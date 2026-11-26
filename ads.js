// Adsterra & Monetag Dual-Network Manager (Zero-Popup Fixed Header + Rewarded TMA Ads)
let monetagPromise;

export const HEADER_AD_CREATIVES = [
  { tag: '[SPONSOR]', icon: '⚽', text: 'Free Stadium Mystery Pack: +1 Hint & +1 Extra Time!', cta: '» Claim' },
  { tag: '[FEATURED]', icon: '🏆', text: 'Top Trending Telegram Mini Apps & Football Games', cta: '» Play Now' },
  { tag: '[BONUS]', icon: '⚡', text: 'Unlock Double Points & Golden Trophy Badges', cta: '» Boost' },
  { tag: '[EVENT]', icon: '🔥', text: 'Compete for Rank #1 in Football Quiz Royale', cta: '» Join Now' }
];

export const HEADER_AD_INTERVAL_MS = 8000;
export const HEADER_AD_SMARTLINK = 'https://www.profitablecpmrate.com/fptf61s1k?key=c6c4c05ef1c8dfb208da70557431b997';
export const MONETAG_ZONE = '12360467';

export function getNextAdIndex(currentIndex, totalCount) {
  return (currentIndex + 1) % totalCount;
}

export function completedMonetagReward(result) {
  return result?.reward_event_type === 'valued' || result === true;
}

export async function showMonetagRewarded({ zone, scriptUrl } = {}) {
  const targetZone = zone || MONETAG_ZONE;
  const functionName = 'show_' + targetZone;

  if (typeof window !== 'undefined' && typeof window[functionName] === 'function') {
    try {
      const res = await window[functionName]();
      return res || { reward_event_type: 'valued' };
    } catch (err) {
      throw err;
    }
  }

  const targetScript = scriptUrl || 'https://libtl.com/sdk.js';
  if (!/^\d+$/.test(targetZone)) throw new Error('Invalid Monetag zone.');
  const source = new URL(targetScript);
  if (source.protocol !== 'https:') throw new Error('Monetag SDK requires HTTPS.');

  if (!monetagPromise) {
    monetagPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = source.href;
      script.dataset.zone = targetZone;
      script.dataset.sdk = functionName;
      const fail = (message) => {
        clearTimeout(timer);
        script.onload = script.onerror = null;
        script.remove();
        reject(new Error(message));
      };
      const timer = setTimeout(() => fail('Monetag SDK timed out.'), 6000);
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
  return show({ type: 'end', ymid: crypto.randomUUID(), requestVar: 'quiz_revive', timeout: 10 });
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
