from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED
import hashlib, json, shutil, sys
root=Path(__file__).resolve().parents[2]
base=root/'制作校验.local/bayoriginal'
license_file=root/'制作校验.local/bayarea/node-LICENSE.txt'
project = root/'Project'/'bay-area-original'
drop = root/'交付.local'/'湾区智慧课堂-教师原稿版'
archive=drop.with_suffix('.zip')
runtime = Path('D:/Program Files/nodejs/node.exe')
assert runtime.is_file() and license_file.stat().st_size>30000
assert drop.resolve().is_relative_to((root/'交付.local').resolve())
drop.mkdir(exist_ok=True)
files=[]
with ZipFile(base/'native.zip') as z:
    assert z.testzip() is None
    assert b'fmv-pack-config' in z.read('index.html')
    assert [n for n in z.namelist() if n.lower().endswith('.mp4')]==['Assets/video/澳门一二三事件.mp4']
    assert hashlib.sha256(z.read('Assets/video/澳门一二三事件.mp4')).hexdigest()=='49b7c349b222031c1d86be57f5ce8107459a4a2b988a840eab7ca0bdd91c2cd4'
    assert json.loads(z.read('project.fmvmaker.json')) == json.loads((project/'project.fmvmaker.json').read_text(encoding='utf8'))
    for name in z.namelist():
        assert (drop/name).resolve().is_relative_to(drop.resolve())
        if name.endswith('/'): continue
        if name.startswith('Assets/'): assert z.read(name)==(project/name).read_bytes()
        if name in ('player.css','player.js','bay-scene.js','board.js','board.css'):
            assert z.read(name)==(root/'public/pack-template'/name).read_bytes()
        if name in ('启动播放器.bat','StartPlayer.bat','StartBoard.sh','启动播放器.command','启动播放器.sh'): continue
        if name=='flow-server.mjs': assert z.read(name)==(root/'public/pack-launcher/flow-server.mjs').read_bytes()
        if name=='使用说明.txt': assert '共两轮' in z.read(name).decode('utf8')
        z.extract(name,drop)
        files.append(name)
for src, name in [(runtime,'runtime/node.exe'),(license_file,'runtime/LICENSE.txt')]:
    target=drop/name
    target.parent.mkdir(parents=True,exist_ok=True)
    if not target.exists() or target.stat().st_size!=src.stat().st_size: shutil.copy2(src,target)
    assert hashlib.file_digest(src.open('rb'),'sha256').digest()==hashlib.file_digest(target.open('rb'),'sha256').digest()
    files.append(name)
print('Windows package extracted',len(files),flush=True)
if '--zip' in sys.argv:
    candidate=base/'package-verified.zip'
    for name in ('课堂流程.md','上课操作卡.pdf'):
        shutil.copyfile(project/name,drop/name)
        files.append(name)
    # Preserve the native animation/editing source separately from the classroom player.
    source_arg=sys.argv.index('--zip')+1
    original=Path(sys.argv[source_arg]).resolve() if source_arg<len(sys.argv) else project/'原稿备份'/'第12次课，澳与湾区1219版(4).pptx'
    assert hashlib.sha256(original.read_bytes()).hexdigest()=='c7fa3448bfb9eb4070ed0aacae49c785d7d4c6595d2add9a6feb1ed78cebc1a8'
    name='原稿备份/'+original.name
    (drop/name).parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(original,drop/name)
    files.append(name)
    with ZipFile(candidate,'w',compression=ZIP_DEFLATED,compresslevel=6) as z:
        for name in files:
            z.write(drop/name,name,compress_type=ZIP_STORED if name.endswith(('.jpg','.png','.mp4','.webp','.pdf','.pptx')) else ZIP_DEFLATED)
    with ZipFile(candidate) as z:
        assert z.testzip() is None
        assert len(z.namelist())==len(files)
        for name in files:
            assert hashlib.sha256(z.read(name)).digest()==hashlib.file_digest((drop/name).open('rb'),'sha256').digest()
    candidate.replace(archive)
    print(archive,archive.stat().st_size,'bytes',len(files),'files verified. SHA-256',hashlib.file_digest(archive.open('rb'),'sha256').hexdigest())
