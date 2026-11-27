import http.server
import json
import os
import re
import socketserver
import threading
import time
from playwright.sync_api import sync_playwright

PORT = 8093
REPO_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=REPO_DIR, **kwargs)

    def log_message(self, format, *args):
        pass


INIT_SPY_SCRIPT = """
(() => {
  window.__e2eSpies = {
    openCalls: [],
    tgOpenLinkCalls: [],
    tgOpenTelegramLinkCalls: [],
    tgShareToStoryCalls: [],
    copiedText: '',
    dialogs: []
  };
  window.open = (url, target, features) => {
    window.__e2eSpies.openCalls.push(String(url || ''));
    return null;
  };
  window.alert = (m) => { window.__e2eSpies.dialogs.push({ type: 'alert', msg: String(m) }); };
  window.confirm = (m) => { window.__e2eSpies.dialogs.push({ type: 'confirm', msg: String(m) }); return false; };
  window.prompt = (m) => { window.__e2eSpies.dialogs.push({ type: 'prompt', msg: String(m) }); return null; };
  window.Telegram = {
    WebApp: {
      ready: () => {},
      expand: () => {},
      initDataUnsafe: { user: { username: 'e2e_tester' } },
      openLink: (url) => { window.__e2eSpies.tgOpenLinkCalls.push(String(url || '')); },
      openTelegramLink: (url) => { window.__e2eSpies.tgOpenTelegramLinkCalls.push(String(url || '')); },
      shareToStory: (media, params) => {
        window.__e2eSpies.tgShareToStoryCalls.push({ media, params });
      }
    }
  };
})();
"""


COLLISION_CHECK_JS = """
() => {
  const vw = window.innerWidth;
  const overflow = document.documentElement.scrollWidth > vw + 1;
  const header = document.getElementById('fixed-header-ad-bar');
  const hRect = header ? header.getBoundingClientRect() : null;

  // Check zero social bars & only header is fixed
  const forbiddenSelectors = ['#asr-ad-social-bar', '#monetag-ipp-slot', '#adblock-detector-badge', '#ad-mobile-footer-wrapper'];
  const visibleForbidden = forbiddenSelectors.filter((sel) => {
    const el = document.querySelector(sel);
    if (!el) return false;
    const st = getComputedStyle(el);
    return st.display !== 'none' && st.visibility !== 'hidden' && el.offsetWidth > 0 && el.offsetHeight > 0;
  });

  const fixedEls = Array.from(document.querySelectorAll('*')).filter((el) => {
    const st = getComputedStyle(el);
    return st.position === 'fixed' && st.display !== 'none' && st.visibility !== 'hidden';
  }).map((el) => el.id || el.className || el.tagName);

  // Pairwise bounding-box collision check among visible interactive/HUD elements
  const candidates = Array.from(document.querySelectorAll(
    'main.app button, main.app a.promo-link, main.app .scoreline, main.app .mission-bar, main.app .streak-day'
  )).filter((el) => {
    if (el.closest('[hidden]')) return false;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden') return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  });

  const collisions = [];
  for (let i = 0; i < candidates.length; i++) {
    const a = candidates[i].getBoundingClientRect();
    if (hRect && a.top < hRect.bottom - 1 && a.bottom > hRect.top + 1) {
      collisions.push(`header overlaps ${candidates[i].id || candidates[i].className}`);
    }
    for (let j = i + 1; j < candidates.length; j++) {
      // Skip parent/child containment
      if (candidates[i].contains(candidates[j]) || candidates[j].contains(candidates[i])) continue;
      const b = candidates[j].getBoundingClientRect();
      const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (overlapX > 2 && overlapY > 2) {
        collisions.push(`${candidates[i].id || candidates[i].textContent.slice(0, 15)} overlaps ${candidates[j].id || candidates[j].textContent.slice(0, 15)}`);
      }
    }
  }

  return { overflow, visibleForbidden, fixedEls, collisions };
}
"""


def assert_layout_clean(page, label):
    res = page.evaluate(COLLISION_CHECK_JS)
    assert not res["overflow"], f"{label}: horizontal overflow detected"
    assert len(res["visibleForbidden"]) == 0, f"{label}: forbidden ad bar visible: {res['visibleForbidden']}"
    assert res["fixedEls"] == ["fixed-header-ad-bar"], f"{label}: unexpected fixed elements: {res['fixedEls']}"
    assert len(res["collisions"]) == 0, f"{label}: collisions: {res['collisions']}"


def run():
    httpd = ReusableTCPServer(("127.0.0.1", PORT), QuietHandler)
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    url = f"http://127.0.0.1:{PORT}/index.html"

    viewports = [
        ("desktop", 1920, 1080),
        ("tablet", 768, 1024),
        ("mobile_portrait", 390, 844),
        ("mobile_landscape", 844, 390),
        ("compact_mobile", 320, 568),
    ]

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)

            # 1. Viewport, non-blocking load, R2 & R3 layout/collision checks across all 5 viewports
            for name, w, h in viewports:
                context = browser.new_context(viewport={"width": w, "height": h})
                page = context.new_page()
                page.add_init_script(INIT_SPY_SCRIPT)
                errors = []
                page.on("pageerror", lambda err: errors.append(str(err)))

                # Abort external SDKs to verify async non-blocking <5s DOMContentLoaded
                def handle_libtl(route):
                    time.sleep(0.05)
                    route.abort()

                page.route(re.compile(r"libtl\.com"), handle_libtl)
                page.route(re.compile(r"telegram\.org"), lambda r: r.abort())

                t0 = time.monotonic()
                page.goto(url, wait_until="domcontentloaded", timeout=5000)
                load_elapsed = time.monotonic() - t0
                assert load_elapsed < 5.0, f"{name}: load blocked ({load_elapsed:.2f}s)"
                page.wait_for_timeout(400)

                assert len(errors) == 0, f"{name}: JS errors: {errors}"

                # Zero unprompted popups / dialogs on load + idle
                spies = page.evaluate("window.__e2eSpies")
                assert len(spies["openCalls"]) == 0, f"{name}: unprompted window.open: {spies['openCalls']}"
                assert len(spies["tgOpenLinkCalls"]) == 0, f"{name}: unprompted tg.openLink: {spies['tgOpenLinkCalls']}"
                assert len(spies["tgOpenTelegramLinkCalls"]) == 0, f"{name}: unprompted tg.openTelegramLink"
                assert len(spies["dialogs"]) == 0, f"{name}: dialogs fired: {spies['dialogs']}"

                # R2 check
                meta_content = page.get_attribute('meta[name="monetag"]', "content")
                assert meta_content == "4c82b2bde24b3d6a6930e54f5bb74228", f"{name}: Monetag meta mismatch"
                sdk_async = page.get_attribute('script[data-sdk="show_12360467"]', "async")
                assert sdk_async is not None, f"{name}: Monetag SDK script missing async attribute"

                ad_box = page.locator("#fixed-header-ad-bar").bounding_box()
                app_box = page.locator("main.app").bounding_box()
                assert ad_box and app_box, f"{name}: missing bounding boxes"
                assert ad_box["y"] + ad_box["height"] <= app_box["y"] + 1, (
                    f"{name}: header ad ({ad_box['y']+ad_box['height']}) overlaps app ({app_box['y']})"
                )

                assert_layout_clean(page, f"{name} lobby")

                # Check Armory & Records tabs layout cleanly too
                page.click('.tab[data-view="armory"]')
                page.wait_for_timeout(150)
                assert_layout_clean(page, f"{name} armory")

                page.click('.tab[data-view="records"]')
                page.wait_for_timeout(150)
                assert_layout_clean(page, f"{name} records")

                page.click('.tab[data-view="play"]')
                page.wait_for_timeout(150)

                print(f"[PASS] {name} ({w}x{h}) non-blocking ({load_elapsed:.2f}s), zero JS errors, zero collisions")
                context.close()

            # 2. Full F1-F5 functional & strict ad-gating E2E flow on mobile_portrait
            context = browser.new_context(viewport={"width": 390, "height": 844})
            page = context.new_page()
            page.add_init_script(INIT_SPY_SCRIPT)
            errors = []
            page.on("pageerror", lambda err: errors.append(str(err)))
            page.route(re.compile(r"libtl\.com"), lambda r: r.abort())
            page.route(re.compile(r"telegram\.org"), lambda r: r.abort())

            page.goto(url, wait_until="domcontentloaded", timeout=5000)
            page.wait_for_timeout(200)

            # Test header smartlink click (explicit user action -> allowed)
            page.click("#fixed-header-ad-bar")
            spies = page.evaluate("window.__e2eSpies")
            assert len(spies["tgOpenLinkCalls"]) == 1 and "profitablecpmrate.com" in spies["tgOpenLinkCalls"][0], (
                f"Header smartlink failed: {spies}"
            )
            page.evaluate("window.__e2eSpies.tgOpenLinkCalls = []; window.__e2eSpies.openCalls = [];")

            # Cross-promo strip links in lobby
            page.click('#lobby-panel a[data-promo="orbit"]')
            page.click('#lobby-panel a[data-promo="serpent"]')
            tg_links = page.evaluate("window.__e2eSpies.tgOpenTelegramLinkCalls")
            assert "https://t.me/OrbitMergeAjayBot?startapp=from_quiz" in tg_links
            assert "https://t.me/ApexSerpent3DRoyaleBot?startapp=from_quiz" in tg_links
            page.evaluate("window.__e2eSpies.tgOpenTelegramLinkCalls = [];")

            # Start 5-question Daily Blitz
            page.click("#btn-daily-blitz")
            page.wait_for_timeout(200)
            assert page.locator("#quiz-panel").is_visible()
            assert_layout_clean(page, "mobile_portrait quiz")

            # Load questions map via dynamic ES import to pick deterministic right/wrong answers
            questions_data = page.evaluate("""
                () => import('./questions.js').then(m => {
                    const map = {};
                    for (const q of m.QUESTIONS) map[q.q] = q.ans;
                    return map;
                })
            """)

            # Q1: Answer CORRECTLY -> build 1x streak & score > 0
            q1_text = page.locator("#q-text").text_content()
            q1_ans = questions_data[q1_text]
            page.locator("#options-list .opt-btn").nth(q1_ans).click()
            page.wait_for_timeout(150)
            assert "1x" in page.locator("#q-streak").text_content()
            score_after_q1 = int(page.locator("#hud-score").text_content())
            assert score_after_q1 > 0
            page.click("#btn-next-q")
            page.wait_for_timeout(150)

            # Q2: Answer WRONGLY -> streak resets to 0x, #btn-revive-ad offers Streak Shield
            q2_text = page.locator("#q-text").text_content()
            q2_wrong = (questions_data[q2_text] + 1) % 4
            page.locator("#options-list .opt-btn").nth(q2_wrong).click()
            page.wait_for_timeout(150)
            assert "0x" in page.locator("#q-streak").text_content()
            assert page.locator("#btn-revive-ad").is_visible()
            assert "STREAK SHIELD (1x)" in page.locator("#btn-revive-ad").text_content()

            # Test REJECTED ad -> ZERO points, ZERO streak restore, ZERO Smartlink popup
            page.evaluate("() => { window.show_12360467 = async () => ({ reward_event_type: 'closed' }); }")
            page.click("#btn-revive-ad")
            page.wait_for_timeout(150)
            assert int(page.locator("#hud-score").text_content()) == score_after_q1, "Rejected ad must not grant revive points"
            assert "0x" in page.locator("#q-streak").text_content(), "Rejected ad must not restore streak"
            assert page.locator("#toast-banner").is_visible(), "Toast feedback should appear on incomplete ad"
            assert len(page.evaluate("window.__e2eSpies.tgOpenLinkCalls")) == 0, "Rejected ad must not fire Smartlink"
            assert len(page.evaluate("window.__e2eSpies.openCalls")) == 0, "Rejected ad must not call window.open"

            # Test THROWING ad -> ZERO points, ZERO popup
            page.evaluate("() => { window.show_12360467 = async () => { throw new Error('ad error'); }; }")
            page.click("#btn-revive-ad")
            page.wait_for_timeout(150)
            assert int(page.locator("#hud-score").text_content()) == score_after_q1
            assert len(page.evaluate("window.__e2eSpies.tgOpenLinkCalls")) == 0

            # Test VALUED ad -> +150 PTS + Streak Shield restores 1x!
            page.evaluate("() => sessionStorage.removeItem('football_quiz_rewarded_last_valued_ts')")
            page.evaluate("() => { window.show_12360467 = async () => ({ reward_event_type: 'valued' }); }")
            page.click("#btn-revive-ad")
            page.wait_for_timeout(150)
            assert int(page.locator("#hud-score").text_content()) == score_after_q1 + 150
            assert "1x" in page.locator("#q-streak").text_content(), "Streak Shield should restore 1x streak"
            assert not page.locator("#btn-revive-ad").is_visible()

            # Q3..Q5: miss Q3 to verify 1x/match revive cap, then answer Q4-Q5
            page.click("#btn-next-q")
            page.wait_for_timeout(100)
            q3_text = page.locator("#q-text").text_content()
            page.locator("#options-list .opt-btn").nth((questions_data[q3_text] + 1) % 4).click()
            page.wait_for_timeout(100)
            assert not page.locator("#btn-revive-ad").is_visible(), "Revive must be capped at 1x per match"

            for _ in range(2):
                page.click("#btn-next-q")
                page.wait_for_timeout(100)
                qt = page.locator("#q-text").text_content()
                page.locator("#options-list .opt-btn").nth(questions_data[qt]).click()
                page.wait_for_timeout(100)

            page.click("#btn-next-q")
            page.wait_for_timeout(200)
            assert page.locator("#result-panel").is_visible()
            assert_layout_clean(page, "mobile_portrait result")

            # Post-match 2x Score strict gating
            pre_double_text = page.locator("#res-final-score").text_content()
            pre_double_score = int(pre_double_text.split()[0])
            page.evaluate("() => { window.show_12360467 = async () => ({ completed: false }); }")
            page.click("#btn-double-score")
            page.wait_for_timeout(150)
            assert page.locator("#res-final-score").text_content() == pre_double_text

            page.evaluate("() => { window.show_12360467 = async () => ({ completed: true }); }")
            page.click("#btn-double-score")
            page.wait_for_timeout(150)
            assert page.locator("#res-final-score").text_content() == pre_double_text

            page.evaluate("() => sessionStorage.removeItem('football_quiz_rewarded_last_valued_ts')")
            page.evaluate("() => { window.show_12360467 = async () => ({ reward_event_type: 'valued' }); }")
            page.click("#btn-double-score")
            page.wait_for_timeout(150)
            assert page.locator("#res-final-score").text_content() == f"{pre_double_score * 2} PTS"
            assert page.locator("#btn-double-score").is_disabled()

            # Share to Story + Share Result link + Play Again zero-popup check
            assert page.locator("#btn-share-story").is_visible()
            page.click("#btn-share-story")
            story_calls = page.evaluate("window.__e2eSpies.tgShareToStoryCalls")
            assert len(story_calls) == 1 and "startapp=beat_" in story_calls[0]["params"]["widget_link"]["url"]

            page.evaluate("window.__e2eSpies.tgOpenTelegramLinkCalls = [];")
            page.click("#btn-share-result")
            share_links = page.evaluate("window.__e2eSpies.tgOpenTelegramLinkCalls")
            assert len(share_links) == 1 and "startapp%3Dbeat_" in share_links[0]

            page.evaluate("window.__e2eSpies.tgOpenLinkCalls = [];")
            page.click("#btn-share-whatsapp")
            whatsapp_links = page.evaluate("window.__e2eSpies.tgOpenLinkCalls")
            assert len(whatsapp_links) == 1 and "api.whatsapp.com/send?text=" in whatsapp_links[0] and "%3Fbeat%3D" in whatsapp_links[0]

            page.evaluate("window.__e2eSpies.tgOpenLinkCalls = [];")
            page.click("#btn-share-x")
            x_links = page.evaluate("window.__e2eSpies.tgOpenLinkCalls")
            assert len(x_links) == 1 and "twitter.com/intent/tweet" in x_links[0] and "%3Fbeat%3D" in x_links[0]

            page.evaluate("""() => {
              Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
                writeText: async text => { window.__e2eSpies.copiedText = String(text); }
              }});
            }""")
            page.click("#btn-copy-challenge")
            copied_link = page.evaluate("window.__e2eSpies.copiedText")
            assert "football-quiz-tma/" in copied_link and "?beat=" in copied_link

            page.evaluate("window.__e2eSpies.openCalls = []; window.__e2eSpies.tgOpenLinkCalls = [];")
            page.click("#btn-play-again")
            page.wait_for_timeout(150)
            assert page.locator("#lobby-panel").is_visible()
            assert len(page.evaluate("window.__e2eSpies.openCalls")) == 0
            assert len(page.evaluate("window.__e2eSpies.tgOpenLinkCalls")) == 0

            # 7-Day Login Streak claim + 2x boost
            page.click("#btn-claim-streak")
            page.wait_for_timeout(150)
            assert page.locator("#btn-claim-streak").is_disabled()
            assert page.locator("#btn-streak-2x-ad").is_visible()
            page.evaluate("() => sessionStorage.removeItem('football_quiz_rewarded_last_valued_ts')")
            page.click("#btn-streak-2x-ad")
            page.wait_for_timeout(150)
            assert not page.locator("#btn-streak-2x-ad").is_visible()

            # Armory: 2x Daily Supply, Sponsor Drop, Theme 24h Ad Trial
            page.click('.tab[data-view="armory"]')
            page.wait_for_timeout(150)
            hints_before = int(page.locator("#inv-hints").text_content())
            page.evaluate("() => { window.show_12360467 = async () => undefined; }")
            page.click("#btn-sponsor-drop")
            page.wait_for_timeout(150)
            assert int(page.locator("#inv-hints").text_content()) == hints_before, "Undefined ad return must NOT grant sponsor drop"

            page.evaluate("() => sessionStorage.removeItem('football_quiz_rewarded_last_valued_ts')")
            page.evaluate("() => { window.show_12360467 = async () => ({ reward_event_type: 'valued' }); }")
            page.click("#btn-sponsor-drop")
            page.wait_for_timeout(150)
            assert int(page.locator("#inv-hints").text_content()) == hints_before + 1

            page.evaluate("() => sessionStorage.removeItem('football_quiz_rewarded_last_valued_ts')")
            page.click("#btn-daily-supply-2x")
            page.wait_for_timeout(150)
            assert int(page.locator("#inv-hints").text_content()) == hints_before + 3

            # Theme 24h ad trial (strictly gated)
            page.evaluate("() => sessionStorage.removeItem('football_quiz_rewarded_last_valued_ts')")
            page.evaluate("() => { window.show_12360467 = async () => ({ reward_event_type: 'closed' }); }")
            page.click('button[data-theme-id="emerald_pitch"]')
            page.wait_for_timeout(150)
            assert page.evaluate("document.body.dataset.theme || ''") == "", "Closed ad must not activate theme trial"

            page.evaluate("() => { window.show_12360467 = async () => ({ completed: true }); }")
            page.click('button[data-theme-id="emerald_pitch"]')
            page.wait_for_timeout(150)
            assert page.evaluate("document.body.dataset.theme || ''") == "", "Generic completion must not activate theme trial"

            page.evaluate("() => sessionStorage.removeItem('football_quiz_rewarded_last_valued_ts')")
            page.evaluate("() => { window.show_12360467 = async () => ({ reward_event_type: 'valued' }); }")
            page.click('button[data-theme-id="emerald_pitch"]')
            page.wait_for_timeout(150)
            assert page.evaluate("document.body.dataset.theme") == "emerald_pitch"

            # Reload and verify persistence + missed-day streak repair + daily mission surfacing
            page.evaluate("""
                () => {
                    const s = JSON.parse(localStorage.getItem('apex_football_quiz_v1'));
                    s.missionIdx = 5;
                    s.loginStreak = { count: 3, lastClaimDay: '2020-01-01', lastDoubleDay: '', brokenCount: 0 };
                    localStorage.setItem('apex_football_quiz_v1', JSON.stringify(s));
                }
            """)
            page.reload(wait_until="domcontentloaded", timeout=5000)
            page.wait_for_timeout(200)
            assert page.evaluate("document.body.dataset.theme") == "emerald_pitch"
            assert "Daily:" in page.locator("#mission-title").text_content() or "Daily Hat-Trick" in page.locator("#mission-title").text_content()
            assert page.locator("#btn-streak-repair-ad").is_visible()
            page.evaluate("() => sessionStorage.removeItem('football_quiz_rewarded_last_valued_ts')")
            page.evaluate("() => { window.show_12360467 = async () => ({ reward_event_type: 'valued' }); }")
            page.click("#btn-streak-repair-ad")
            page.wait_for_timeout(150)
            assert "CLAIM DAY 4" in page.locator("#btn-claim-streak").text_content()

            # Challenge banner check: ?beat=450 shows, ?beat=from_serpent3d does NOT show
            page.goto(f"{url}?beat=450", wait_until="domcontentloaded", timeout=5000)
            assert page.locator("#challenge-banner").is_visible()
            assert page.locator("#challenge-target").text_content() == "450"

            page.goto(f"{url}?beat=from_serpent3d", wait_until="domcontentloaded", timeout=5000)
            assert not page.locator("#challenge-banner").is_visible()

            assert len(errors) == 0, f"Functional flow JS errors: {errors}"
            context.close()

            # 3. Iteration 2 Regression Tests:
            #    (a) 320x568 #result-panel overflow with #btn-double-score visible
            #    (b) Async ad races (Daily Supply 2x, 2x Score cross-match, Revive Next-Q)
            #    (c) Corrupt localStorage boot safety
            ctx_320 = browser.new_context(viewport={"width": 320, "height": 568})
            p_320 = ctx_320.new_page()
            p_320.add_init_script(INIT_SPY_SCRIPT)
            p_320_errors = []
            p_320.on("pageerror", lambda err: p_320_errors.append(str(err)))
            p_320.route(re.compile(r"libtl\.com"), lambda r: r.abort())
            p_320.route(re.compile(r"telegram\.org"), lambda r: r.abort())
            p_320.goto(url, wait_until="domcontentloaded", timeout=5000)
            p_320.wait_for_timeout(150)

            q_map_320 = p_320.evaluate("""
                () => import('./questions.js').then(m => {
                    const map = {};
                    for (const q of m.QUESTIONS) map[q.q] = q.ans;
                    return map;
                })
            """)
            p_320.click("#btn-daily-blitz")
            p_320.wait_for_timeout(100)
            for idx in range(5):
                qt = p_320.locator("#q-text").text_content()
                p_320.locator("#options-list .opt-btn").nth(q_map_320[qt]).click()
                p_320.wait_for_timeout(60)
                p_320.click("#btn-next-q")
                p_320.wait_for_timeout(60)

            assert p_320.locator("#result-panel").is_visible()
            assert p_320.locator("#btn-double-score").is_visible()
            assert p_320.evaluate("document.documentElement.scrollWidth <= 320"), "320x568 result-panel overflowed"
            assert_layout_clean(p_320, "compact_mobile result")
            assert len(p_320_errors) == 0, f"320x568 result errors: {p_320_errors}"
            ctx_320.close()

            # (b) & (c) Async ad race & corrupt localStorage checks on 390x844
            ctx_race = browser.new_context(viewport={"width": 390, "height": 844})
            p_race = ctx_race.new_page()
            p_race.add_init_script(INIT_SPY_SCRIPT)
            race_errors = []
            p_race.on("pageerror", lambda err: race_errors.append(str(err)))
            p_race.route(re.compile(r"libtl\.com"), lambda r: r.abort())
            p_race.route(re.compile(r"telegram\.org"), lambda r: r.abort())
            p_race.goto(url, wait_until="domcontentloaded", timeout=5000)
            p_race.wait_for_timeout(150)

            # Race 1: #btn-daily-supply-2x in-flight + #btn-daily-supply + second #btn-daily-supply-2x + theme trial
            p_race.click('.tab[data-view="armory"]')
            p_race.wait_for_timeout(100)
            hints_start = int(p_race.locator("#inv-hints").text_content())
            p_race.evaluate("""
                () => {
                    window.__adCalls = 0;
                    window.show_12360467 = () => new Promise((resolve) => {
                        window.__adCalls += 1;
                        setTimeout(() => resolve({ reward_event_type: 'valued' }), 250);
                    });
                }
            """)
            p_race.click("#btn-daily-supply-2x")
            p_race.wait_for_timeout(50)
            assert p_race.locator("#btn-daily-supply-2x").is_disabled()
            p_race.click("#btn-daily-supply")
            p_race.evaluate("""
                () => {
                    document.getElementById('btn-daily-supply-2x').click();
                    const tBtn = document.querySelector('button[data-theme-id="emerald_pitch"]');
                    if (tBtn) tBtn.click();
                }
            """)
            p_race.wait_for_timeout(350)
            assert p_race.evaluate("window.__adCalls") == 1, "Concurrent rewarded ad calls must be blocked"
            hints_after_race1 = int(p_race.locator("#inv-hints").text_content())
            assert hints_after_race1 - hints_start <= 2, f"Daily supply exceeded +2 cap: {hints_start}->{hints_after_race1}"

            # Race 2: #btn-double-score in-flight + #btn-play-again -> #btn-daily-blitz -> Q1
            p_race.click('.tab[data-view="play"]')
            p_race.wait_for_timeout(100)
            q_map_race = p_race.evaluate("""
                () => import('./questions.js').then(m => {
                    const map = {};
                    for (const q of m.QUESTIONS) map[q.q] = q.ans;
                    return map;
                })
            """)
            p_race.click("#btn-daily-blitz")
            p_race.wait_for_timeout(80)
            for _ in range(5):
                qt = p_race.locator("#q-text").text_content()
                p_race.locator("#options-list .opt-btn").nth(q_map_race[qt]).click()
                p_race.wait_for_timeout(50)
                p_race.click("#btn-next-q")
                p_race.wait_for_timeout(50)
            assert p_race.locator("#result-panel").is_visible()
            p_race.click("#btn-double-score")
            p_race.wait_for_timeout(40)
            p_race.click("#btn-play-again")
            p_race.wait_for_timeout(40)
            p_race.click("#btn-daily-blitz")
            p_race.wait_for_timeout(60)
            qt_new = p_race.locator("#q-text").text_content()
            p_race.locator("#options-list .opt-btn").nth(q_map_race[qt_new]).click()
            p_race.wait_for_timeout(40)
            new_q1_score = int(p_race.locator("#hud-score").text_content())
            p_race.wait_for_timeout(320)
            assert int(p_race.locator("#hud-score").text_content()) == new_q1_score, "Stale 2x ad corrupted new match score"

            # Race 3: #btn-revive-ad in-flight + #btn-next-q
            p_race.click("#btn-next-q")
            p_race.wait_for_timeout(60)
            qt_miss = p_race.locator("#q-text").text_content()
            p_race.locator("#options-list .opt-btn").nth((q_map_race[qt_miss] + 1) % 4).click()
            p_race.wait_for_timeout(60)
            assert p_race.locator("#btn-revive-ad").is_visible()
            score_before_revive = int(p_race.locator("#hud-score").text_content())
            p_race.click("#btn-revive-ad")
            p_race.wait_for_timeout(40)
            p_race.click("#btn-next-q")
            p_race.wait_for_timeout(320)
            assert int(p_race.locator("#hud-score").text_content()) == score_before_revive, "Stale revive ad mutated score"
            assert "0x" in p_race.locator("#q-streak").text_content(), "Stale revive ad mutated next question streak"
            assert not p_race.locator("#q-exp").is_visible(), "Stale revive ad mutated next question explanation"

            # Corrupt localStorage boot check
            p_race.evaluate("""
                () => {
                    localStorage.setItem('apex_football_quiz_v1', JSON.stringify({
                        missionIdx: -1,
                        hints: null,
                        times: '',
                        best: -50,
                        games: -2,
                        loginStreak: { count: -5 }
                    }));
                }
            """)
            p_race.reload(wait_until="domcontentloaded", timeout=5000)
            p_race.wait_for_timeout(150)
            assert len(race_errors) == 0, f"Corrupt localStorage / race JS errors: {race_errors}"
            assert p_race.locator("#hud-best").text_content() == "0"
            assert p_race.locator("#cnt-hint").text_content() == "2"
            assert p_race.locator("#cnt-time").text_content() == "2"
            assert "Mission 1" in p_race.locator("#mission-title").text_content()
            ctx_race.close()
            print("[PASS] Iteration 2 regressions (320x568 result overflow, async ad races, corrupt localStorage) verified!")

            browser.close()
            print("[PASS] Full F1-F5 strict ad gating, retention, themes, cross-promo & virality verified!")
    finally:
        httpd.shutdown()
    print("ALL E2E VIEWPORT & GAMEPLAY CHECKS PASSED!")


if __name__ == "__main__":
    run()
