"""Compose the course's local self-contained films, using the teacher's
archive, the atlas' frame sequence and original instrument synthesis.
From repository root, render-camera.cjs first, then python -X utf8 films.py.
"""
from pathlib import Path
from functools import lru_cache
import subprocess as sp
import numpy as np
from scipy.signal import butter,sosfilt
from scipy.io import wavfile
from PIL import Image,ImageDraw,ImageFont,ImageOps
import sys

root=Path(__file__).resolve().parents[2]
scratch=root/'制作校验.local/bayfull'
assets=root/'Project/bay-area-full/Assets'
W,H,FPS,SR=1920,1080,24,48000
ivory='#fff8e9'
gold='#ffca7b'
mist='#a6e7db'
films=[
('同饮一江水',[
 ('珠江夜航.jpg','珠江口','很多人的一天','从一杯水开始。'),
 ('新丰江水库.jpg','广东河源','水从山里来','新丰江水库所在的新丰江，是东江的支流。'),
 ('香港招商局.jpg','香港，1970 年','抬头看这座楼','国庆节，香港招商局大楼挂起了巨幅画像。'),
 ('大地恩情.jpg','香港，1980 年','荧屏里的家乡','香港拍摄的《大地恩情》，把故事写在广东香山。'),
 ('澳门街景.jpg','澳门','一条街，两种风景','在澳门的街头，你能认出哪些文化留下的痕迹？'),
 ('桥上日落.jpg','今天的珠江口','从同饮一江水','到一起做成一件事，我们还需要什么？')
]),
('一小时的距离',[
 (0,'珠江口','一小时的距离','从一座城到另一座城，你会怎样走？'),
 (1,'香港　珠海　澳门','港珠澳大桥','沿着跨海通道，珠江口东西两岸有了新的连接。'),
 (2,'2025 年　珠海公路口岸','3,000 万人次','这一年，口岸出入境客流首次突破这道门槛。'),
 (3,'香港西九龙　广州南','广深港高铁','从西九龙出发，列车经深圳向广州驶去。'),
 (4,'香港西九龙　福田','最快 14 分钟','车程之外，还要把哪些时间算进去？'),
 (5,'深圳　中山','深中通道','过去，驾车从深圳到中山约需两小时。'),
 (6,'跨越伶仃洋','约 30 分钟','通道开通后，两座城市之间的车程大幅缩短。'),
 (7,'白云机场　新塘南　深圳机场','城际接驳','从新塘南出发，坐城际列车可以分别前往两座机场。'),
 (8,'横琴口岸','联合一站式查验','车辆驶进一条车道，两地部门怎样配合？'),
 (9,'再看珠江口','桥通了，路通了','两地的人要一起做事，还要打通什么？')
]),
('同一条船',[
 ('澳门街景.jpg','澳门　放学后','每周五放学以后','一名澳门高中生，会赶回佛山参加龙船夜训。'),
 ('龙船入弯.png','佛山南海　叠滘','弯道就在眼前','如果你坐在船上，最需要听清谁的声音？'),
 ('十五运会.png','2025 年　第十五届全国运动会','从一艘船到一场比赛','广东、香港、澳门一起办赛，三地青年并肩服务。'),
 ('赛场互动.jpg','观众刚刚抵达','换你来当志愿者','一位外地观众听不懂广播，你会怎么帮他？'),
 ('维港.jpg','回到你的生活','哪一刻，你觉得彼此很近？','想一件发生在你身边的小事，讲给同桌听。')
])]
def score(k,duration,filename=None):
    rng=np.random.default_rng(100+k)
    n=duration*SR
    mix=np.zeros((n,2))
    def voice(start,note,seconds,gain,pan,soft=False):
        j=round(start*SR)
        v=mix[j:j+int(seconds*SR)]
        if not v.size:return
        t=np.arange(len(v))/SR
        hz=440*2**((note-69)/12)
        if soft:
            x=np.sin(2*np.pi*hz*t+.14*np.sin(2*np.pi*4.8*t))
            x+=.44*np.sin(2*np.pi*(hz*1.002)*t+.38)+.18*np.sin(4*np.pi*hz*t)
            env=np.minimum(1,t/.62)*np.minimum(1,(t[-1]-t)/1.2)
        else:
            x=sum(a*np.sin(2*np.pi*hz*r*t)*np.exp(-t*r*.38) for r,a in [(1,1),(2.002,.29),(3.004,.12),(4.01,.045),(5.02,.02)])
            env=np.minimum(1,t/.015)*np.minimum(1,(t[-1]-t)/.4)*np.exp(-.63*t)
        v+=((env*x*gain)[:,None])*np.sqrt([1-pan,pan])
    # A modal theme with complementary pentatonic figures, felt keys and sustained strings.
    harmonies=[(38,50,57,64,66),(35,47,54,62,69),(31,43,50,59,62),(33,45,52,59,64),
               (35,47,54,62,66),(30,42,49,57,64),(31,43,50,57,62),(33,45,52,61,64)]
    melodies=[[74,76,78,81,78,76,74,69],[66,69,74,76,78,81,83,81],[78,76,74,69,71,74,76,74]]
    for b in range(duration//3):
        end=b>=duration//3-2
        chord=harmonies[0 if end else (b+2*k)%8]
        for i,p in enumerate(chord):
            voice(b*3+i*.05,p,4.6,.036 if i else .073,[.5,.33,.7,.16,.87][i],True)
        if not end:
            for i,v in enumerate([1,2,3,2,4,2,3,2] if k==1 else [1,2,3,4]):
                voice(b*3+i*(.375 if k==1 else .75),chord[v],3,.077/(1+i*.1),.44)
        if k==1 and not end:
            for i in range(4):
                voice(b*3+i*.75,chord[0],.34,.12 if not i else .07,.46)
        if end:
            if b==duration//3-2:voice(b*3,74,5,.16,.55)
            continue
        voice(b*3+.19,melodies[k][b%8],3.1,.14,.57)
        if b%2:voice(b*3+1.69,melodies[k][(b+1)%8],2.6,.105,.61)
    t=np.arange(n)/SR
    for side in (0,1):
        tide=sosfilt(butter(2,[200,3600],btype='bandpass',fs=SR,output='sos'),rng.normal(0,1,n))
        mix[:,side]+=tide*(.003+.007*np.cos(t*.61+side*.26)**6)
        for delay,amp in ((.246,.14),(.383,.1),(.587,.053)):
            off=int(delay*SR)
            mix[off:,side]+=mix[:-off,1-side]*amp
    mix*=np.clip(np.minimum(t/1.1,(duration-t)/2.2),0,1)[:,None]
    path=scratch/(filename or f'bed{k}.wav')
    wavfile.write(path,SR,np.int16(mix*(24700/abs(mix).max())))
    return path

@lru_cache(None)
def font(px,serif=False):
    f=ImageFont.truetype('C:/Windows/Fonts/'+('NotoSerifSC-VF.ttf' if serif else 'msyh.ttc'),px)
    if serif:f.set_variation_by_axes([790])
    return f
def smooth(v):
    v=min(1,max(0,v))
    return v*v*(3-2*v)
def overlay(r,k):
    c=Image.new('RGBA',(W,H));d=ImageDraw.Draw(c)
    d.text((114,95),r[1],font=font(36),fill=mist)
    d.line((114,162,215,162),fill=mist,width=4)
    d.text((108,765),r[2],font=font(87,True),fill=gold if k==1 and r[0] in [2,4,6] else ivory)
    d.text((116,912),r[3],font=font(46),fill=ivory)
    return c
def make(k):
    title,rows=films[k]
    audio=score(k,len(rows)*6)
    # Legacy drafts stay outside both current classroom projects.
    out=scratch/'archived-cuts'/(title+'.mp4')
    out.parent.mkdir(parents=True,exist_ok=True)
    args=['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1920x1080','-r','24','-i','-', '-i',str(audio),'-map','0:v','-map','1:a','-c:v','libx264','-crf','18','-preset','fast','-threads','6','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-af','loudnorm=I=-20:LRA=8:TP=-2','-ar','48000','-movflags','+faststart',str(out)]
    p=sp.Popen(args,stdin=sp.PIPE)
    base=Image.new('RGB',(W,H),'#051a25')
    y=np.linspace(0,1,H)
    mask=Image.fromarray(np.uint8(255*(.66*np.maximum(0,1-y/.35)**1.8+.88*np.minimum(1,np.maximum(0,(y-.52)/.36))**1.3))[:,None]).resize((W,H))
    for i,row in enumerate(rows):
        layer=overlay(row,k)
        if k!=1:
            img=Image.open(assets/'image'/row[0]).convert('RGB')
            if (k==0 and i in (1,2,3)) or row[0]=='赛场互动.jpg':
                bg=base.copy()
                # Preserve the complete content and aspect ratio of each historical source.
                photo=ImageOps.contain(img,(995,862),method=Image.Resampling.LANCZOS)
                x=1270-photo.width//2
                bg.paste(ImageOps.expand(photo,9,'#f3e7cf'),(x-9,490-photo.height//2))
            else:
                focus={'澳门街景.jpg':.04,'十五运会.png':0}.get(row[0],.5)
                bg=ImageOps.fit(img,(W,H),method=Image.Resampling.LANCZOS,centering=(.5,focus))
            bg.paste(base,(0,0),mask)
        for j in range(144):
            if k==1:
                bg=Image.open(scratch/'frames'/('%04d.jpg'%(i*144+j)))
                bg.paste(base,(0,0),mask)
            fade=smooth((j+1)/13)*smooth((144-j)/14)
            frame=bg.copy()
            if j>3:
                a=smooth((j-4)/18)
                frame.paste(layer,(0,round((1-a)*26)),layer)
                if a<1: frame=Image.blend(bg,frame,a)
            draw=ImageDraw.Draw(frame)
            draw.line((115,1028,1805,1028),fill='#304956',width=2)
            draw.line((115,1028,115+1690*((i+j/144)/len(rows)),1028),fill=gold,width=4)
            if fade<1:frame=Image.blend(base,frame,.28+.72*fade)
            p.stdin.write(frame.tobytes())
        print(title,i+1,flush=True)
    p.stdin.close()
    if p.wait():raise RuntimeError(out)
    print(out.name,out.stat().st_size,flush=True)

if __name__=='__main__':
    for k in ([int(i) for i in sys.argv[1:]] or [0,1,2]):make(k)
