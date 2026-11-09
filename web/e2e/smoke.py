"""Browser smoke test (not part of `npm test`; needs: pip install playwright && playwright install chromium).
Run:  npx vite --port 5199 &  then  python3 e2e/smoke.py
Seeds the demo league through localStorage, runs in local PIN mode (cloud config blocked)."""
import json,subprocess,sys
from playwright.sync_api import sync_playwright
seed=subprocess.check_output(['node','-e',"import('./demo.js').then(m=>process.stdout.write(JSON.stringify(m.demoDb())))"],cwd=sys.path[0]+'/..').decode()
URL='http://localhost:5199/'
def ctxf(b,w=390,h=844,theme='dark'):
    c=b.new_context(viewport={'width':w,'height':h})
    c.add_init_script(f"try{{localStorage.setItem('phccl2-data',{json.dumps(seed)});sessionStorage.setItem('phccl-studio-open','1');localStorage.setItem('phccl-theme','{theme}')}}catch(e){{}}")
    c.route('**/public-config.js',lambda r:r.fulfill(status=200,content_type='application/javascript',body='window.PHCCL_PUBLIC_CLOUD={};'))
    return c
fails=[]
def check(name,ok,info=''):
    print(('PASS ' if ok else 'FAIL ')+name,info); (None if ok else fails.append(name))
with sync_playwright() as p:
    b=p.chromium.launch()
    for w in (320,390,1360):
        pg=ctxf(b,w,800).new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        for h in ('#/score','#/v/live','#/teams'):
            pg.goto(URL+h); pg.wait_for_timeout(900)
            check(f'{w}px {h} no horizontal scroll',pg.evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth"))
        check(f'{w}px no JS errors',not errs,errs)
    pg=ctxf(b).new_page(); pg.goto(URL+'#/v/live'); pg.wait_for_timeout(900)
    check('brand says PHCCL',('PHCCL' in pg.inner_text('header')) and 'local' not in pg.inner_text('header').lower().split())
    # viewer: exactly one new delivery -> banner; two hidden deliveries -> none
    pg.evaluate("""()=>{window.__s=document.querySelector('[data-k$=":nb"]');}""")
    has=pg.evaluate("!!window.__s")
    if has:
        pg.evaluate("""()=>{const e=window.__s,b=e.firstElementChild,n=+b.dataset.nb;e.innerHTML=`<b data-nb="${n+2}" data-ev="six"></b>`}"""); pg.wait_for_timeout(200)
        check('viewer: 2 hidden balls -> no banner',pg.locator('.px-ev').count()==0)
        pg.evaluate("""()=>{const e=window.__s,b=e.firstElementChild,n=+b.dataset.nb;e.innerHTML=`<b data-nb="${n+1}" data-ev="six"></b>`}"""); pg.wait_for_timeout(250)
        check('viewer: 1 new six -> SIX banner',pg.locator('.px-ev.six').count()==1)
        check('viewer: announced to screen readers','Six' in pg.inner_text('#pxLive'))
    else: check('viewer has live delivery marker (needs a live demo match)',False)
    pg=ctxf(b).new_page(); pg.goto(URL+'#/score'); pg.wait_for_timeout(900)
    pg.click('.padb.six'); pg.wait_for_timeout(300)
    check('scorer: tapping SIX shows banner',pg.locator('.px-ev.six').count()==1)
    check('scorer: announced',('Six' in pg.inner_text('#pxLive')))
    check('ring is not animating forever',pg.evaluate("getComputedStyle(document.querySelector('.board'),'::after').animationIterationCount")!='infinite')
    b.close()
print('FAILED:',fails) if fails else print('ALL OK'); sys.exit(1 if fails else 0)
