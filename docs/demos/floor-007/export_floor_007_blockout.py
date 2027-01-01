"""Export the floor-007 planning SVG's metre coordinates to blockout.json.

Same pipeline as floor-041 (scripts/export_floor_041_blockout.py): the
planning SVG is the single source of truth; this script derives the 3D
blockout data from its layers, and the in-game map displays the same SVG.
Coordinates are metres, north up, +Z south, origin at arena centre.
"""
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

here = Path(__file__).resolve().parent
plan = here / 'floor-007-plan.svg'
svg = ET.parse(plan)


def layer(name):
    return svg.find(f".//*[@id='{name}']")


data = {'ground': [], 'boxes': [], 'bridges': [], 'roads': [], 'pois': []}

# Bridge/boardwalk centre lines: streets stroke #998a78 (041 convention).
for el in layer('streets'):
    if el.get('stroke') == '#998a78':
        nums = list(map(float, re.findall(r'-?[0-9.]+', el.get('d', ''))))
        if len(nums) == 4:
            data['bridges'].append(nums)
    elif el.tag.endswith('path'):
        data['roads'].append([el.get('d'), el.get('stroke'),
                              float(el.get('stroke-width', 1))])
    elif el.tag.endswith('circle'):
        data['roads'].append(['circle', float(el.get('cx', 0)),
                              float(el.get('cy', 0)), float(el.get('r')),
                              el.get('stroke'), float(el.get('stroke-width', 1))])

for name in ('geography', 'landmarks', 'houses'):
    if name == 'landmarks':
        data['streetStart'] = len(data['ground'])
    for el in layer(name):
        a = el.attrib
        if el.tag.endswith('rect') and 'transform' in a:
            # translate(x z) rotate(angle)：rotate(a x z) 只繞點旋轉，圖上色塊會全疊在原點
            x, z, angle = map(float, re.findall(r'-?[\d.]+', a['transform']))
            is_landmark = name == 'landmarks'
            data['boxes'].append([x, z, float(a['width']),
                                  float(a['height']), angle, is_landmark])
            if is_landmark:
                data['pois'].append({
                    'name': a.get('data-name'), 'x': x, 'z': z,
                    'provisional': a.get('data-provisional') == 'true'})
        elif el.tag.endswith('path'):
            fill = a.get('fill', 'none')
            if fill.startswith('url'):
                fill = '#cfe3c2'
            data['ground'].append([a['d'], fill, a.get('stroke', 'none'),
                                   round(float(a.get('stroke-width', 0)), 2)])
        elif el.tag.endswith('circle') and a.get('fill') not in (None, 'none'):
            data['ground'].append([float(a.get('cx', 0)), float(a.get('cy', 0)),
                                   float(a['r']), a['fill']])
        elif el.tag.endswith('rect'):
            data['ground'].append([float(a['x']), float(a['y']),
                                   float(a['width']), float(a['height']),
                                   a.get('fill')])

data['trees'] = []
for tree in layer('orchards'):
    center, scale = tree.attrib['transform'].split(') scale(')
    x, z = map(float, center.removeprefix('translate(').split())
    data['trees'].append([x, z, float(scale[:-1])])

out = here / 'blockout.json'
out.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')),
               encoding='utf8')
print({k: len(v) if isinstance(v, list) else v for k, v in data.items()})
print('pois:', [(p['name'], p['x'], p['z'], p['provisional']) for p in data['pois']])
