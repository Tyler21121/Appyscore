"""Use only mocked routes. Hold the first POST while clicking Unlock in tab two."""
import os, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path('public').resolve()
site='https://local.invalid/'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME') or shutil.which('chromium'))
    ctx=browser.new_context()
    held=[]
    def route(r):
        url=r.request.url
        if url==site+'api/checkout':
            held.append(r)
            return
        if not url.startswith(site):return r.abort()
        name=url[len(site):] or 'index.html'
        file=(root/name).resolve()
        if not file.is_relative_to(root) or not file.is_file():return r.abort()
        r.fulfill(path=file,content_type='text/javascript' if name.endswith('.mjs') else None)
    ctx.route('**/*',route)
    a,b=ctx.new_page(),ctx.new_page()
    for tab in [a,b]:
        tab.set_default_timeout(5000)
        tab.goto(site)
        tab.click('#sample')
        tab.click('#scan')
        assert tab.evaluate('!!navigator.locks')
    with a.expect_request(site+'api/checkout'):
        a.click('#premium')
    b.click('#premium')
    b.get_by_text('Checkout is starting in another tab',exact=False).wait_for()
    assert len(held)==1
    held[0].fulfill(status=503,json={'error':'PAUSED'})
    a.get_by_text('New checkouts are paused',exact=False).wait_for()
    assert not a.is_visible('#pdf') and not b.is_visible('#pdf')
    browser.close()
    print('PASS Chromium concurrent tabs, one mocked checkout, paused response, both locked')
