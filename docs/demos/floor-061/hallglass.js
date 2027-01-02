// hallglass.js — 彩玻璃长什么颜色（2026-12-27）
//   花纹在 hallmat.js（一串圆牌的高窗、像花瓣的大圆窗、小格子窗），这里只把颜色调浓一点；窗户自己发亮（lairrock.js）和阳光穿过去印在水面、墙上的颜色（lairsun.js）用同一段，印出来才会跟窗户一样
//   u＝花纹的位置（零件自己带的 uv）、t＝哪一种窗（零件自己带的深浅 0～1）、px＝一个画素在花纹上多大
//   要用的地方得先有 hallmat.js 的 HALL_SURF
export const GLASS_GLSL = /* glsl */`
vec3 glassDeep(vec3 c) { return pow(max(c, vec3(0.0)), vec3(1.45)) * 1.15; }
vec3 glassC(vec2 u, float t, float px) { return glassDeep(hallSurf(140.0, t, 0.3, u, vec3(0.0), vec3(0.0, 0.0, 1.0), px, vec2(0.0), vec2(0.0), vec3(1.0), 0.0).em); }
`;
// 光穿过玻璃（g＝玻璃的颜色；1＝没有玻璃的洞）以后变什么颜色。k＝多带颜色：光柱淡一点（0.3）、印在石头和水面上浓一点（0.7）
export const TINT_GLSL = /* glsl */`vec3 wlTint(vec3 g, float k) { return mix(vec3(sqrt(dot(g, vec3(0.3, 0.5, 0.2)))) * 0.85, g * 1.9, k); }`;
