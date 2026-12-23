"""Encode the walkthrough from timestamped Chrome frames and independent local music."""
from pathlib import Path
from PIL import Image
import json, subprocess as sp, sys
from films import score, root, scratch
import bisect
dir=scratch/'preview'
clips=json.loads((dir/'clips.json').read_text(encoding='utf8'))
fps=24
length=sum(s['seconds'] for s in clips)
assert length==90
bed=scratch/'preview-90.wav'
if not bed.exists():score(1,length,bed.name)
dest=root/'交付.local'/'湾区智慧课堂-实机预览.mp4'
candidate=dir/'review.mp4'
parts=[(0,'同饮一江水'),(9,'比较四大湾区'),(12,'战略支点'),(15,'学生点选与教师选稿'),
       (24,'从人才到联合演出'),(33,'设堵与破局'),(48,'沪港黄金与全球市场'),
       (54,'城市协作和四个平台'),(60,'交通与口岸'),(72,'规则与龙船'),(78,'访谈与行动卡')]
markers=dir/'chapters.txt'
markers.write_text(';FFMETADATA1\ntitle=粤港澳大湾区 · 赤心画布课堂实机预览\n'+''.join(
    '[CHAPTER]\nTIMEBASE=1/1000\nSTART='+str(1000*t)+'\nEND='+str(1000*(parts[i+1][0] if i+1<len(parts) else length))+'\ntitle='+name+'\n'
    for i,(t,name) in enumerate(parts)),encoding='utf8')
args=['ffmpeg','-loglevel','error','-y','-f','image2pipe','-framerate',str(fps),'-vcodec','mjpeg','-i','pipe:0',
      '-i',str(bed),'-i',str(markers),'-map','0:v','-map','1:a','-map_chapters','2','-map_metadata','2',
      '-vf','scale=1920:1080:out_color_matrix=bt709:in_range=pc:out_range=tv,format=yuv420p,fade=t=in:st=0:d=0.33,fade=t=out:st=89.45:d=0.55',
      '-c:v','libx264','-crf','16','-preset','fast','-threads','6','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
      '-c:a','aac','-b:a','192k','-ar','48000','-af','loudnorm=I=-19:LRA=8:TP=-2','-movflags','+faststart',str(candidate)]
with sp.Popen(args,stdin=sp.PIPE) as enc:
    stamp=0
    for i,s in enumerate(clips):
        frames=s['frames']
        times=[f['elapsed'] for f in frames]
        assert times[0]==0 and times==sorted(times)
        last=-1
        for n in range(s['seconds']*fps):
            k=bisect.bisect_right(times,n*1000/fps)-1
            if k!=last:
                file=dir/frames[k]['file']
                with Image.open(file) as source:assert source.size==(1920,1080)
                raw=file.read_bytes()
                last=k
            enc.stdin.write(raw)
        stamp+=s['seconds']
        print(stamp,s['name'],flush=True)
    enc.stdin.close()
    assert not enc.wait()
info=json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-show_chapters','-print_format','json',str(candidate)]))
assert len(parts)==len(info['chapters'])
assert int(info['streams'][0]['nb_frames'])==fps*length
assert abs(float(info['streams'][1]['duration'])-length)<.025
candidate.replace(dest)
print('Film encoded',dest,dest.stat().st_size,'bytes',len(info['chapters']),'chapters')
