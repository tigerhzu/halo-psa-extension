"""Exercise the unpacked extension against a local Halo fixture with Python Playwright."""
import os
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root = Path(os.environ.get('HPX_TEST_ROOT', Path(__file__).resolve().parents[1])).resolve()
fixture = '''<main class="halo-ticket-list"><h1>Tickets</h1>
<div class="details_page_title"><div class="buttons-container">
<button class="actionmenubtn" title="Re-Assign">Re-Assign</button>
<button class="actionmenubtn" title="P-In Progress">P-In Progress</button>
<button class="actionmenubtn" title="On Hold">On Hold</button>
<button class="actionmenubtn" title="Other Action">Other Action</button>
</div></div><label>Internal note <textarea class="hpx-target">Draft</textarea></label></main>'''
with tempfile.TemporaryDirectory() as profile, sync_playwright() as pw:
    context = pw.chromium.launch_persistent_context(profile, headless=True, channel='chromium',
        executable_path=os.environ.get('CHROME_PATH') or pw.chromium.executable_path,
        args=[f'--disable-extensions-except={root}', f'--load-extension={root}'])
    try:
        worker = next(iter(context.service_workers), None) or context.wait_for_event('serviceworker')
        ext = worker.url.split('/')[2]
        options = context.new_page()
        options.goto(f'chrome-extension://{ext}/src/options/options.html')
        select = options.locator('#workspaceMode')
        expect(select).to_have_value('standard')
        options.wait_for_function("""async () =>
            typeof (await chrome.storage.local.get('hpx_settings')).hpx_settings?.ultimateMode === 'boolean'
        """)
        worker.evaluate("""async () => {
            const {hpx_settings} = await chrome.storage.local.get('hpx_settings');
            await chrome.storage.local.set({hpx_settings:{
                ...hpx_settings, theme:'cute-ios', ultimateMode:true, petHidden:true, onboardingVersion:99
            }});
        }""")
        options.reload()
        expect(options.locator('#ultimateMode')).to_be_checked()
        select.select_option('quiet')
        expect(options.locator('#themeStatus')).to_contain_text('已自動套用')
        options.reload()
        expect(select).to_have_value('quiet')
        page = context.new_page()
        page.route('https://fixture.halopsa.com/**', lambda route: route.fulfill(content_type='text/html; charset=utf-8', body=fixture))
        page.goto('https://fixture.halopsa.com/tickets')
        html = page.locator('html')
        # Quiet keeps the toolbar and tools; only the native-page skin is off.
        expect(html).to_have_attribute('data-hpx-quiet', 'on')
        expect(page.locator('.hpx-sidebar-controls')).to_have_count(1)
        expect(page.locator('.hpx-toolbar')).to_have_count(1)
        quiet = page.locator('[data-hpx-sidebar-control="quiet"]')
        expect(quiet).to_have_attribute('aria-pressed', 'true')
        page.locator('textarea').fill('Keep my draft')
        page.evaluate("window.__hpxNoReload = true")
        quiet.click()
        expect(html).not_to_have_attribute('data-hpx-quiet', 'on')
        expect(quiet).to_have_attribute('aria-pressed', 'false')
        expect(page.locator('textarea')).to_have_value('Keep my draft')
        assert page.evaluate("window.__hpxNoReload === true"), 'quiet toggle must not reload the page'
        expect(html).to_have_attribute('data-hpx-ultimate-mode', 'on')
        expect(html).to_have_attribute('data-hpx-theme', 'cute-ios')
        actions = page.locator('.details_page_title:visible .buttons-container')
        expect(actions.get_by_role('button', name='P-In Progress')).to_be_visible()
        expect(actions.locator('[title="Other Action"]')).to_have_class('actionmenubtn halo-ultimate-hidden')
        expect(actions.locator('.hpx-quick-status-trigger')).to_have_count(0)
        options.reload()
        expect(select).to_have_value('standard')

        # Reuse a previously hidden control as Halo switches to an incident workflow.
        resolved = '[InfoSec]Resolved ...'
        full_resolved = '[INFOSEC] Resolved Incident'
        incident = ['[InfoSec]Email User', 'Activity Note', 'Update Incident', 'Cancel Incident', resolved]
        actions.evaluate("""(bar, labels) => {
            const previous = bar.parentElement.cloneNode(true);
            previous.hidden = true;
            bar.parentElement.before(previous);
            const reused = bar.querySelector('[title="Other Action"]');
            reused.title = reused.textContent = labels[0];
            for (const title of labels.slice(1).concat('Other Action')) {
                bar.append(Object.assign(document.createElement('button'),
                    {className: 'actionmenubtn', title, textContent: title}));
            }
        }""", incident)
        expect(actions.locator('[title="Other Action"]')).to_have_class('actionmenubtn halo-ultimate-hidden')
        for label in ['Re-Assign', 'On Hold', *incident]:
            expect(actions.get_by_role('button', name=label, exact=True)).to_be_visible()

        # A narrower layout can move workflow actions into the native More menu.
        actions.evaluate("""(bar, {labels, resolved, fullResolved}) => {
            const more = document.createElement('div');
            more.setAttribute('role', 'listbox');
            more.innerHTML = '<div class="menu"></div>';
            for (const label of labels) {
                const item = bar.querySelector('[title="' + label + '"]');
                item.className = 'item';
                item.setAttribute('role', 'option');
                item.removeAttribute('title');
                if (label === resolved) item.textContent = fullResolved;
                more.firstChild.append(item);
            }
            bar.append(more);
        }""", {'labels': [*incident, 'Other Action'], 'resolved': resolved, 'fullResolved': full_resolved})
        other = actions.locator('.item', has_text='Other Action')
        expect(other).to_be_hidden()
        for label in [*incident[:-1], full_resolved]:
            expect(actions.get_by_role('option', name=label, exact=True)).to_be_visible()
        simple = page.locator('[data-hpx-sidebar-control="mode"]')
        simple.click()
        expect(other).to_be_visible()
        simple.click()
        expect(other).to_be_hidden()
        expect(actions.get_by_role('option', name='Update Incident')).to_be_visible()

        # Stream a list first, then mount tool hosts in separate batches as Halo does on navigation.
        page.evaluate("""() => {
            const main = document.querySelector('main');
            main.insertAdjacentHTML('beforeend', '<div class="ReactTable"><div class="rt-tbody"></div></div>');
            main.querySelector('.rt-tbody').innerHTML = '<div>Status</div>'.repeat(500);
            history.pushState({}, '', '/tickets?id=123');
            main.insertAdjacentHTML('beforeend', '<div class="details-form-holder ticketdetails"></div>');
        }""")
        details = page.locator('.ticketdetails')
        details.evaluate("""el => el.innerHTML = '<div class="tabControls"></div>' +
            '<div class="col-md-12"><label for="input-field-for-category_1">Category</label></div>' +
            '<div class="newaction"><form><label>Time Taken</label><input value="00:10:00"></form></div>'""")
        expect(details.locator('.hpx-ticket-reader-button')).to_have_count(1)
        expect(details.locator('.hpx-category-picker-button')).to_have_count(1)
        expect(details.locator('.hpx-tta')).to_have_count(1)
        details.locator('.tabControls').evaluate('el => el.replaceWith(el.cloneNode(false))')
        expect(details.locator('.hpx-ticket-reader-button')).to_have_count(1)
        details.locator('.hpx-category-picker-button').evaluate('el => el.remove()')
        expect(details.locator('.hpx-category-picker-button')).to_have_count(1)

        page.evaluate("""() => {
            document.querySelector('.ticketdetails').remove();
            history.pushState({}, '', '/timesheet');
            document.querySelector('main').insertAdjacentHTML('beforeend', '<div class="timesheet-screen"></div>');
        }""")
        timesheet = page.locator('.timesheet-screen')
        timesheet.evaluate("el => el.innerHTML = '<button>Submit</button>'")
        expect(timesheet.locator('button + .hpx-ts-edit-trigger')).to_have_count(1)
        timesheet.evaluate("el => el.firstElementChild.replaceWith(Object.assign(document.createElement('button'), {textContent:'Submit'}))")
        expect(timesheet.locator('button + .hpx-ts-edit-trigger')).to_have_count(1)
        expect(timesheet.locator('.hpx-ts-edit-trigger')).to_have_count(1)
        print('PASS: mode toggles, incident actions, draft preservation and SPA tools.')
    finally:
        context.close()
