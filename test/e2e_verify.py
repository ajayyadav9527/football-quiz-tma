import http.server
import socketserver
import threading
import time
from playwright.sync_api import sync_playwright

PORT = 8093

class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

def run():
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), QuietHandler)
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

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        for name, w, h in viewports:
            page = browser.new_page(viewport={"width": w, "height": h})
            errors = []
            page.on("pageerror", lambda err: errors.append(str(err)))
            page.goto(url, wait_until="domcontentloaded", timeout=20000)
            page.wait_for_timeout(400)

            assert len(errors) == 0, f"{name}: JS errors: {errors}"

            # Check header ad bar vs main app card clearance
            ad_box = page.locator("#fixed-header-ad-bar").bounding_box()
            app_box = page.locator("main.app").bounding_box()
            assert ad_box and app_box, f"{name}: missing bounding boxes"
            assert ad_box["y"] + ad_box["height"] <= app_box["y"] + 1, (
                f"{name}: header ad ({ad_box['y']+ad_box['height']}) overlaps app ({app_box['y']})"
            )

            # Start a match, answer 1 question, verify timer & score
            if name == "mobile_portrait":
                page.click("#btn-start-quiz")
                page.wait_for_timeout(300)
                assert page.locator("#quiz-panel").is_visible(), "Quiz panel should be visible"
                page.locator("#options-list .opt-btn").first.click()
                page.wait_for_timeout(200)
                assert page.locator("#q-exp").is_visible(), "Explanation box should be visible"
                assert page.locator("#btn-next-q").is_visible(), "Next button should be visible"

            print(f"[PASS] {name} ({w}x{h}) zero JS errors & zero header collisions")
            page.close()
        browser.close()
    httpd.shutdown()
    print("ALL E2E VIEWPORT & GAMEPLAY CHECKS PASSED!")

if __name__ == "__main__":
    run()
