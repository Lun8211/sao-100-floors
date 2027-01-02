import test from 'node:test';
import assert from 'node:assert/strict';
import { leanShadow } from '../lean-shadow.js';
import * as r170 from '../../../demos/floor-041/three.module.min.js';

const map = (T, format = T.RGBAFormat) => new T.WebGLRenderTarget(64, 64, { format });
/** The few WebGL calls the module makes, written down in `calls`. */
const renderer = () => {
  const all = new WeakMap(), calls = [], gl = {
    DRAW_FRAMEBUFFER_BINDING: 'bound', DRAW_FRAMEBUFFER: 'draw', COLOR_ATTACHMENT0: 'c0', TEXTURE_2D: '2d', getParameter: (what) => ({ bound: 'screen' })[what],
    bindFramebuffer: (which, f) => { assert.equal(which, 'draw'); calls.push(['bind', f]); }, framebufferTexture2D: (_, slot, _2, t) => calls.push(['attach', slot, t]), deleteTexture: (t) => calls.push(['delete', t]),
  };
  return { calls, info: { memory: { textures: 9 } }, getContext: () => gl, properties: { get: (o) => all.get(o) ?? all.set(o, {}).get(o) } };
};

test('three.js that reads the depth (r187): the unread colour gets one small channel', () => {
  const T = { RGBAFormat: 1, RedFormat: 2, ShaderChunk: { shadowmap_pars_fragment: 'texture2D( depths, uv ).r' } }, light = { shadow: { map: null } }, one = (format) => ({ texture: { format } });
  leanShadow(T, renderer(), light);
  light.shadow.map = one(1);
  assert.equal(light.shadow.map.texture.format, 2);
  light.shadow.map = one(7); // VSM: its colour is read
  assert.equal(light.shadow.map.texture.format, 7);
  light.shadow.map = null;
  assert.equal(light.shadow.map, null);
  assert.equal(T.ShaderChunk.shadowmap_pars_fragment, 'texture2D( depths, uv ).r');
});

test('three.js that packs the depth into the colour (r170): the shaders read the depth picture once the target is made', () => {
  assert.equal(r170.REVISION, '170');
  const gl = renderer(), light = new r170.DirectionalLight(), before = r170.ShaderChunk.shadowmap_pars_fragment;
  leanShadow(r170, gl, light); leanShadow(r170, gl, new r170.DirectionalLight());
  const chunk = r170.ShaderChunk.shadowmap_pars_fragment;
  assert.notEqual(chunk, before);
  assert.equal(chunk.match(/float leanDepth/g).length, 1);
  assert.match(chunk, /step\( compare, leanDepth\( texture2D\( depths, uv \) \) \)/);
  const target = map(r170), colour = target.texture;
  light.shadow.map = target;
  assert.equal(target.texture, colour);
  assert.equal(colour.format, r170.RedFormat);
  gl.properties.get(target).__webglFramebuffer = {}; // three.js has made it
  assert.equal(target.texture, target.depthTexture);
  assert.deepEqual([target.depthTexture.image.width, target.depthTexture.type], [64, r170.UnsignedIntType]);
  assert.equal(target.textures[0], colour);
});

test('the unread colour is taken off once, after three.js has made the target', () => {
  const gl = renderer(), light = new r170.DirectionalLight();
  leanShadow(r170, gl, light);
  const target = map(r170); light.shadow.map = target;
  assert.equal(light.shadow.map, target);
  assert.deepEqual(gl.calls, []); // not made yet
  gl.properties.get(target).__webglFramebuffer = 'made'; gl.properties.get(target.textures[0]).__webglTexture = 'colour';
  assert.equal(light.shadow.map, target);
  const once = [['bind', 'made'], ['attach', 'c0', null], ['bind', 'screen'], ['delete', 'colour']];
  assert.deepEqual(gl.calls, once);
  assert.equal(gl.properties.get(target.textures[0]).__webglTexture, undefined); // three.js would delete it and count it down once more
  assert.equal(gl.info.memory.textures, 8);
  void light.shadow.map;
  assert.deepEqual(gl.calls, once);
  light.shadow.map = null; // a new size: the next target is stripped as well
  const next = map(r170); light.shadow.map = next; Object.assign(gl.properties.get(next), { __webglFramebuffer: 'made 2' }); gl.properties.get(next.textures[0]).__webglTexture = 'colour 2'; void light.shadow.map;
  assert.equal(gl.calls.length, 8);
  assert.equal(gl.info.memory.textures, 7);
  light.shadow.map = null; light.shadow.map = target; void light.shadow.map; // the first one again: nothing left to take off
  assert.equal(gl.calls.length, 8);
});

test('a colour three.js has no handle of is left alone', () => {
  const gl = renderer(), light = new r170.DirectionalLight();
  leanShadow(r170, gl, light);
  const target = map(r170); light.shadow.map = target; gl.properties.get(target).__webglFramebuffer = 'made'; void light.shadow.map;
  assert.deepEqual([gl.calls, gl.info.memory.textures], [[], 9]);
});

test('a map whose colour is read (VSM) keeps it', () => {
  const gl = renderer(), light = new r170.DirectionalLight();
  leanShadow(r170, gl, light);
  const target = map(r170, r170.RGFormat); target.depthTexture = new r170.DepthTexture(64, 64); light.shadow.map = target;
  gl.properties.get(target).__webglFramebuffer = 'made'; void light.shadow.map;
  assert.deepEqual(gl.calls, []);
});

test('`fine: false` keeps 16 bits of depth on r170', () => {
  const light = new r170.DirectionalLight();
  leanShadow(r170, renderer(), light, { fine: false });
  light.shadow.map = map(r170);
  assert.equal(light.shadow.map.depthTexture.type, r170.UnsignedShortType);
});
