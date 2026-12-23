"""Bake a numeric relief field for the offline WebGL classroom.

Pillow decodes Terrarium numbers. No tile images are distributed. The three
channels are transformed elevation, signed shore distance,
and local relief shadow. Rows run from north to south. The map frame is
shared by estuary.py and estuary.ts. See the project's source notes.
Requires estuary.py dependencies, numpy, scipy, pillow.
"""
import gzip
from concurrent.futures import ThreadPoolExecutor
from math import floor, ceil
import numpy as np
import requests
import shapely as geo
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
from PIL import Image
from estuary import ROOT, TILES, WIDTH, HEIGHT, origin_x, origin_y, tile_width, read

RES = 1.5
X, Y = int(WIDTH * RES), int(HEIGHT * RES)
T = tile_width / 2
X0, Y0 = floor(origin_x/T), floor(origin_y/T)
X1, Y1 = ceil((origin_x+WIDTH)/T), ceil((origin_y+HEIGHT)/T)
KEYS = [(x,y) for x in range(X0,X1) for y in range(Y0,Y1)]
FIELD = ROOT / 'src/components/lesson/bay/spatial/estuary.field.gz'
DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/10'


def tile(key):
    x, y = key
    target = TILES / f'terrarium-10-{x}-{y}.png'
    if target.exists():
        return
    for retry in range(3):
        try:
            r = requests.get(f'{DEM}/{x}/{y}.png', timeout=25)
            r.raise_for_status()
            target.write_bytes(r.content)
            return
        except requests.RequestException:
            if retry == 2:
                raise


def elevation():
    dem = np.zeros(((Y1-Y0)*256,(X1-X0)*256), dtype='float32')
    for x,y in KEYS:
        c, r = (x-X0)*256, (y-Y0)*256
        rgb = np.asarray(Image.open(TILES / f'terrarium-10-{x}-{y}.png'), dtype='float32')
        dem[r:r+256,c:c+256] = rgb[:,:,0]*256 + rgb[:,:,1] + rgb[:,:,2]/256 - 32768
    cols = ((np.arange(X)+.5)/RES + origin_x)/T*256 - X0*256 - .5
    rows = ((np.arange(Y)+.5)/RES + origin_y)/T*256 - Y0*256 - .5
    data = map_coordinates(dem, np.meshgrid(rows,cols,indexing='ij'), order=1, mode='nearest')
    hills = np.sqrt(np.clip(data-3,0,1200))
    occlusion = np.maximum(0, gaussian_filter(hills,8) - hills)
    return np.minimum(hills*7.35,255), np.minimum(occlusion*29,255)


def shores():
    features = [geom for x in range(416,420) for y in range(221,225)
                for layer,geom in read((x,y)) if layer == 'water']
    water = geo.union_all(features, grid_size=.03)
    geo.prepare(water)
    ys, xs = np.ogrid[:Y,:X]
    wet = geo.contains_xy(water,(xs+.5)/RES,(ys+.5)/RES)
    return np.clip(128 + (distance_transform_edt(~wet)-distance_transform_edt(wet))*3,0,255)


if __name__ == '__main__':
    with ThreadPoolExecutor(max_workers=5) as pool:
        print(f'Preparing {len(KEYS)} elevation tiles',flush=True)
        list(pool.map(tile,KEYS))
    print('Baking height and ambient occlusion',flush=True)
    height, ao = elevation()
    print('Computing shoreline distance',flush=True)
    distance = shores()
    # Channel planes + quantization keep the script small in a USB-stick export.
    # Elevation stays at 64 levels, shore at full precision within 3 km.
    field = np.stack([np.round(height/4)*4, np.clip(distance,66,190),
                      np.round(ao/16)*16])
    field = np.clip(np.round(field),0,255).astype('uint8')
    FIELD.parent.mkdir(parents=True, exist_ok=True)
    FIELD.write_bytes(gzip.compress(field.tobytes(), compresslevel=6, mtime=0))
    print(FIELD,field.shape,FIELD.stat().st_size)
