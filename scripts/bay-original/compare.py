"""Portable, self-contained comparison of actual classroom screens. No network needed."""
import base64,json,subprocess
from pathlib import Path
root=Path(__file__).resolve().parents[2]
rows=[
 ('开场','第 1 页','按原来的页码和顺序讲解，翻页笔逐步揭示内容。','pack-stages/p1.jpg',
  '第 1 幕','从珠江口和白海豚切入，再收集全班的跨城愿望。','pack-lotus/cover.jpg'),
 ('澳门影像','第 6 页','先揭晓右侧结论，再点左下方的“播放视频”。','pack-lotus/macau.jpg',
  '第 3 幕','相册第 4 张揭晓后，点“播放视频”。','pack-lotus/macau.jpg'),
 ('战略支点','第 11–13 页','学生选定要素、入口和市场，再悬停莲花看四个关键词。','pack-lotus/hover.jpg',
  '第 5–6 幕','沿同一条路线追问堵点。试着疏通，观察流动如何恢复。','pack-class/15-jam-3.jpg'),
 ('开放方向','第 16 页','分别展开两幅地图，点图放大，左右切换看联系方向。','p16/pack-atlas/finished.png',
  '第 8 幕','逐步切换开放方向，比较不同方向可以连接的市场。','screens/08-1.jpg'),
 ('城市分工','第 18 页','沿原稿讲各城市定位，按翻页笔逐项揭晓。','pack-stages/p18.jpg',
  '第 10 幕','点选两座城市，请学生分配任务，再打开两地分工。','pack-stages/pair.jpg'),
 ('交通与口岸','第 23–28 页','按原稿顺序走六站，随时可按 P 对照原页。','pack-stages/p23.jpg',
  '第 13–18 幕','可逐站讲解或启动三维巡览，随时暂停、切换视角。','pack-stages/bridge.jpg'),
 ('收尾','第 34 页','按原稿结束本课，课末可导出两轮选项分布。','pack-stages/p34.jpg',
  '第 25 幕','从开场愿望回到个人行动，收束同伴访谈和七天计划。','pack-lotus/ending.jpg')
]
def picture(group,rel):
    p=root/'制作校验.local'/group/rel
    buf=subprocess.check_output(['ffmpeg','-v','error','-i',str(p),'-vf','scale=1280:720:flags=lanczos',
         '-frames:v','1','-quality','86','-f','webp','pipe:1'])
    return 'data:image/webp;base64,'+base64.b64encode(buf).decode()
frames=[[label,a,b,picture('bayoriginal',c),d,e,picture('bayfull',f)] for label,a,b,c,d,e,f in rows]
page="""<!doctype html>
<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>两版试讲对照 · 久久为功</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#0f393b;background:#f8f7f0;font:16px/1.6 "Microsoft YaHei","PingFang SC",sans-serif}
main{width:min(1390px,92%);margin:0 auto;padding:clamp(20px,3.8vh,52px) 0 28px}
header,.row,.edition,nav,footer,.key,.counter{display:flex;align-items:center;justify-content:space-between}
header{font-size:14px;letter-spacing:.08em;color:#37605e}
header b{display:flex;align-items:center;gap:12px}header b:before{content:"";display:inline-block;width:34px;height:4px;background:#ba6837}
h1{font:700 clamp(25px,3.1vw,46px)/1.4 "Noto Serif SC","Songti SC",SimSun,serif;margin:.44em 0 .56em;letter-spacing:.015em}
h1 span{color:#99723d;margin:0 .25em}h2{font-weight:700;margin:0;font-size:clamp(20px,1.8vw,29px)}
button{font:inherit;cursor:pointer;background:none;border:none;color:inherit;touch-action:manipulation}
button:focus-visible{outline:3px solid #b25d1e;outline-offset:4px}
.row{border-top:1px solid #b7cbc4;border-bottom:1px solid #b7cbc4;gap:4px}
nav{flex-wrap:wrap;justify-content:flex-start;gap:clamp(8px,2.45vw,39px)}
nav button{color:#526361;font-size:15px;position:relative;padding:12px 0}
nav button[aria-pressed=true]{color:#00635c;font-weight:bold}nav button[aria-pressed=true]:after{content:"";position:absolute;height:3px;bottom:-1px;left:0;right:0;background:#00635c}
.counter{gap:10px;white-space:nowrap;font:14px Consolas,monospace}
.counter button{font:23px/1.3 sans-serif;border-radius:5px;padding:0 6px}
.counter button:hover{background:#dcebe3}
section{display:grid;grid-template-columns:1fr 1fr;gap:clamp(22px,2.8vw,42px);margin:clamp(16px,2.7vh,30px) 0}
article{min-width:0}.edition span{font-size:14px;font-weight:600;color:#875123}
p{margin:.24em 0 .84em;color:#415858;font-size:clamp(14px,1.11vw,16px)}
.preview{display:block;padding:0;position:relative;width:100%;border-radius:5px;overflow:hidden;background:#0b3038;box-shadow:0 6px 18px #06252416}
img{display:block;width:100%;aspect-ratio:16/9;object-fit:contain}
.preview:after{content:"放大 ↗";position:absolute;right:10px;bottom:10px;opacity:0;background:#0a282bde;color:white;padding:5px 12px;border-radius:4px;font-size:12px}
.preview:hover:after,.preview:focus-visible:after{opacity:1}
.caption{margin-top:14px;font-size:15px}.caption b{margin-right:10px;white-space:nowrap;color:#036961}
footer{background:#e6efea;border-left:4px solid #086b63;align-items:flex-start;padding:15px 20px;gap:20px}
footer div{flex:1;font-size:14px;line-height:1.74;color:#365958}
footer b{display:block;margin-bottom:2px;color:#084b48;font-size:15px}
.key{margin-top:12px;font-size:13px;color:#647772;gap:10px}
dialog{border:none;max-width:min(96vw,165vh);width:100%;margin:auto;padding:0;background:#0a2328;color:white;border-radius:6px}
dialog::backdrop{background:#021419e8}
dialog div{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:7px 20px}
dialog button{padding:5px 10px}dialog img{max-height:80vh}
@media(min-width:1100px) and (max-height:900px){
 main{padding:16px 0 12px;width:min(1350px,92%)}
 h1{font-size:clamp(31px,2.7vw,41px);margin:.26em 0 .34em}section{margin:16px 0}
 .caption{margin-top:9px}.key{margin-top:9px}footer{padding:11px 18px}
 nav button{padding:10px 0}
}
@media(max-width:860px){main{width:94%}.counter{display:none}nav{justify-content:space-between;flex:1;gap:6px}nav button{font-size:14px}
 .caption{font-size:14px}.key{display:block}.key span{display:block}footer{display:grid;gap:10px;grid-template-columns:1fr}}
@media(max-width:680px){main{width:91%}header{font-size:12px}h1{font-size:23px;margin:14px 0}h1 span{display:block;line-height:6px;color:transparent}
section{grid-template-columns:1fr;gap:25px}.row{border:0}nav{justify-content:flex-start;gap:3px 20px}nav button{padding:6px 0}footer{padding:12px 14px}.caption{margin-top:9px}dialog div{font-size:13px}}
</style></head>
<body><main>
<header><b>赤心画布</b><span>形势与政策　/　第十二次课</span></header>
<h1>久久为功<span>·</span>推动粤港澳大湾区建设</h1>
<div class="row"><nav aria-label="对照课堂片段"></nav><div class="counter"><button aria-label="上一个片段">←</button><span></span><button aria-label="下一个片段">→</button></div></div>
<section aria-live="polite">
<article><div class="edition"><h2>教师原稿版</h2><span>34 页　·　2 轮互动</span></div>
<p>适合按原稿逐页讲解，集中讨论湾区路线和破局办法。</p>
<button class="preview" aria-label="放大教师原稿版"><img alt=""></button><div class="caption"><b></b><span></span></div></article>
<article><div class="edition"><h2>全程版</h2><span>25 幕　·　7 轮互动</span></div>
<p>从开场听学生的想法，用投票、两城协作和访谈推进课堂。</p>
<button class="preview" aria-label="放大全程版"><img alt=""></button><div class="caption"><b></b><span></span></div></article>
</section>
<footer><div><b>同一份澳门影像</b>两版都只保留 1966 年澳门“一二三”事件影像，约 5 分钟。空格暂停，Esc 回到刚才的页面。</div>
<div><b>学生只扫一次</b>按 Q 开启 CloudBase 课堂。学生留在原页收题、发弹幕。弹幕直接上屏，作品由老师选取后展示。</div>
<div><b>同一条湾区路线</b>手机先选要素，老师依次发送入口和市场。鼠标移到莲花上看关键词，点击看协作示例。</div></footer>
<div class="key"><span>点击画面可放大，用左右键切换课堂片段。</span><span>上课时请完整解压所选版本，双击「启动互动课堂.bat」。</span></div>
</main><dialog aria-label="课件画面"><div><b></b><button>关闭 ×</button></div><img alt=""></dialog>
<script>
const frames=__FRAMES__,all=s=>Array.from(document.querySelectorAll(s)),one=s=>document.querySelector(s),dialog=one('dialog')
let index=0,side=0
frames.forEach(([label],i)=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>show(i);one('nav').append(b)})
function enlarge(i){
 side=i;const r=frames[index]
 one('dialog b').textContent=all('h2')[i].textContent+'　/　'+r[0]+'　'+r[1+i*3]
 one('dialog img').src=r[3+i*3];one('dialog img').alt=one('dialog b').textContent
 if(!dialog.open)dialog.showModal()
}
function show(n){
 index=(n+frames.length)%frames.length
 const r=frames[index]
 all('nav button').forEach((el,i)=>el.setAttribute('aria-pressed',i===index))
 one('.counter span').textContent='0'+(index+1)+' / 0'+frames.length
 all('article').forEach((el,i)=>{
   el.querySelector('img').src=r[3+i*3]
   el.querySelector('img').alt=el.querySelector('h2').textContent+' · '+r[0]
   el.querySelector('.caption b').textContent=r[1+i*3]
   el.querySelector('.caption span').textContent=r[2+i*3]
 })
 if(dialog.open)enlarge(side)
}
all('.preview').forEach((el,i)=>el.onclick=()=>enlarge(i))
one('dialog button').onclick=()=>dialog.close()
dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
all('.counter button').forEach((el,i)=>el.onclick=()=>show(index+(i?1:-1)))
window.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();show(index+(e.key==='ArrowLeft'?-1:1))}}
show(0)
</script></body></html>"""
dest=root/'交付.local/湾区课堂-两版对照.html'
dest.write_text(page.replace('__FRAMES__',json.dumps(frames,ensure_ascii=False)),'utf8')
print(dest,dest.stat().st_size)
