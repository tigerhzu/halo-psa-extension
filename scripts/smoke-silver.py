"""Exercise Silver in the unpacked extension with a synthetic, offline ticket list."""
import os
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root = Path(os.environ.get('HPX_TEST_ROOT', Path(__file__).resolve().parents[1])).resolve()
fixture = """<!doctype html><style>
body {margin:0;font:15px system-ui}
.mainview {position:absolute;inset:50px 0 0 280px;padding:16px}
#halo-tree {position:absolute;inset:0 auto 0 0;width:280px}
#halo-nav {position:absolute;inset:0 0 auto 280px;height:50px}
.treeviewnode,.rt-th,.rt-td,#halo-nav {padding:14px;box-sizing:border-box}
</style>
<div class="app-container theme-light">
<div id="halo-tree"><div class="treeviewnode">Tickets by Team</div>
<div class="treeviewnode selected"><span class="nodetitle">Team A</span></div></div>
<div id="halo-nav">Tickets</div>
<main class="container-full mainview">
<div class="ReactTable"><div class="rt-thead -header"><div class="rt-th">Summary</div></div>
<div class="rt-tbody"><div class="rt-tr-group table-tr"><div class="rt-td">Example</div></div></div>
</div></main></div>"""

with tempfile.TemporaryDirectory() as profile, sync_playwright() as pw:
    context = pw.chromium.launch_persistent_context(profile, headless=True, channel='chromium',
        executable_path=os.environ.get('CHROME_PATH') or pw.chromium.executable_path,
        args=[f'--disable-extensions-except={root}', f'--load-extension={root}', '--enable-unsafe-swiftshader'])
    try:
        worker = next(iter(context.service_workers), None) or context.wait_for_event('serviceworker')
        options = context.new_page()
        options.goto(f"chrome-extension://{worker.url.split('/')[2]}/src/options/options.html")
        options.wait_for_selector('#silverControls button', state='attached')
        options.locator('#theme').select_option('silver')
        options.locator('#silverControls button[value=midnight]').click()
        options.wait_for_function("""async () =>
            (await chrome.storage.local.get('hpx_settings')).hpx_settings.silverPalette === 'midnight'""")
        worker.evaluate("""async () => {
          const {hpx_settings} = await chrome.storage.local.get('hpx_settings');
          await chrome.storage.local.set({hpx_settings:{...hpx_settings, petHidden:true, onboardingVersion:99}});
        }""")
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.route('https://fixture.halopsa.com/**', lambda route: route.fulfill(content_type='text/html', body=fixture))
        page.goto('https://fixture.halopsa.com/tickets')
        html = page.locator('html')
        expect(html).to_have_attribute('data-hpx-theme', 'silver')
        expect(html).to_have_attribute('data-hpx-silver', 'midnight')
        bolt = page.locator('.hpx-silver-lightning')
        expect(bolt).to_be_visible()
        assert bolt.get_attribute('data-static') is None, 'WebGL 2 shader did not link'
        expect(bolt).to_have_css('pointer-events', 'none')
        assert bolt.bounding_box()['y'] >= page.locator('.ReactTable').evaluate('t => t.getBoundingClientRect().bottom')
        page.mouse.click(720, 420)
        page.locator('[data-hpx-sidebar-control="color"]').click()
        for palette in ['pearl', 'titanium', 'midnight']:
            page.locator(f'.hpx-silver-controls button[value={palette}]').click()
            expect(html).to_have_attribute('data-hpx-silver', palette)
            expect(options.locator(f'#silverControls button[value={palette}]')).to_have_attribute('aria-pressed', 'true')
            expect(bolt).to_have_count(1)
        page.locator('.hpx-silver-controls button[value="0"]').click()
        expect(bolt).to_have_count(0)
        page.locator('.hpx-silver-controls button[value="3"]').click()
        expect(bolt).to_be_visible()
        page.locator('.hpx-silver-controls button[value=false]').click()
        expect(html).to_have_attribute('data-hpx-silver-still', '')
        page.keyboard.press('Escape')
        quiet = page.locator('[data-hpx-sidebar-control="quiet"]')
        quiet.click()
        expect(bolt).to_have_count(0)
        quiet.click()
        expect(bolt).to_be_visible()
        page.locator('main').evaluate("m => m.insertAdjacentHTML('beforeend','<div class=details_page_title>Detail</div>')")
        expect(bolt).to_have_count(0)
        page.locator('.details_page_title').evaluate('d => d.remove()')
        expect(bolt).to_be_visible()
        page.locator('.rt-td').evaluate("d => d.style.height = '900px'")
        expect(bolt).to_have_count(0)
        page.locator('.rt-td').evaluate("d => d.style.height = ''")
        expect(bolt).to_be_visible()
        page.evaluate("history.pushState({}, '', '/projects'); document.querySelector('main').append('x')")
        expect(bolt).to_have_count(0)
        page.go_back()
        expect(bolt).to_be_visible()
        options.reload()
        expect(options.locator('#theme')).to_have_value('silver')
        expect(options.locator('#silverControls button[value="3"]')).to_have_attribute('aria-pressed', 'true')
        expect(options.locator('#silverControls button[value=false]')).to_have_attribute('aria-pressed', 'true')
        for theme in ['default', 'cute-ios', 'silver']:
            options.locator('#theme').select_option(theme)
            expect(html).to_have_attribute('data-hpx-theme', theme)
            expect(bolt).to_have_count(int(theme == 'silver'))
        assert worker.evaluate("async()=> (await chrome.storage.local.get('hpx_settings')).hpx_settings.petHidden")
        assert not errors, errors
        print('PASS: Silver palette, WebGL, motion, quiet, SPA, list sizing and storage.')
    finally:
        context.close()
