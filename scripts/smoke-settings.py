"""Exercise setup and independent settings writes in an isolated Chromium profile."""
import os
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root = Path(os.environ.get('HPX_TEST_ROOT', Path(__file__).resolve().parents[1])).resolve()
with tempfile.TemporaryDirectory() as profile, sync_playwright() as pw:
    context = pw.chromium.launch_persistent_context(
        profile, headless=True, channel='chromium',
        executable_path=os.environ.get('CHROME_PATH') or pw.chromium.executable_path,
        args=[f'--disable-extensions-except={root}', f'--load-extension={root}'])
    try:
        worker = next(iter(context.service_workers), None) or context.wait_for_event('serviceworker')
        base = f"chrome-extension://{worker.url.split('/')[2]}/src/"
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        find = page.locator
        page.goto(base + 'options/options.html#halo')
        expect(find('#workspace')).to_be_visible()
        expect(find('#teamPresets button:visible')).to_have_count(0)
        page.get_by_role('button', name='移除 Op Team A', exact=True).click()
        find('[data-team-preset="Op Team A"]').click()
        expect(find('[data-team-name]').last).to_have_attribute('data-team-name', 'Op Team A')
        find('.swatch').first.click()
        find('a[href="#contacts"]').click()
        find('#addDefaultCc').click()
        find('.default-cc-email').fill('cc@example.com')
        find('#addGroup').click()
        find('.group-name').fill('Demo')
        find('.m-email').fill('group@example.com')
        expect(find('#groupsStatus')).to_contain_text('已自動套用')
        expect(find('#defaultCcStatus')).to_contain_text('已自動套用')
        page.reload()
        expect(find('.m-email')).to_have_value('group@example.com')
        expect(find('#accentCustom')).to_have_value('#15487e')
        expect(find('[data-team-name]').last).to_have_attribute('data-team-name', 'Op Team A')
        for key in ['status-notes', 'backup', 'updates', 'workspace']:
            find(f'a[href="#{key}"]').click()
            expect(find('#' + key)).to_be_visible()

        page.goto(base + 'onboarding/onboarding.html')
        expect(find('.hpx-onboarding-editor-demo')).to_have_count(0)
        find('[data-next]').click()
        expect(find('[data-cc-email]')).to_have_value('cc@example.com')
        find('[data-skip]').click()
        find('[data-guide-key="quiet"]').click()
        expect(find('.hpx-onboarding-guide-purpose')).to_contain_text('特效')
        find('[data-guide-key="color"]').focus()
        expect(find('.hpx-onboarding-guide-purpose')).to_contain_text('背景')
        find('[data-next]').click()
        find('[data-note-action="edit"]').click()
        find('.hpx-onboarding-note-modal-pill').click()
        find('[data-note-template="done"]').click()
        find('.hpx-onboarding-note-modal-button.is-primary').click()
        find('[data-back]').click()
        find('[data-next]').click()
        expect(find('.hpx-onboarding-note-body')).to_contain_text('處理完成')
        find('[data-next]').click()
        expect(find('.hpx-onboarding-complete')).to_be_visible()
        assert not errors, errors
        print('PASS: navigation, teams, independent saves, onboarding and editor demo.')
    finally:
        context.close()
