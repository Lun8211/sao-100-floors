// ai_assisted: true · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import { liftFor } from './camera-lift.js';
const base = { distance: 6, wallGap: 0.45, minDistance: 0.03, probeRadius: 0.22, boxes: [], capsules: [], bodies: [] };
const wall = (gap, top = Infinity) => (o, d, far) => { const t = d.z > 1e-6 ? (gap - o.z) / d.z : Infinity, r = d.y > 1e-6 ? (top - o.y) / d.y : Infinity; return Math.min(t > 0 ? t : 0, r, far) ; };
const at = { x: 0, y: 1.85, z: 0 };
test('open ground leaves the chosen angle alone', () => assert.equal(liftFor(at, 0, 0.15, { ...base, cast: () => Infinity }), 0));
test('a wall right behind the player raises the view', () => { const l = liftFor(at, 0, 0.15, { ...base, cast: wall(1) }); assert.ok(l >= 0.9 && 0.15 + l <= 1.35, String(l)); });
test('a low roof does not send the camera into the ceiling', () => assert.equal(liftFor(at, 0, 0.15, { ...base, cast: wall(1, 2.4) }), 0));
