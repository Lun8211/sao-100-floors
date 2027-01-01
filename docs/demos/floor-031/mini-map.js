/**
 * The small round map in the corner: the survey of map.html round the player, up = where the camera looks. The goal is on it, at the rim if it is further away;
 * the way to it only when the player asks. ai_assisted: true
 * update({ x, z, heading, yaw, goals: [{ x, z, sign, followed }], way: [{ x, z }] | null })
 */
import { onDisc } from './quests/way-help.js';

const LAND = 720;              // metres across the survey, the arena in the middle
const RADIUS = 52;             // metres from the middle to the rim
const GOLD = '#ffc83f'; const DARK = '#1b150b';

export function createMiniMap(canvas) {
  const c = canvas.getContext('2d'); const survey = new Image(); survey.decoding = 'async'; let last = ''; let asked = false;
  const outline = (draw, fill, wide = 2.5) => { c.beginPath(); draw(); c.lineJoin = 'round'; c.lineWidth = wide; c.strokeStyle = DARK; c.stroke(); c.fillStyle = fill; c.fill(); };
  return {
    update({ x, z, heading, yaw, goals, way }) {
      if (!asked) { asked = true; survey.src = new URL('./floor-031-survey.webp', import.meta.url).href; }   // not before it is needed
      const size = canvas.clientWidth; if (!size) return; const dpr = Math.min(2, window.devicePixelRatio || 1); const ready = survey.complete && survey.naturalWidth > 0;
      const key = [x.toFixed(1), z.toFixed(1), heading.toFixed(2), yaw.toFixed(2), size, dpr, ready, way?.length, ...goals.flatMap((one) => [one.x.toFixed(1), one.z.toFixed(1), one.sign, one.followed])].join(); if (key === last) return; last = key;
      if (canvas.width !== Math.round(size * dpr)) canvas.width = canvas.height = Math.round(size * dpr);
      const r = size / 2; const scale = r / RADIUS; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, size, size);
      c.save(); c.beginPath(); c.arc(r, r, r, 0, Math.PI * 2); c.clip(); c.fillStyle = '#26302a'; c.fillRect(0, 0, size, size);
      c.translate(r, r); c.rotate(yaw); c.scale(scale, scale);
      if (ready) {   // only the piece that can be seen
        const px = survey.naturalWidth / LAND; const half = RADIUS * 1.03; const x0 = Math.max(-LAND / 2, x - half); const z0 = Math.max(-LAND / 2, z - half); const x1 = Math.min(LAND / 2, x + half); const z1 = Math.min(LAND / 2, z + half);
        if (x1 > x0 && z1 > z0) c.drawImage(survey, (x0 + LAND / 2) * px, (z0 + LAND / 2) * px, (x1 - x0) * px, (z1 - z0) * px, x0 - x, z0 - z, x1 - x0, z1 - z0);
      }
      if (way?.length > 1) {
        c.beginPath(); way.forEach((p, i) => (i ? c.lineTo(p.x - x, p.z - z) : c.moveTo(p.x - x, p.z - z))); c.lineJoin = c.lineCap = 'round';
        c.strokeStyle = 'rgba(20, 14, 4, 0.75)'; c.lineWidth = 5.5 / scale; c.stroke(); c.strokeStyle = GOLD; c.lineWidth = 2.8 / scale; c.stroke();
      }
      c.restore();
      const shade = c.createRadialGradient(r, r, r * 0.72, r, r, r); shade.addColorStop(0, 'rgba(8, 12, 16, 0)'); shade.addColorStop(1, 'rgba(8, 12, 16, 0.6)'); c.fillStyle = shade; c.beginPath(); c.arc(r, r, r, 0, Math.PI * 2); c.fill();
      c.textAlign = 'center'; c.textBaseline = 'middle';
      const north = onDisc(0, -1000, yaw, scale, r - 9); c.font = '700 11px system-ui, sans-serif'; c.lineWidth = 3; c.strokeStyle = DARK; c.lineJoin = 'round'; c.strokeText('北', r + north.x, r + north.y); c.fillStyle = '#e9eef2'; c.fillText('北', r + north.x, r + north.y);
      for (const one of [...goals].sort((a, b) => a.followed - b.followed)) {
        const at = onDisc(one.x - x, one.z - z, yaw, scale, r - 11); if (at.edge && !one.followed) continue;   // only the goal one follows waits at the rim
        c.save(); c.translate(r + at.x, r + at.y); if (!one.followed) c.scale(0.8, 0.8);
        if (at.edge) { c.save(); c.rotate(Math.atan2(at.x, -at.y)); outline(() => { c.moveTo(0, -11); c.lineTo(5.5, -4); c.lineTo(-5.5, -4); c.closePath(); }, GOLD); c.restore(); }
        outline(() => { c.moveTo(0, -8); c.lineTo(8, 0); c.lineTo(0, 8); c.lineTo(-8, 0); c.closePath(); }, one.followed ? GOLD : '#e9dcb8'); c.fillStyle = DARK; c.font = '900 11px system-ui, sans-serif'; c.fillText(one.sign, 0, 0.5); c.restore();
      }
      c.save(); c.translate(r, r); c.rotate(yaw + Math.PI - heading); outline(() => { c.moveTo(0, -8.5); c.lineTo(6, 6.5); c.lineTo(0, 3.2); c.lineTo(-6, 6.5); c.closePath(); }, '#fff'); c.restore();
    },
  };
}
