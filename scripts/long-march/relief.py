"""Render offline regional elevation charts. Python 3, numpy, scipy, requests, Pillow.
Data: Mapzen Terrain Tiles on AWS, SRTM/GMTED2010 courtesy of USGS.
Coordinates in the lesson are WGS84, projected using the same Mercator frame.
"""
import io
import json
import math
import concurrent.futures
from pathlib import Path

import requests
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "Project/weidazhuanzhe-smart/Assets/image"
CACHE = ROOT / "制作校验.local/terrain"
CACHE.mkdir(exist_ok=True, parents=True)
OUT.mkdir(exist_ok=True, parents=True)


def tile(coords):
    z, x, y = coords
    path = CACHE / f"{z}-{x}-{y}.png"
    if not path.exists():
        url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
        for i in range(3):
            try:
                r = requests.get(url, timeout=20)
                r.raise_for_status()
                Image.open(io.BytesIO(r.content)).verify()
                path.write_bytes(r.content)
                break
            except Exception:
                if i == 2:
                    raise
    raw = np.asarray(Image.open(path), dtype=np.float32)
    return raw[:, :, 0] * 256 + raw[:, :, 1] + raw[:, :, 2] / 256 - 32768


def mercator(lat):
    return math.degrees(math.asinh(math.tan(math.radians(lat))))


def elevation(view, width=2880, height=1620, oversample=1.5):
    lon, lat, scale, cx, cy, zoom = view
    factor = 256 * 2**zoom / 360
    # Render oversize for export. Bounds correspond exactly to a 1920 x 1080 stage.
    ax = (180 + lon + (np.arange(width)/oversample - cx)/scale) * factor
    ay = (180 - mercator(lat) + (np.arange(height)/oversample - cy)/scale) * factor
    tx, ty = (range(math.floor((a[0]-2)/256), math.floor((a[-1]+2)/256)+1) for a in (ax, ay))
    keys = [(zoom,x,y) for y in ty for x in tx]
    print(f'{len(keys)} elevation tiles for {lon}, {lat}',flush=True)
    with concurrent.futures.ThreadPoolExecutor(6) as pool:
        pieces = dict(zip(keys, pool.map(tile, keys)))
    dem = np.block([[pieces[zoom,x,y] for x in tx] for y in ty])
    u, v = np.meshgrid(ax-tx[0]*256, ay-ty[0]*256)
    return map_coordinates(dem, [v,u], order=3)


def render(name, view):
    h = elevation(view)
    meters = math.cos(math.radians(view[1]))*111320/(1.5*view[2])
    # Cartographic multi-scale shading, balancing local ridges against broad plateaus.
    def light(sigma, exaggeration):
        sy, sx = np.gradient(gaussian_filter(h,sigma) * (exaggeration/meters))
        return (0.63*sx+0.46*sy+0.625)/np.sqrt(sx*sx+sy*sy+1) - 0.625
    lum = 0.5*light(0.7, 2.2) + 0.35*light(2.2, 3.6) + 0.15*light(7, 5)
    rng = np.random.default_rng(1934)
    grain = rng.normal(0, 2.0, h.shape)
    shade = 123*lum + grain
    levels = [0, 300, 700, 1250, 2200, 3150, 4100, 4900, 6500]
    colors = [(214,218,182),(212,208,170),(221,206,166),(224,200,151),(208,172,126),(192,154,120),(204,173,140),(233,214,187),(254,248,227)]
    color = np.stack([np.interp(h, levels, channel) for channel in zip(*colors)],axis=2)
    color += shade[...,None]*[1.03,0.98,0.89]
    # Pale paper for the instructor's left column; no boundaries or modern roads.
    t = np.clip((np.arange(2880)/1.5 - 485)/230, 0, 1)
    t = t*t*(3-2*t)
    paper = [248,237,213] + 0.95*grain[...,None]
    color = color*t[None,:,None] + paper*(1-t[None,:,None])
    Image.fromarray(np.uint8(np.clip(color,0,255))).save(OUT / (name+'.jpg'),quality=91,subsampling=0,optimize=True)
    print(name, h.min(), h.max(), flush=True)


def campaign_relief():
    # Equal x/y scale in Web Mercator so MapStage can move the camera
    # independently of the label, evidence, and timeline layers.
    lon, lat, scale = 107.4, 28.1, 384
    h = elevation([lon, lat, scale, 2048, 1536, 9], 4096, 3072, 1.0)
    meters = math.cos(math.radians(lat)) * 111320 / scale
    def slope(sigma, weight):
        dy, dx = np.gradient(gaussian_filter(h, sigma) / meters * weight)
        return (0.67 * dx + 0.52 * dy + 0.53) / np.sqrt(1 + dx*dx + dy*dy) - .53
    shade = .55*slope(.72, 1.6) + .35*slope(2.4, 1.9) + .1*slope(8, 2)
    levels = [0,300,540,840,1190,1590,2100,2700,3700,5500]
    tones = [(148,172,162),(164,183,167),(186,193,167),(210,202,169),(227,207,167),
             (214,184,145),(202,165,122),(224,196,160),(238,217,184),(250,243,225)]
    base = np.stack([np.interp(h, levels, ch) for ch in zip(*tones)], axis=2)
    grain = np.random.default_rng(193501).normal(0, 2.6, h.shape)
    base += (shade*142 + grain)[...,None] * [1.12, 1, .88]
    Image.fromarray(np.clip(base,0,255).astype('uint8')).save(OUT / '赤水战局地貌.jpg',quality=93,subsampling=0,optimize=True)


if __name__ == '__main__':
    campaign_relief()
    for name, view in json.loads(Path(__file__).with_name('views.json').read_text(encoding='utf8')).items():
        render(name, view)
