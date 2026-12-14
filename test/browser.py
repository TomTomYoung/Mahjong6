"""Exercise the static build with Python Playwright and local Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


root = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(root)))
url = f'http://127.0.0.1:{server.server_port}/'
Thread(target=server.serve_forever, daemon=True).start()


def check(page):
    def fits():
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert page.locator('.lesson-guide').evaluate(
            'e => e.getBoundingClientRect().bottom <= innerHeight'), page.viewport_size

    page.goto(url)
    page.tap('button.south')
    page.wait_for_selector('.table')
    page.tap('nav [data-nav=archive]')
    page.wait_for_selector('.record-row')
    page.goto(url + '?practice=high-direct&reach=0')
    page.wait_for_selector('.lesson-setup')
    assert page.is_checked('[name=source][value="3"]')
    assert page.is_checked('[name=wait][value=high]')
    assert page.is_checked('[name=reach][value="0"]')
    page.tap('.lesson-setup button')
    for i, (variant, reach, points, gap) in enumerate([
        ('high-direct', False, '3,900', '＋2,300'),
        ('high-direct', True, '7,700', '＋9,900'),
        ('low-direct', True, '2,000', '−1,500'),
        ('low-direct', False, '1,000', '−3,500'),
        ('low', False, '1,000', '−4,500'),
        ('low', True, '2,000', '−3,500'),
        ('high', True, '7,700', '＋2,200'),
        ('high', False, '3,900', '−1,600'),
    ]):
        face = '五索' if variant.startswith('high') else '二索'
        person = '椿' if variant.endswith('-direct') else '蒼井'
        if i:
            name = face + '・' + person + ('・リーチ' if reach else '・ダマ')
            page.tap('.compare-grid button[aria-label^="' + name + '"]')
        page.wait_for_selector('.lesson-guide button')
        assert ('リーチ' in page.inner_text('.lesson-guide button')) == reach
        fits()
        page.tap('.lesson-guide button')
        page.wait_for_selector('.lesson-guide button')
        assert '北' in page.inner_text('.lesson-guide button')
        fits()
        if not i:
            # Simulate the old layout where the single pointer referenced practice.
            page.tap('nav [data-nav=archive]')
            page.wait_for_selector('.record-row')
            await_migration = """async () => {
              const {getMeta, setMeta} = await import('./src/storage.js');
              await setMeta('active', await getMeta('training'));
              await setMeta('training', null);
            }"""
            page.evaluate(await_migration)
            page.reload()
            page.wait_for_selector('.resume-training')
            assert '半荘戦' in page.inner_text('.feature')
            page.tap('.resume-training')
            assert '北' in page.inner_text('.lesson-guide button')
        page.tap('.lesson-guide button')
        page.wait_for_selector('.win-button')
        assert person + 'の' + face in page.inner_text('.lesson-guide')
        fits()
        page.tap('.win-button')
        page.wait_for_selector('.compare-grid')
        assert points in page.inner_text('.result-total')
        assert gap in page.inner_text('.compare-grid [aria-current]')
        assert '＋' + points in page.inner_text('#result .score-grid')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.get_by_text('最終順位へ', exact=True).tap()
    page.get_by_text('卓を離れる', exact=True).tap()
    page.tap('nav [data-nav=archive]')
    page.wait_for_selector('.record-row')
    assert page.locator('.record-row').count() == 9
    page.reload()
    page.wait_for_selector('.feature')
    assert '半荘戦' in page.inner_text('.feature')
    assert not page.locator('.resume-training').count()
    page.tap('.play-cta')
    assert page.inner_text('.game-heading h1') == '半荘戦'
    print('OK', page.viewport_size)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    errors = []
    for w, h in [(320, 640), (375, 760), (1280, 720)]:
        page = browser.new_page(viewport={'width': w, 'height': h}, has_touch=True,
                                is_mobile=w < 660, locale='ja-JP', reduced_motion='reduce')
        page.set_default_timeout(8000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        check(page)
        page.close()
    browser.close()
    assert not errors, errors
server.shutdown()
