"""Produce a printable, bookmarked 8-page teacher's field guide from the verified course."""
from pathlib import Path
import hashlib,shutil,subprocess,sys
from fontTools.ttLib import TTFont as Face
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase import pdfmetrics
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.lib.colors import HexColor
from reportlab.pdfgen import canvas
from pypdf import PdfReader
from PIL import Image
ROOT=Path(__file__).resolve().parents[2]
COURSE=ROOT/'Project/bay-area-full'
QC=ROOT/'制作校验.local/bayfull'
TMP=ROOT/'tmp/pdfs/bay-full'
TMP.mkdir(parents=True,exist_ok=True)
OUT=ROOT/'output/pdf'
OUT.mkdir(parents=True,exist_ok=True)
PDF=OUT/'湾区智慧课堂-教师手册.pdf'
W,H=A4
def font(name,style,w):
    chars=Path(__file__).read_text(encoding='utf8')+''.join(chr(i) for i in range(32,127))
    chars+=Path(COURSE/'课堂流程.md').read_text(encoding='utf8')
    cache=TMP/(name+hashlib.md5(chars.encode()).hexdigest()[:9]+'.ttf')
    if not cache.exists():
        f=Face('C:/Windows/Fonts/Noto'+style+'SC-VF.ttf')
        s=subset.Subsetter();s.populate(text=chars);s.subset(f)
        instantiateVariableFont(f,{'wght':w},inplace=True)
        f.save(cache)
    pdfmetrics.registerFont(TTFont(name,cache))
font('S','Sans',430);font('B','Sans',695);font('H','Serif',795)
c=canvas.Canvas(str(PDF),pagesize=A4,pageCompression=1)
c.setAuthor('赤心画布')
c.setTitle('久久为功 推动粤港澳大湾区建设 | 教师手册')
c.setSubject('形势与政策 第十二次课')
ink='#12383A'; teal='#0b6561'; rust='#a94827'; sub='#3F5F5B'; sea='#082f38'
butter='#fff4d9'; line='#c5d3c9'; gold='#ffd59d'; tint='#e9f0e9'; paper='#fcfaf3'
L,R=39,W-39;B=R-L
def box(x,y,w,h,color):
    c.setFillColor(HexColor(color));c.rect(x,H-y-h,w,h,stroke=0,fill=1)
def rule(y,x=L,w=B,color=line):box(x,y,w,.68,color)
def txt(x,y,value,size=11,face='S',color=ink,align='left'):
    value=str(value)
    c.setFillColor(HexColor(color));c.setFont(face,size)
    f={'left':c.drawString,'right':c.drawRightString,'center':c.drawCentredString}[align]
    f(x,H-y,value)
def para(x,y,s,limit,size=11.4,leading=18,face='S',color=ink,maxrows=7):
    rows=[]
    for src in s.split('\n'):
        current=''
        for ch in src:
            if pdfmetrics.stringWidth(current+ch,face,size)>limit-size*.32 and current and ch not in '。，“、！？）】》；：%’”':
                if current[-1] in '【（“《':rows.append(current[:-1]);current=current[-1]
                else:rows.append(current);current=''
            current+=ch
        if current:rows.append(current)
    if len(rows)>maxrows:print('WRAP',len(rows),s[:25])
    for j,row in enumerate(rows):txt(x,y+j*leading,row.strip(),size,face,color)
    return y+(len(rows)-1)*leading
def image(src,x,y,w,height=None,frame=True):
    p=src if isinstance(src,Path) else QC/(src+'.jpg')
    r=ImageReader(str(p));sw,sh=r.getSize()
    h=height or w*sh/sw
    if frame:box(x-.6,y-.6,w+1.2,h+1.2,line)
    c.drawImage(r,x,H-y-h,w,h,mask='auto',preserveAspectRatio=True,anchor='c')
def anchor(i,name):
    c.bookmarkPage('p'+str(i));c.addOutlineEntry(name,'p'+str(i),level=0)
def link(i,x,y,w,h):
    c.linkRect('', 'p'+str(i),(x,H-y-h,x+w,H-y),relative=0,thickness=0)
def head(i,tag,title,hint):
    anchor(i,title);box(0,0,W,H,paper)
    txt(L,42,'形势与政策   /   教师手册',10,'B',teal);txt(R,42,tag,10,'B',rust,'right');rule(56)
    txt(L,96,title,24.5,'H')
    txt(L,120,hint,11,'S',sub)
def end(i):
    rule(794)
    txt(L,815,'粤港澳大湾区    /    第十二次课',9,'B',teal)
    if i!=1:
        txt(R-54,815,'返回目录',9,'S',sub,'right');link(1,R-108,799,60,24)
    txt(R,815,str(i).zfill(2)+' / 08',10,'B',teal,'right');c.showPage()
def screen(y,src,kicker,title,copy,prompt='',w=194,h=148):
    image(src,L,y,w)
    tx=L+w+19;wt=R-tx
    txt(tx,y+10,kicker,9.7,'B',rust)
    txt(tx,y+34,title,15.3,'H')
    bottom=para(tx,y+55,copy,wt,11,17,maxrows=4)
    if prompt:bottom=para(tx,bottom+22,prompt,wt,10.8,16,'B',teal,2)
    if bottom>y+h-7:print('EDGE',src,bottom,y+h)
    rule(y+h-4)
def note(y,topic,body,height=74):
    box(L,y,B,height,tint);box(L,y,3.5,height,teal)
    txt(L+15,y+21,topic,11.7,'B',teal)
    para(L+15,y+41,body,B-30,10.7,16,'S',ink,2)
anchor(1,'全课节奏')
box(0,0,W,H,paper)
image(COURSE/'Assets/image/潮起珠江.png',0,0,W,W*9/16,False)
txt(39,62,'形势与政策     第十二次课',12,'B',butter)
txt(38,141,'久久为功',39,'H','#fffdf5')
txt(39,181,'推动粤港澳大湾区建设',21.5,'H','#fffdf5')
txt(39,229,'教 师 手 册',14,'B',gold)
txt(L,375,'同饮一江水的三地，怎样一起做成一件事？',19.5,'H')
para(L,402,'从学生想去哪里讲起，再让一条跨城路线经历协作、受阻和疏通。最后，请每位学生把自己想做的事，改写成七天内可以完成的一步。',B,11.3,18)
txt(L,456,'按课时选节奏',13.5,'B',teal)
txt(R,456,'点击下列段落，跳到相应讲法',9.5,'S',sub,'right')
box(L,469,B,26,teal)
for x,s in [(L+10,'课堂段落'),(239,'课件原页'),(326,'单节 45 分钟'),(451,'双节 90 分钟')]:txt(x,487,s,10,'B','#ffffff')
for j,(i,name,p,short,long_) in enumerate([
 (3,'从照片到数字','1-8','0-6','0-11'),(4,'战略支点与堵点','9-13','6-18','11-32'),
 (5,'差异与合作','14-20','18-24','32-45'),(6,'平台与交通','21-27','24-33','45-63'),
 (7,'规则与人心','28-30','33-38','63-75'),(8,'研究、访谈与行动','31-33','38-45','75-90')]):
    y=519+j*32
    txt(L+10,y,f'{j+1:02d}',10.8,'B',rust);txt(L+37,y,name,11.2,'B')
    for x,t in [(239,p),(326,short+' 分'),(451,long_+' 分')]:txt(x,y,t,10.6)
    rule(y+10);link(i,L,y-20,B,31)
box(L,710,B,59,sea);txt(L+15,734,'第一次上课，先试这两步',13,'H',butter)
txt(L+15,754,'第 2 页试扫码和投影。第 4 页按顺序演练一条路线，建议单独打印。',10.7,'S','#DAF0E9')
link(2,L,710,B/2,59);link(4,L+B/2,710,B/2,59)
end(1)
head(2,'开课准备   /   约 3 分钟','开一间手机和大屏相连的课堂','一次扫码，七轮互动。弹幕全程直接上屏，作品由老师选取后展示。')
for j,(title,body) in enumerate([
 ('打开课堂','解压整个文件夹，在 Windows 电脑双击“启动互动课堂.bat”，保留启动窗口。已在赤心画布中，直接点“课堂模式”。'),
 ('学生加入','按 Q 选“开启 CloudBase 课堂”。学生可用流量，扫码后保留页面。有访问提示时，倒计时后点“确定访问”。'),
 ('教师配对','在“教师选稿”中点“电脑选稿”。也可用同网的教师手机扫选稿窗口中的码，点“教师配对”，在电脑输入手机显示的六位码。'),
 ('结束本班','按 M，先导出汇总，再点“结束互动”并确认。汇总只有人数与选项分布。新班级重新扫码。')]):
    y=161+104*j
    txt(L,y,str(j+1).zfill(2),11.4,'B',rust);txt(L+27,y,title,14,'H')
    para(L,y+21,body,231,10.8,16.5,'S',ink,4)
for x,src,label in [(286,'pack-class/08-desk','教师选稿'),(428,'pack-lectern/09','手机讲课')]:
    image(src,x,152,125,292,False)
    txt(x+62.5,467,label,10.4,'B',teal,'center')
para(285,492,'点手机顶部“讲课”，提示只在手机上显示。用绿色按钮翻页，也可切换堵点、暂停视频和计时。点“选稿”回到回答列表。学生改稿后需重新选中才会上屏。',267,10.5,16,'S',sub,4)
rule(562)
txt(L,592,'翻页笔与键盘',15.4,'H')
for j,(key,what) in enumerate([('左 / 右方向键','前一步或下一步'),('M','目录和统计'),('H','本幕讲课提示'),('Q','手机互动或学生码'),('V','相册内播放澳门影像'),('Esc','关闭弹层或回到课堂')]):
    x=L+(j%2)*270;y=622+j//2*26
    txt(x,y,key,10.7,'B',teal);txt(x+96,y,what,10.5)
note(704,'没连上课堂网络也能讲','无外网时按 Q 选“仅用局域网”，所有设备接入同一个可互访的网络。单机可打开 index.html 放澳门影像、演示地图。按 H 的提示会投到大屏。')
end(2)
head(3,'原稿 1-8   /   开场','先说一件自己的事，再读一张图','开场收下的愿望，会在结课时回到大屏。可以只选两张照片细讲。')
screen(145,'screens/02','第 1-3 页    /    互动一','你为什么想去另一座城市？','按 Q，请学生选升学、实习、创业或文化交流。读出分布，选一份带有城市和理由的回答。','“如果去一次，你想带去什么？想带回什么？”',h=150)
screen(301,'pack-lotus/macau','第 4-5 页    /    看图竞猜','四张图里，哪些联系一直存在？','看水库、国庆旧照、电视剧和澳门旧照。猜完再揭晓，用供水、乡情、历史记忆和彼此支持串起三地。','第 4 张揭晓后按 V 看澳门“一二三”事件，约 5 分钟。',h=142)
screen(450,'screens/04','第 6-8 页    /    全国占比','先看国土面积，再看人口与产出','从外到内读三个圆环。让学生比较占比，再说出一种能支撑湾区经济活动的产业或服务。','“哪一环最短？哪一环最长？”',h=128)
screen(586,'screens/04-3','第 7 页    /    互动二','换个指标，结论还成立吗？','选“经济总量”，点“先猜结果”。投票后公布结果，再切到“人均产出”并排序。请学生解释人口规模的影响。','看创新集群时，让学生读出城市全名。',h=133)
note(728,'比较时留意口径','原表约数适合看量级。创新集群与行政区的边界不同，先看清指标再判断。',height=56)
end(3)
head(4,'原稿 9-13   /   互动三、四','一条路线，讲清“战略支点”','用学生路线做推演。图中的协作项目是课堂假设，先请学生说自己的设想。')
for k,(src,title,body) in enumerate([
 ('pack-lotus/hover','选一条路线','进入湾区，手机先选要素。老师在“手机选项”依次点“入口”“市场”。手机若已显示三组，可直接选完提交。'),
 ('pack-class/11-basin','点“看湾区协作”','悬停金色莲花，观察四个词。点莲花看协作示例。假设人才从珠澳窗口出发，去海外办演出，还需要谁帮忙？'),
 ('pack-class/14-quote','点“追问堵点”，停一下，再看原话','先让学生猜困难。点“看原话”，突出一个国家、两种制度、三个关税区、三种货币。'),
 ('pack-class/15-jam-3','回到湾区，点选一处堵点','制度看合同，标准看验收，通关看乐器，货币看票房。请学生指出谁停下了，谁在下游等待。'),
 ('pack-class/16-decision','点“如果全部统一？”','按 Q 先收判断。比较全部统一、各办各的、保留差异并衔接规则。哪种做法省事？又可能丢掉什么优势？'),
 ('pack-class/17-release','追问破局，回到同一个项目','点“再看原话”“下一处重点”，依次突出“国际上没有先例”“要大胆闯、大胆试”。点“回到项目”，提出办法后再点“试着疏通”。')
]):
    y=144+k*106
    image(src,L,y,159)
    txt(213,y+17,f'{k+1:02d}',11,'B',rust);txt(237,y+17,title,13.6,'H')
    para(213,y+40,body,R-213,11.25,17.4,maxrows=3)
    if k<5:rule(y+97)
end(4)
head(5,'原稿 14-20   /   案例','保留哪些差异，协调哪些环节？','试着把“战略支点”解释给一位没有到过湾区的人听。')
screen(145,'screens/07-2','第 14 页    /    黄金交易','在上海成交，能在香港提金吗？','先猜再点四个节点。符合条件的境外机构可参与人民币计价的国际板交易，香港交割需要选择相应合约。','“两地各自提供了什么服务？”',h=140)
screen(293,'file/gold-3','第 14-15 页    /    地球仪','换个位置看同一个问题','伦敦看现货参考价，纽约看期货合约，沪深看上期所指定金库，沪港看上金所国际板。下一幕比较向西、向南和反向联系。','新增一个交割地点，能证明全球定价格局变化吗？',h=150)
screen(451,'file/lost','第 16 页    /    三种联通','关掉一个条件，看看谁受影响','想象澳门青年到珠海参加项目。依次关闭硬联通、软联通或心联通，指出旅程在哪一步遇到困难，再恢复条件。','去得了，办得成，愿意留下。',h=133)
screen(592,'file/team-4','第 17-20 页    /    十一城协作','给两个城市安排一项共同任务','点珠海和“看看推荐搭档”。学生先说两城的优势，再点项目名称，分别打开两地分工。用自由配对换一个搭档，最后完成三道快答。','“任务换给另一座城，还缺什么？”',h=143)
txt(L,768,'讲课提示',11.2,'B',rust)
txt(L+63,768,'11 组推荐分工均为课堂构想，可以鼓励学生提出另一种组合。',10.7,'S',sub)
end(5)
head(6,'原稿 21-27   /   早收清单','先挑合作平台，再走一条跨城线路','用选址说明各有侧重，用门到门的时间看交通改变了哪些生活选择。')
screen(145,'pack-stages/site','第 21 页    /    四大合作平台','把项目放到哪儿，为什么？','试文旅合作、专业服务、航运外贸、联合科研。可依次考虑横琴、前海、南沙、河套。换一个选址，再比较功能。','还可以点开支持港澳青年就业创业的条例。',h=148)
screen(303,'pack-stages/bridge','第 22-27 页    /    交通六站','沿地图看六个站点','点“60 秒巡览”，从大桥出发，沿三维地图依次看六个站点。可以随时暂停、接管视角，或切回单站查看资料图。','时间有限时，在一站停下来细讲。',h=145)
txt(L,478,'选一站问下去',15.7,'H')
for i,(no,name,question) in enumerate([
 ('22','港珠澳大桥','同一个人多次过桥，人次会怎样变化？'),
 ('23','广深港高铁','西九龙到广州南最快 47 分钟，还需要预留哪些时间？'),
 ('24','深中通道','约两小时缩短到约半小时，哪些工作可以安排在同一天？'),
 ('25','城际接驳','从新塘南到两座机场，哪一段适合你的行程？'),
 ('26','车辆跨境','三种安排分别让哪一地的车，往哪个方向开？'),
 ('27','口岸查验','旅客和车辆各走哪条通道？两地如何减少重复手续？')]):
    y=512+32*i
    rule(y-19);txt(L,y,no,10.8,'B',rust);txt(L+33,y,name,11,'B');txt(L+142,y,question,10.4,'S',sub)
note(707,'过渡到规则','路通了，工程师到另一地接项目，原来的执业资格怎么用？让大家带着这道题进入下一幕。')
end(6)
head(7,'原稿 28-30   /   互动五','从“路通了”讲到“我愿意来”','从具体事务到共同经历，追问学生为什么愿意投入时间。')
screen(145,'file/rules','第 28 页    /    五道配对','左边选难题，右边找办法','答错时先读提示，让学生换一种解释。答对后读出适用的条件。最后再问，之前那条路线可以借用哪种办法？','“减少重复材料，意味着可以不做审查吗？”',h=147)
txt(L,317,'配对速查',13.6,'H')
for j,(a,b) in enumerate([
 ('跨境执业','执业资格互认'),('产品标准','湾区标准'),('科研经费','科研资金跨境拨付'),
 ('药品器械','港澳药械通'),('异地服务','政务服务跨境通办')]):
    x=L+(j%2)*265;y=345+j//2*25
    txt(x,y,a,10.4,'B',teal);txt(x+77,y,b,10.7)
rule(413)
screen(430,'pack-lotus/stage20','第 29 页    /    每周五的选择','为什么从澳门赶回佛山夜训？','点线索，等学生提出猜想，再点“看报道”。换成队友的视角想一想，每周都能等到他归队意味着什么？','“是什么让队员愿意每周回来？”',h=140)
screen(579,'screens/21','第 30 页    /    三地志愿者','今天你是哪个赛区的志愿者？','选一个赛区处理具体情境。点“认识吉祥物”看中华白海豚原型。再按 Q，请学生分享一个真实的湾区故事。','“当时谁做了什么，让你觉得彼此很近？”',h=139)
note(728,'称谓要区分','“喜洋洋”和“乐融融”是吉祥物。本幕提到的近五万名“小海豚”指赛会志愿者。',height=56)
end(7)
head(8,'原稿 31-33   /   互动六、七','从“我想去”到“我准备做”','小组探究先查证，同伴访谈先倾听。请学生留下自己能执行的一步。')
screen(145,'screens/22','第 31 页    /    小组探究','一分钟讲一项可以查证的发现','三选一。升学组给出申请条件，高校组查两校的真实联系，推介组说出三个优点和一个职业机会。请学生记录本组问题。','AI 提供线索。请学生打开学校或政府原文核实。',h=145)
screen(298,'screens/23','第 32 页    /    面向未来','你想用自己的专业解决什么？','在科技创新、市场一体化、制度型开放、区域协同、发展与安全中选一个。让学生点进议题，联系自己刚才做的选择。','“谁会用到你学的本领？”',h=141)
image(QC/'pack-class/personal.png',L,467,184)
txt(L,745,'学生行动卡示例',10.2,'B',teal)
txt(258,481,'第 33 页    /    两分钟访谈',10,'B',rust)
txt(258,512,'让同伴把计划说具体',16.2,'H')
para(258,541,'先 A 采访 B，再交换角色。说一段真实经历，问方向、专业和城市，再问已经有哪些准备。复述对方的目标，给出一条能做的建议。',290,11.5,18)
txt(258,628,'“未来七天，你准备在哪一天做什么？”',12,'B',teal)
para(258,659,'按 Q，依次发“方向”和“下一步”。局域网版可在手机生成并保存行动卡。比较开场与结尾的全班分布，两题不同，不能据此推断个人变化。',290,11.2,18)
txt(258,759,'按 M 导出汇总，结束互动前先保存。',11.6,'B',rust)
end(8)
c.save()
reader=PdfReader(PDF)
assert len(reader.pages)==8
assert len(reader.outline)==8
for i,page in enumerate(reader.pages):
    words=page.extract_text()
    assert '第十二次课' in words
    if i==3:assert '制度' in words and '通关' in words and '大胆试' in words
shutil.copy2(PDF,COURSE/'教师手册.pdf')
if '--render' in sys.argv:
    subprocess.run(['pdftoppm','-r','94','-png',str(PDF),str(QC/'guide')],check=True)
print(PDF,PDF.stat().st_size,'bytes',len(reader.pages),'pages')
