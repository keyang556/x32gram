"""Synthetic offline secret-chat UI plus actual WASM initialization, no credentials.
Run after npm run build:secret, with playwright installed and Chromium available.
"""
import functools
import http.server
import os
from pathlib import Path
import threading
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[2]
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=root / 'dist')
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
origin = f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as p:
    args = {'args': ['--no-sandbox', '--disable-dev-shm-usage']}
    if os.environ.get('BROWSER_EXECUTABLE'):
        args['executable_path'] = os.environ['BROWSER_EXECUTABLE']
    browser = p.chromium.launch(**args)
    page = browser.new_page(locale='en-US')
    errors, external = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    def route(r):
        if r.request.url.startswith(origin):
            r.continue_()
        else:
            external.append(r.request.url)
            r.abort()
    page.route('**/*', route)
    page.route_web_socket('**/*', lambda socket: socket.close())
    page.goto(origin)
    page.locator('#demoBtn').click()
    page.locator('#secretChatsBtn').click()
    page.locator('#secretChatList button').first.click()
    page.locator('#secretText').fill('synthetic secret text')
    page.locator('#secretSend').click()
    assert page.locator('#secretHistory [role=option]').count() == 2
    page.locator('#secretHistory [role=option]').last.focus()
    page.keyboard.press('ArrowUp')
    assert 'Hello' in page.locator(':focus').inner_text()
    page.locator('#secretKey').click()
    assert page.locator('#secretFingerprint').is_visible()
    page.locator('#secretTtl').select_option('5')
    page.locator('#cancelConfirm').click()
    page.wait_for_function("document.querySelector('#secretTtl').value==='0'")
    page.evaluate((root / 'node_modules/axe-core/axe.min.js').read_text())
    result = page.evaluate("""async () => await axe.run(document.querySelector('#secretDialog'), {runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})""")
    print('Secret dialog axe violations:', [(x['id'], [n['target'] for n in x['nodes']]) for x in result['violations']])
    assert not result['violations']
    page.set_viewport_size({'width': 360, 'height': 720})
    assert page.locator('#secretDialog').evaluate('(d)=>d.scrollWidth<=d.clientWidth+1')
    page.locator('#secretClose').click()
    page.wait_for_function("!document.querySelector('#secretDialog').open")
    assert page.locator('#secretChatsBtn').evaluate('(e)=>e===document.activeElement')
    assert not errors and not external
    print('Synthetic demo navigation, fingerprint, confirmation, reflow and focus restoration passed')
    result = page.evaluate("""async () => await new Promise(resolve=>{
      const w=new Worker('./secret-chat/worker.mjs',{type:'module'});const out=[];
      const finish=x=>{clearTimeout(timeout);w.terminate();resolve(x)};
      const timeout=setTimeout(()=>finish({timeout:true,out}),20000);
      w.onerror=e=>finish({error:e.message,out});
      w.onmessage=({data})=>{
        out.push(data.kind==='event'?data.event['@type']+':'+data.event.authorization_state?.['@type']:data.kind);
        if(data.kind==='fatal'||data.kind==='event'&&data.event.authorization_state?.['@type']==='authorizationStateWaitTdlibParameters')finish({out});
      };
      w.postMessage({kind:'init',storageId:'x32secret-'+'a'.repeat(64)});
    })""")
    print('WASM initialized without login:', result)
    assert 'updateAuthorizationState:authorizationStateWaitTdlibParameters' in result['out'], result
    assert not errors and not external
    browser.close()
server.shutdown()
