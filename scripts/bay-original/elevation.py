"""Decode numeric elevation samples for the classroom atlas renderer (not used during class)."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import io,time,urllib.request
import numpy as np
from PIL import Image

root=Path(__file__).resolve().parents[2]
cache=root/'制作校验.local/bayoriginal/p16/terrain'
cache.mkdir(exist_ok=True,parents=True)
# The range spans 74 N to 66 S, Web Mercator, z4. No political boundary data.
z=4
rows=range(3,12)
count=2**z
def get(key):
    x,y=key
    fname=cache/f'{z}-{x}-{y}.bin'
    if fname.exists() and fname.stat().st_size==131072:return
    url=f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url,timeout=15) as r:
                samples=np.asarray(Image.open(io.BytesIO(r.read())),dtype=np.int32)
            assert samples.shape[:2]==(256,256)
            # AWS Terrarium packs elevations in metres into the high 16 bits.
            dem=samples[:,:,0]*256 + samples[:,:,1] - 32768
            dem.astype('<i2').tofile(fname)
            return
        except Exception as exc:
            if attempt==3:raise RuntimeError(url) from exc
            time.sleep(.6)
keys=[(x,y) for y in rows for x in range(count)]
with ThreadPoolExecutor(max_workers=9) as pool:
    for i,_ in enumerate(pool.map(get,keys),1):
        if i%24==0:print(i,'of',len(keys),flush=True)
table=np.vstack([np.hstack([np.fromfile(cache/f'{z}-{x}-{y}.bin',dtype='<i2').reshape(256,256)
                           for x in range(count)]) for y in rows])
table.tofile(cache.parent/'relief.i16')
print(table.shape,table.min(),table.max())
