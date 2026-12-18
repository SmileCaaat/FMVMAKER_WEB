"""End-to-end classroom rehearsal using only local, teacher-entered records.
Run with Python 3 + Playwright and Chrome. The optional URL can point at an
extracted standalone player. This never opens a live room or publishes votes.
"""
from pathlib import Path
import json
import sys
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[2]
folder = root / 'Project' / 'weidazhuanzhe-smart'
project = json.loads((folder / 'project.fmvmaker.json').read_text(encoding='utf8'))
pages = [n for n in project['nodes'] if n['type'] in
         ['Video', 'Image', 'ImageContext', 'VideoContext', 'LiveAnalytics']]
assert len(pages) == 41
url = sys.argv[1] if len(sys.argv) > 1 else (
    'http://127.0.0.1:5173/?localCourse=weidazhuanzhe-smart&classroom=1')
label = 'editor' if 'localCourse' in url else 'file' if url.startswith('file:') else 'pack'
work = root / '制作校验.local' / ('flow-' + label)
work.mkdir(exist_ok=True, parents=True)


def check_page(i):
    pg.wait_for_function("""i => {
      const s = document.querySelector('.teacher-panel-pos')?.textContent;
      return s && s.endsWith('：'+i+' / 41');
    }""", arg=i)
    if pages[i-1]['data'].get('lesson'):
        pg.wait_for_selector('.lesson-stage:not(.lesson-dock)')
    pg.wait_for_timeout(420)


def near_end():
    pg.wait_for_function("""() => [...document.querySelectorAll('.player-layer-video')].some(
      v=>!v.hidden && !v.loop && v.readyState>=2 && isFinite(v.duration) && v.duration>0 && !v.ended)""")
    pg.evaluate("""()=>{const v=[...document.querySelectorAll('.player-layer-video')].find(
      v=>!v.hidden && !v.loop && v.readyState>=2 && isFinite(v.duration) && v.duration>0 && !v.ended);
      v.currentTime = Math.max(0,v.duration-.28);return v.play()}""")


def send(i):
    pg.locator('.teacher-panel-fab').click()
    if i == 1:
        pg.get_by_text('离线互动 · 举手计票与口答', exact=True).click()
    prompt = pg.get_by_placeholder('记录同学的发言')
    prompt.wait_for()
    msg = f'课堂测试 {i:02d}'
    prompt.fill(msg)
    pg.locator('.manual-classroom').get_by_text('记下', exact=True).click()
    boxes = pg.locator('.manual-classroom input[type=number]')
    if i in [20, 38]:
        boxes.nth(2).wait_for()
        assert boxes.count() == 3
        for j, n in enumerate([3, 8, 2] if i == 20 else [5, 3, 4]):
            boxes.nth(j).fill(str(n))
    else:
        assert boxes.count() == 0, ('stale vote', i)
    pg.locator('.teacher-panel').get_by_text('隐藏', exact=True).click()
    item = pg.locator('.danmaku-item').filter(has_text=msg)
    item.wait_for()
    pg.wait_for_function("""msg => {
      const el = [...document.querySelectorAll('.danmaku-item')].find(e=>e.textContent===msg);
      if (!el || getComputedStyle(el).visibility!=='visible') return false;
      const frame = el.parentElement.getBoundingClientRect(), rect = el.getBoundingClientRect();
      return rect.left < frame.right - 10 && rect.right>frame.left &&
        rect.top>=frame.top && rect.bottom<=frame.bottom &&
        getComputedStyle(el.parentElement).pointerEvents==='none';
    }""",arg=msg)
    assert item.count() == 1
    if i > 1:
        assert pg.evaluate("()=>document.querySelector('.danmaku-overlay')===window.__sessionLayer"), 'overlay remounted'
    else:
        pg.evaluate("()=>{window.__sessionLayer=document.querySelector('.danmaku-overlay')}")
    pg.screenshot(path=work / f'{i:02d}.jpg', quality=77)


def click(selector):
    pg.locator(selector).first.click()


def advance(i):
    d = pages[i-1]['data']
    lesson = d.get('lesson', {})
    if d.get('responseWall') or lesson.get('responses'):
        click('.lesson-controls button:not(.lesson-next)')
        pg.wait_for_selector('.lesson-responses')
        wall = pg.locator('.lesson-responses').inner_text()
        assert '1 条' in wall and f'课堂测试 {i:02d}' in wall and f'课堂测试 {i-1:02d}' not in wall, wall
        assert pg.locator('.danmaku-overlay').is_visible()
        assert pg.evaluate("""() => document.querySelector('.danmaku-overlay').getBoundingClientRect().right <
          document.querySelector('.lesson-responses').getBoundingClientRect().left""")
        click('.lesson-controls button:not(.lesson-next)')
    if i in [1, 11, 17]:
        click('button.choice-button')
    elif i in [2, 3, 8, 33, 38]:
        if i in [3, 8]:
            near_end()
        click('.hotspot-button')
    elif i in [12, 16, 18, 23, 35]:
        near_end()
    elif i in [19, 20]:
        for j in range(3):
            pg.locator('button.media-toggle-btn').nth(j).click()
            assert pg.locator('button.media-toggle-btn.is-active').count() == 1
        click('button.choice-button:not(.media-toggle-btn)')
    elif i == 22:
        assert pg.evaluate("()=>typeof globalThis.MapStage?.cameraAt==='function'")
        assert pg.locator('button[data-scene="1"]').get_attribute('aria-pressed') == 'true'
        images = set()
        for j in range(7):
            click(f'button[data-scene="{j}"]')
            pg.wait_for_function("""()=>{const x=document.querySelector('.campaign-print img');
                 return x && x.complete && x.naturalWidth>0}""")
            images.add(pg.locator('.campaign-print img').get_attribute('src'))
            if j>=3:
                assert pg.locator('.campaign-prediction').count()==2
                pg.locator('.campaign-prediction').nth(j%2).click()
            click('.campaign-next')
            if j>=3:
                pg.wait_for_selector('.campaign-comparison')
            assert pg.locator('.campaign-text small').inner_text()
        assert len(images)==7
        click('.campaign-next')
    elif lesson:
        if i == 21:
            assert '8 票' in pg.locator('.lesson-discussion').inner_text()
            pg.get_by_text('开始计时',exact=True).click()
            pg.get_by_text('暂停计时',exact=True).click()
            pg.get_by_text('重置',exact=True).click()
        count = {'sequence':len(lesson.get('items',[])), 'routes':len(lesson.get('routes',[]))+1,
                 'discussion':2, 'question':1}[lesson['kind']]
        for _ in range(count):
            click('.lesson-next')
    elif i == 39:
        recap = pg.locator('.lesson-recap').inner_text()
        assert '13 票' in recap and '12 票' in recap and '39 条' in recap, recap[:350]
        click('.lesson-next')
    elif i != 41:
        pg.wait_for_selector('.player-stage-clickable')
        pg.mouse.click(670, 390)


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome', headless=True,
        args=['--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling'])
    pg = browser.new_page(viewport={'width':1440,'height':810})
    pg.set_default_timeout(12500)
    errors = []
    pg.on('pageerror',lambda e:errors.append(str(e)[:140]))
    pg.on('response',lambda r:errors.append((r.status,r.url.split('?')[0][:100]))
          if r.status>=400 and '127.0.0.1' in r.url and 'favicon.ico' not in r.url else None)
    if label=='file':
        pg.context.set_offline(True)
    try:
        pg.goto(url,wait_until='domcontentloaded')
        for i,n in enumerate(pages,1):
            print(i, n['data']['title'], flush=True)
            check_page(i)
            send(i)
            advance(i)
        assert not errors, errors[:5]
        print('PASS', label, '41/41 pages · 41 comments · 2 vote rounds · 7 MapStage scenes')
    except Exception:
        pg.screenshot(path=work / 'failure.jpg', quality=88)
        print('state',pg.locator('body').inner_text()[-190:], 'browser errors',errors[:3])
        raise
    finally:
        browser.close()
