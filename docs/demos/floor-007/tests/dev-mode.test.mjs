import assert from 'node:assert';
import { DEV_TELEPORTS, parseDevFlag, flyVertical, formatDevHud } from '../dev-mode.js';
assert.equal(parseDevFlag('?dev=1'), true); assert.equal(parseDevFlag(''), false);
assert.equal(DEV_TELEPORTS.find(t=>t.id==='viewpoint').x, 292);
assert.equal(flyVertical(new Set(['Space'])),1); assert.equal(flyVertical(new Set(['KeyC'])),-1);
assert.match(formatDevHud({x:1,y:2,z:3,fps:60,calls:100,fly:true}),/calls:100/);
console.log('dev-mode tests pass');
