"""Verify both teacher deliveries in new directories independent of the development server."""
from pathlib import Path
from tempfile import mkdtemp
import sys,os,hashlib,zipfile,json,subprocess
from pypdf import PdfReader

root=Path(__file__).resolve().parents[2]
work=root/'制作校验.local/bayoriginal'
movie='Assets/video/澳门一二三事件.mp4'
source=Path(sys.argv[1])
sha=lambda path: hashlib.file_digest(path.open('rb'),'sha256').hexdigest()
out=Path(mkdtemp(dir=work,prefix='两版解压-'))
print(out,flush=True)
for tag,edition,rounds,guide in [('original','教师原稿版',2,'上课操作卡.pdf'),('full','全程版',7,'教师手册.pdf')]:
    target=out/edition
    drop=root/'交付.local'/('湾区智慧课堂-'+edition)
    course=root/'Project'/('bay-area-'+tag)
    with zipfile.ZipFile(drop.with_suffix('.zip')) as z:
        assert z.testzip() is None
        names=z.namelist()
        assert len(set(names))==len(names)
        assert all((target/name).resolve().is_relative_to(target) for name in names)
        assert [n for n in names if n.lower().endswith(('.mp4','.mov','.avi','.wmv','.webm','.m4v'))]==[movie]
        z.extractall(target)
    assert all(sha(drop/name)==sha(target/name) for name in names)
    assert (target/movie).read_bytes()==source.read_bytes()==(course/movie).read_bytes()
    data=(target/'project.fmvmaker.json').read_text(encoding='utf8')
    assert (target/'project.fmvmaker.json').read_bytes()==(course/'project.fmvmaker.json').read_bytes() or json.loads(data)==json.loads((course/'project.fmvmaker.json').read_bytes())
    settings=json.loads(data)['liveSession']
    assert settings['showDanmaku'] and settings['cloudBoard'] and not settings.get('localBoardOnly')
    scenes=[n['data']['lesson'] for n in json.loads(data)['nodes'][1:]]
    assert [n['voyage']['film']['path'] for n in scenes if n['voyage'].get('film')]==[movie]
    assert sum(bool(n['voyage'].get('activity') or n['kind']=='flowBoard') for n in scenes)==rounds
    assert (target/'启动互动课堂.bat').is_file()
    instructions=(target/'使用说明.txt').read_text('utf8')+(target/'课堂流程.md').read_text('utf8')
    pdf=PdfReader(target/guide)
    assert len(pdf.pages)==(1 if tag=='original' else 8)
    instructions+=''.join(page.extract_text() for page in pdf.pages)
    assert all(word in instructions for word in ['1966','弹幕','CloudBase','莲花','入口','市场','选稿'])
    assert not any(word in instructions+data for word in ['《同饮一江水》','《同一条船》','《一小时的距离》','36 秒','60 秒短片','Assets/video/同饮','Assets/video/同一条船','Assets/video/一小时'])
    print('PASS',edition,len(names),'files',len(scenes),'scenes',rounds,'rounds, only original Macau video',sha(target/movie),flush=True)
    subprocess.run(['node','scripts/bay-'+tag+'/check-package.cjs','lotus','class'],cwd=root,
                   env={**os.environ,'PACK':str(target)},check=True)
print('PASS both extracted classroom players',flush=True)
