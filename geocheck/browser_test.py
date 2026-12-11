from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM_PATH') or None,headless=True,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844},accept_downloads=True)
    errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
    page.set_content(Path(__file__).with_name('ui.html').read_text())
    assert 'Nema provjerljivog' in page.locator('#summary').inner_text()
    page.locator('#demo').click()
    assert 'FIKTIVNI PRIMJER' in page.locator('#map').text_content()
    assert '32 m²' in page.locator('#poolArea').inner_text()
    assert 'Bazen je unutar' in page.locator('#summary').inner_text()
    page.locator('#setback').fill('30');page.locator('#setbackSource').fill('Fiktivna odredba za test')
    assert 'Uneseni uvjet nije zadovoljen' in page.locator('#summary').inner_text()
    page.locator('#length').fill('60')
    assert 'prelazi prikazanu granicu' in page.locator('#summary').inner_text()
    page.locator('#length').fill('8')
    with page.expect_download() as d:page.locator('#export').click()
    import json
    data=json.loads(Path(d.value.path()).read_text());assert data['demo'] and data['pool']['footprint']==32
    assert not errors, errors
    page.locator('#demo').click()
    page.screenshot(path='/tmp/geocheck-mobile.png',full_page=True)
    browser.close()
print('PASS: Chromium mobile viewport, empty state, demo, setback, crossing, JSON export, no JavaScript page errors')
