"""Build the offline SVG water layer. Requires requests, shapely 2, mapbox-vector-tile 2.
Coordinates use Web Mercator, as in BayMap.tsx. No administrative borders.
"""
import math
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import mapbox_vector_tile
import requests
from shapely import make_valid, union_all
from shapely.affinity import affine_transform
from shapely.geometry import box, shape

ROOT = Path(__file__).resolve().parents[2]
TILES = ROOT / '制作校验.local' / 'bayarea' / 'tiles'
TILES.mkdir(exist_ok=True, parents=True)
VERSION = os.getenv('OPENFREEMAP_VERSION', '20261214_190122_pt')
WEST, NORTH, SCALE = 112.59, 23.605, 510
WIDTH, HEIGHT = 1080, 960
merc = math.degrees(math.asinh(math.tan(math.radians(NORTH))))
origin_x, origin_y = (180 + WEST) * SCALE, (180 - merc) * SCALE
tile_width = 360 * SCALE / 512


def read(key):
    x, y = key
    tile = TILES / f'{VERSION}-9-{x}-{y}.pbf'
    if not tile.exists():
        url = f'https://tiles.openfreemap.org/planet/{VERSION}/9/{x}/{y}.pbf'
        response = requests.get(url, timeout=30)
        response.raise_for_status()
        tile.write_bytes(response.content)
    data = mapbox_vector_tile.decode(tile.read_bytes(), default_options={'y_coord_down': True})
    dx, dy = x * tile_width - origin_x, y * tile_width - origin_y
    frame = box(dx, dy, dx + tile_width, dy + tile_width).intersection(box(-2, -2, WIDTH+2, HEIGHT+2))
    features = []
    for layer in ['water', 'waterway', 'landcover']:
        if layer not in data:
            continue
        k = tile_width / data[layer]['extent']
        for feature in data[layer]['features']:
            klass = feature['properties'].get('class')
            if layer == 'landcover' and klass not in ('wood', 'forest'):
                continue
            if layer == 'waterway' and klass not in ('river', 'canal'):
                continue
            geom = affine_transform(shape(feature['geometry']), [k, 0, 0, k, dx, dy])
            if not geom.is_valid:
                geom = make_valid(geom)
            if geom.intersects(frame):
                features.append((layer, geom.intersection(frame)))
    return features


def path(geom, cutoff):
    if geom.is_empty:
        return ''
    if hasattr(geom, 'geoms'):
        return ''.join(path(part, cutoff) for part in geom.geoms)
    if geom.geom_type == 'Polygon':
        if geom.area < cutoff:
            return ''
        return path(geom.exterior, 0) + ''.join(path(ring, 0) for ring in geom.interiors if ring.length > 6)
    if geom.geom_type not in ('LineString', 'LinearRing') or geom.length < cutoff:
        return ''
    coords = ' '.join(f'{x:.1f},{y:.1f}' for x, y in geom.coords)
    return 'M' + coords + ('Z' if geom.is_ring else '')


def generate():
    keys = [(x, y) for x in range(416, 420) for y in range(221, 225)]
    with ThreadPoolExecutor(max_workers=4) as pool:
        features = [item for group in pool.map(read, keys) for item in group]

    def trace(layer, tolerance, cutoff):
        geom = union_all([g for t, g in features if t == layer], grid_size=.03)
        return path(geom.simplify(tolerance), cutoff)

    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {WIDTH} {HEIGHT}" width="1080" height="960">
<title>珠江口水系 · 教学示意</title>
<desc>OpenFreeMap {VERSION} z9 · © OpenMapTiles · © OpenStreetMap contributors https://www.openstreetmap.org/copyright
Derived water and woodland geometries under ODbL 1.0 https://opendatacommons.org/licenses/odbl/1-0/
Web Mercator west {WEST}, north {NORTH}, {SCALE} units per degree of longitude.</desc>
<defs>
  <linearGradient id="sea" x1="0" y1="0" x2=".32" y2="1">
    <stop stop-color="#9bccca"/><stop offset=".62" stop-color="#66b5b6"/><stop offset="1" stop-color="#23898f"/>
  </linearGradient>
  <pattern id="ripples" width="46" height="12" patternUnits="userSpaceOnUse">
    <path d="M0 6Q11.5 3 23 6T46 6" fill="none" stroke="#d7ffff" stroke-opacity=".17" stroke-width=".75"/>
  </pattern>
  <path id="water" fill-rule="evenodd" d="{trace('water', .67, 4)}"/>
</defs>
<path fill="#f2efdf" d="M0 0H1080V960H0Z"/>
<path fill="#dce5cd" fill-rule="evenodd" d="{trace('landcover', 1.7, 42)}"/>
<path d="{trace('waterway', .75, 4)}" stroke="#82b9b6" stroke-width="1.6" fill="none"/>
<use href="#water" stroke="#fffbeb" stroke-width="3" fill="url(#sea)"/>
<use href="#water" stroke="#459a9e" stroke-width=".88" fill="url(#ripples)"/>
</svg>'''
    output = ROOT/'Project/bay-area/Assets/image/珠江口水系.svg'
    output.write_text(svg, encoding='utf8')
    print(output, len(svg))


if __name__ == '__main__':
    generate()
