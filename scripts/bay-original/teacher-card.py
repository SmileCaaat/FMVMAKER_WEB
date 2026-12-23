"""Make and verify a printable teaching card using screenshots from the classroom test."""
from pathlib import Path
from fontTools.ttLib import TTFont as Face
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor
from pypdf import PdfReader
import shutil,subprocess

root=Path(__file__).resolve().parents[2]
shots=root/'制作校验.local/bayoriginal/pack-stages'
temp=root/'tmp/pdfs/bay-original'
temp.mkdir(parents=True,exist_ok=True)
out=root/'output/pdf/湾区教师原稿版-上课操作卡.pdf'
out.parent.mkdir(parents=True,exist_ok=True)
glyphs=Path(__file__).read_text(encoding='utf8')+''.join(chr(i) for i in range(32,127))
for name,family,weight in [('Text','Sans',440),('Bold','Sans',680),('Title','Serif',800)]:
    font=Face('C:/Windows/Fonts/Noto'+family+'SC-VF.ttf')
    subsetter=subset.Subsetter()
    subsetter.populate(text=glyphs)
    subsetter.subset(font)
    instantiateVariableFont(font,{'wght':weight},inplace=True)
    f=temp/(name+'.ttf')
    font.save(f)
    pdfmetrics.registerFont(TTFont(name,f))
w,h=A4
c=Canvas(str(out),pagesize=A4,pageCompression=1)
c.setTitle('久久为功 · 推动粤港澳大湾区建设 | 原稿版上课操作卡')
c.setAuthor('赤心画布')
ink='#102e3c';teal='#006865';muted='#435f6b';gold='#a84b1d';paper='#fffef9';line='#cbd8d6'
def rect(x,y,ww,hh,color):
    c.setFillColor(HexColor(color))
    c.rect(x,h-y-hh,ww,hh,fill=1,stroke=0)
def text(x,y,s,size=10.8,font='Text',color=ink,right=w-31):
    assert x+pdfmetrics.stringWidth(s,font,size)<=right+.1,(s,pdfmetrics.stringWidth(s,font,size)+x,right)
    c.setFont(font,size)
    c.setFillColor(HexColor(color))
    c.drawString(x,h-y,s)
def rule(y):rect(33,y,w-66,.7,line)
def topic(y,tag,heading,shot,steps):
    rule(y)
    c.drawImage(str(shots/(shot+'.jpg')),33,h-y-128,198,111.375,preserveAspectRatio=True)
    text(249,y+23,tag,10,'Bold',gold)
    text(249,y+47,heading,15.3,'Bold')
    for i,s in enumerate(steps):text(249,y+69+18.2*i,s,10.75)
rect(0,0,w,h,paper)
rect(33,30,21,3,teal)
text(62,36,'赤心画布    /    形势与政策    第十二次课',10,'Bold',teal)
text(432,36,'教师原稿版    ·    34 页',10,'Bold',teal)
text(32,78,'久久为功 · 推动粤港澳大湾区建设',23.2,'Title')
text(33,105,'放映前',11.7,'Bold',gold)
text(85,105,'完整解压后，双击「启动互动课堂.bat」，保留启动窗口。请先试播视频，确认投影有声。',10.5)
text(85,124,'无外网可选「仅用局域网」，全部设备须同网且允许互访。单机放映可用 index.html。',10.5,'Text',muted)
topic(143,'第 06 页    /    1966 年澳门“一二三”事件','先讲结论，再点开视频','p6',[
 '点击画面，等右侧结论出现。点左下角「播放视频」。',
 '视频约 5 分钟。空格暂停或继续，左右键快退或快进。',
 '点「回到课堂」或按 Esc，回到刚才的第 6 页。',
 '点「下一页」继续。时间紧时可以直接跳过影片。'])
topic(289,'第 11–13 页    /    战略支点','从一条路线讲到四个堵点','../pack-lotus/hover',[
 '选好路线，悬停金色莲花，观察四个关键词。',
 '点金色莲花看协作，再点「追问堵点」「看原话」。',
 '回到同一条路线，切换制度、标准、通关、货币。',
 '比较破局方案，回看两处引文，疏通后进入第 14 页。'])
topic(435,'第 22–28 页    /    早收清单','先选合作平台，再看交通和口岸','p23',[
 '第 22 页在地图上选平台，点箭头切换四个项目。',
 '从第 23 页开始逐项演示，或点「60 秒巡览」。',
 '讲解时可暂停。巡览停在第 28 页的口岸查验。',
 '再向右翻页，回到第 29 页原稿，讲规则机制。'])
rule(582)
text(33,610,'手机互动',15.4,'Bold',teal)
text(123,610,'扫码一次，保留页面。全程可发弹幕，路线与破局讨论自动换题。',10.8,'Text',muted)
for i,(key,value) in enumerate([
 ('加入','按 Q 选「开启 CloudBase 课堂」，手机可用流量。若有访问提示，倒计时后点「确定访问」。'),
 ('选路','第 11 页学生先选要素，老师依次点「入口」「市场」。手机若同时显示三组，选完直接提交。'),
 ('选稿','弹幕直接上屏。点「教师选稿」再点「电脑选稿」，或配对教师手机，选一份展示或两份对照。'),
 ('收尾','按 M 先「导出汇总」再点「结束互动」。教师手机配对须与电脑同网，详见《使用说明》。')]):
    text(33,632+i*18.6,key,10.4,'Bold',gold)
    text(76,632+i*18.6,value,10.3)
rect(33,706,w-66,85,'#eaf2f0')
for i,(k,v) in enumerate([('左右键','按步骤翻页'),('M','课堂目录'),('H','讲课提示'),('V','本页视频'),('P','对照原稿'),('Esc','关闭浮层')]):
    x=48+i*84.2
    text(x,733,k,12,'Bold',teal)
    text(x,752,v,10.4)
text(48,777,'原稿页也可点击画面继续。互动时按 P 对照原稿，再按一次返回，已选路线会保留。',10.2,'Text',muted)
text(33,816,'备用放映可打开「原稿备份」中的 PowerPoint 文件。视频另存在 Assets/video 目录。',9.4,'Text',muted)
c.showPage()
c.save()
read=PdfReader(out)
assert len(read.pages)==1
contents=read.pages[0].extract_text()
for phrase in ['推动粤港澳大湾区建设','点金色莲花看协作','先讲结论','第 29 页','手机互动']:
    assert phrase in contents,phrase
prefix=root/'制作校验.local/bayoriginal/teacher-card'
subprocess.run(['pdftoppm','-png','-r','123','-singlefile',str(out),str(prefix)],check=True)
shutil.copyfile(out,root/'Project/bay-area-original/上课操作卡.pdf')
print(out,out.stat().st_size)
