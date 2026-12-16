"""Optional offline smoke test. Run from project root with Playwright and Chromium."""
import shutil, os, json
from pathlib import Path
from playwright.sync_api import sync_playwright
site='https://local.invalid'
root=Path(os.getenv('WEB_ROOT','public')).resolve()
def run(p):
    browser=p.chromium.launch(executable_path=os.getenv('CHROME') or shutil.which('chromium'),args=['--no-sandbox'] if hasattr(os,'getuid') and os.getuid()==0 else [])
    page=browser.new_page(viewport=dict(width=375,height=810))
    page.set_default_timeout(3000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    mode='missing'
    calls=[]
    def route(r):
        u=r.request.url
        if u.startswith('https://checkout.stripe.com/'):
            return r.fulfill(content_type='text/html',body='<a href="'+site+'/?payment=success">Mock return</a>')
        if not u.startswith(site+'/'):return r.abort()
        path=u[len(site)+1:].split('?')[0] or 'index.html'
        if path.startswith('api/'):
            calls.append(r.request.post_data_json)
            if mode=='missing':return r.fulfill(status=404,body='missing')
            if mode=="paused":return r.fulfill(status=503,json={"error":"PAUSED"})
            if mode=='origin':return r.fulfill(status=403,json={'error':'ORIGIN'})
            if path=='api/verify' and calls[-1]['id']=='cs_test_Gone':
                return r.fulfill(json={'paid':False,'missing':True})
            if path=='api/verify':return r.fulfill(json={'paid':mode=='paid'})
            return r.fulfill(json={'id':'cs_test_Mock','url':'https://checkout.stripe.com/mock'})
        f=(root/path).resolve()
        if not f.is_relative_to(root) or not f.is_file():return r.fulfill(status=404,body='')
        r.fulfill(path=f,content_type='text/javascript' if path.endswith('.mjs') else None)
    page.route('**/*',route)
    def scan():
        page.click('#sample')
        page.click('#scan')
        assert page.is_visible('#results')
    page.goto(site)
    scan()
    if os.getenv('LEGACY'):
        assert not page.is_visible('#premium')
        print('Legacy root payment hidden')
        return
    page.click('#premium')
    if os.getenv('BASELINE'):
        page.wait_for_function("document.querySelector('#status').textContent.includes('unavailable')")
        print('Original 404 produced generic error. Status above viewport:',page.locator('#status').bounding_box()['y']<0)
        return
    page.get_by_text('Check Pages Functions',exact=False).wait_for()
    mode="paused"
    page.click("#premium")
    page.get_by_text("New checkouts are paused",exact=False).wait_for()
    mode='origin'
    page.click('#premium')
    page.get_by_text('Open the exact HTTPS',exact=False).wait_for()
    mode='checkout'
    page.evaluate("document.querySelector('#premium').click();document.querySelector('#premium').click()")
    page.wait_for_url('https://checkout.stripe.com/mock')
    assert len(calls)==4 and set(calls[-1])=={'hash','binding'}
    mode='paid'
    page.click('a')
    page.wait_for_selector('#pdf')
    page.get_by_text('Recover on another device',exact=True).click()
    page.fill('#passphrase','example only 123456')
    with page.expect_download() as download:
        page.click('#exportReceipt')
    second=browser.new_page()
    second.route('**/*',route)
    second.goto(site)
    second.click('#sample')
    second.click('#scan')
    second.get_by_text('Recover on another device',exact=True).click()
    second.fill('#passphrase','example only 123456')
    second.set_input_files('#importReceipt',download.value.path())
    second.wait_for_selector('#pdf',timeout=8000)
    assert second.input_value('#passphrase')==''
    second.close()
    mode='unpaid'
    scan()
    page.click('#restore')
    page.get_by_text('Payment not confirmed',exact=False).wait_for()
    assert not page.is_visible('#pdf')
    # A blocked write must not prevent reading an existing receipt.
    page.evaluate("""() => {
      const key=Object.keys(sessionStorage).find(k=>k.startsWith('applyscore-payment:'));
      const [saved]=JSON.parse(sessionStorage.getItem(key));
      sessionStorage.setItem('applyscore-payment',JSON.stringify(saved));
      sessionStorage.setItem(key,JSON.stringify([{...saved,id:'cs_test_Gone'}]));
      Storage.prototype.setItem=()=>{throw new Error('quota')};
    }""")
    mode='paid'
    page.click('#restore')
    page.wait_for_selector('#pdf')
    assert [x['id'] for x in calls[-2:]]==['cs_test_Gone','cs_test_Mock']
    page.fill('#resume','new input')
    assert not page.is_visible('#pdf')
    page.goto(site+'/?payment=cancel')
    assert 'canceled' in page.inner_text('#status')
    page.set_input_files('#file',dict(name='test.txt',mimeType='text/plain',buffer=b'Python SQL'))
    page.get_by_text('Document loaded.').wait_for()
    assert page.input_value('#resume')=='Python SQL'
    page.fill('#job','Required: Python and SQL experience.')
    page.click('#scan')
    page.check('#remember')
    page.click('#clear')
    assert not page.is_checked('#remember')
    assert not page.input_value('#resume')
    page.goto(site+"/support.html")
    page.select_option("#topic","pdf")
    page.click("#prepare")
    assert "Downloading the PDF" in page.inner_text("#summary")
    page.select_option("#topic","other")
    assert not page.inner_text("#summary")
    assert not errors,errors
    print('PASS: mobile Chromium, 404, origin, repeat click, redirect, return, unpaid/paid restore, legacy recovery, quota, edit, cancel, TXT, clear')
    browser.close()
with sync_playwright() as p: run(p)
