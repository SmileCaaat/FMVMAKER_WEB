"""Run an isolated host + phone check. No real CloudBase traffic or credentials."""
import json
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

folder = Path(__file__).resolve().parent
root = folder.parents[1]
work = root / '制作校验.local'
work.mkdir(exist_ok=True)
p = json.loads((root/'Project/weidazhuanzhe-smart/project.fmvmaker.json').read_text(encoding='utf8'))
room = p['liveSession']['fixedLiveRoomId']
origin = 'http://127.0.0.1:5173/'
host_url = origin + '?localCourse=weidazhuanzhe-smart&classroom=1&from=node_imagecontext_410aa001'
fake_db = (folder/'mock-room.mjs').read_text(encoding='utf8')


def network(route):
    u = urlparse(route.request.url)
    if u.hostname != '127.0.0.1' or u.port != 5173:
        route.abort()
    elif u.path == '/src/lib/cloudbase.ts':
        route.fulfill(body=fake_db,content_type='application/javascript')
    else:
        route.continue_()


def send(msg):
    client.get_by_label('弹幕内容').fill(msg)
    client.locator('.live-audience-send').click(timeout=9000)
    host.locator('.danmaku-item').filter(has_text=msg).wait_for(timeout=4000)
    assert host.locator('.danmaku-item').filter(has_text=msg).count()==1


with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True,args=['--autoplay-policy=no-user-gesture-required'])
    context=browser.new_context(viewport={'width':1440,'height':810},service_workers='block')
    context.set_default_timeout(9000)
    context.route('**/*',network)
    host=context.new_page()
    client=context.new_page()
    client.set_viewport_size({'width':390,'height':844})
    errors=[]
    for page in [host,client]:
        page.on('pageerror',lambda e:errors.append(str(e)[:120]))
    try:
        host.goto(host_url,wait_until='domcontentloaded')
        host.locator('button.media-toggle-btn').first.wait_for()
        host.evaluate("""room=>{
          localStorage.setItem('mock.live_danmaku',JSON.stringify({prev:{
            _id:'prev',roomId:room,userId:'prior',text:'不应回放',createdAt:100,sessionStart:55,
          }}));
        }""",room)
        host.locator('.teacher-panel-fab').click()
        host.get_by_text('开启现场',exact=True).click()
        host.wait_for_function("()=>!!localStorage.getItem('mock.live_rooms')")
        host.locator('.teacher-panel').get_by_text('隐藏',exact=True).click()
        client.goto(origin+'?audience=1&room='+room,wait_until='domcontentloaded')
        client.get_by_text(p['projectName'],exact=True).wait_for()
        client.screenshot(path=work/'phone-active.jpg')
        assert client.locator('.live-audience-input').bounding_box()['y']<500
        send('大家觉得渡口在哪里？')
        host.evaluate("()=>{window.overlay=document.querySelector('.danmaku-overlay')}")
        host.locator('button.choice-button:not(.media-toggle-btn)').click()
        client.locator('.live-audience-choice').nth(1).click()
        send('我想从湘西方向走')
        client.screenshot(path=work/'phone-vote.jpg')
        assert host.locator('.danmaku-item').count()==2
        host.keyboard.press('PageDown')
        host.wait_for_selector('.lesson-discussion')
        client.wait_for_selector('.live-audience-waiting')
        assert host.evaluate("()=>window.overlay===document.querySelector('.danmaku-overlay')")
        assert '1 票' in host.locator('.lesson-discussion').inner_text()
        host.keyboard.press('PageDown')
        host.keyboard.press('PageDown')
        host.wait_for_selector('.campaign')
        send('也许要考虑粮食补给')
        host.wait_for_timeout(600)
        assert host.locator('.danmaku-item').filter(has_text='不应回放').count()==0
        assert host.locator('button[data-scene="1"]').get_attribute('aria-pressed')=='true'
        host.screenshot(path=work/'phone-host.jpg')
        host.locator('.teacher-panel-fab').click()
        host.locator('.teacher-panel').get_by_role('button',name='结束',exact=True).click()
        client.wait_for_function("()=>document.querySelector('.live-audience-input')?.disabled")
        assert not host.locator('.danmaku-item').count()
        assert not errors,errors
        print('PASS isolated audience · before/during/after vote · dedup · fixed room · keyboard · ended')
    except Exception:
        print('last host',host.locator('body').inner_text()[-95:],'errors',errors[:3])
        print('audience',client.locator('body').inner_text()[-180:])
        host.screenshot(path=work/'host-failure.jpg')
        raise
    finally:
        browser.close()
