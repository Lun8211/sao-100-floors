import { shared } from './chance.js';
import { T, sin, tau, canvas, wood, round } from './kit.js';
import { kindle } from './glow.js';
const seed = shared('joinery', 43029);
const grain = canvas(512, (c, n) => {
  c.fillStyle = '#d9c5ac';
  c.fillRect(0, 0, n, n);
  for (let i = 0; i < 820; i++) {
    let y = seed() * n,
      t = seed() * 6;
    c.beginPath();
    c.moveTo(-1, y);
    for (let j = 0; j <= 64; j++) {
      const x = j * 8,
        r = Math.hypot(x - 280, (y - 242) * 3);
      c.lineTo(
        x,
        y +
          sin(t + x * 0.03) * 1.2 +
          sin(y * 0.08 + sin(x * 0.013)) * 3 +
          Math.exp((-r * r) / 7800) * 12 * sin(y * 0.053),
      );
    }
    c.strokeStyle = i % 4 === 0 ? '#ffffd947' : '#3c1d1036';
    c.lineWidth = seed() * 1.8;
    c.stroke();
  }
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    c.ellipse(280, 242, 8 + i * 5.8, 2 + i * 2, 0.05, 0, tau);
    c.strokeStyle = '#36160759';
    c.stroke();
  }
});
export const chestnut = new T.MeshStandardMaterial({
  map: grain,
  bumpMap: grain,
  bumpScale: 0.009,
  roughness: 0.59,
});
const amber = canvas(256, (c, n) => {
  const g = c.createLinearGradient(0, 0, n, 0);
  for (const [pos, v] of [
    [0, '#261006'],
    [0.12, '#d37811'],
    [0.22, '#ffde8a'],
    [0.25, '#fffacd'],
    [0.275, '#974509'],
    [0.38, '#3b1606'],
    [0.55, '#cf6410'],
    [0.6, '#ffcc58'],
    [0.63, '#fff3b4'],
    [0.68, '#b76f13'],
    [0.87, '#924211'],
    [1, '#311307'],
  ])
    g.addColorStop(pos, v);
  c.fillStyle = g;
  c.fillRect(0, 0, n, n);
  for (let i = 0; i < 200; i++) {
    c.fillStyle = '#ffefa847';
    c.fillRect(seed() * n, seed() * n, 2, 3);
  }
});
export const lantern = new T.MeshStandardMaterial({
  emissive: 0xffae3e,
  emissiveIntensity: 0.98,
  emissiveMap: amber,
  color: 0xffb341,
  roughness: 0.34,
});
kindle(lantern, 1.35);

// 端面拋光及木纖維微裂紋，遠距離由像素足跡淡出。
chestnut.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <map_fragment>',
      `
    #include <map_fragment>
    vec2 timberUv=vMapUv;
    float cutEnd=min(timberUv.x,1.-timberUv.x);
    float pore=texture2D(map,timberUv*vec2(1.53,3.74)).g;
    float chip=(1.-smoothstep(.001,.024+0.02*pore,cutEnd))*(.14+.6*pore);
    float fiber=(1.-smoothstep(.03,.24,pore))*(1.-smoothstep(.001,.006,fwidth(timberUv.y)));
    diffuseColor.rgb *= 1.-fiber*.38;
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.46,.23,.094),chip*.34);
  `,
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `
    #include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+.18*fiber-.16*chip+.057*(.53-pore),.36,1.);
  `,
    );
};
chestnut.customProgramCacheKey = () => 'chestnut-weathered';
