// Walking with a thumb. Put a finger down on the left side and drag: a little way to walk, farther
// to run. The right side turns the view. This floor has no fighting, so one ring is all it needs.
const REACH = 58, START = .20; // pixels to the edge of the ring; the share of it that counts as standing still

export const onTouch = () => matchMedia('(pointer: coarse)').matches;

export function createStick(canvas) {
  const ring = document.createElement('div'), knob = document.createElement('i'); ring.id = 'stick'; ring.hidden = true; ring.setAttribute('aria-hidden', 'true'); ring.append(knob); canvas.after(ring);
  let id = null, from = null; const way = { x: 0, z: 0, much: 0, run: false };
  const still = () => { id = null; way.x = way.z = way.much = 0; way.run = false; ring.hidden = true; };
  return {
    way, still,
    /** Returns true if this finger is now the walking one. */
    down(e) {
      if (e.pointerType !== 'touch' || id !== null || e.clientX > innerWidth * .45) return false;
      id = e.pointerId; from = { x: e.clientX, y: e.clientY }; ring.style.transform = `translate(${from.x}px, ${from.y}px)`; knob.style.transform = ''; ring.hidden = false; return true;
    },
    move(e) {
      if (e.pointerId !== id) return false;
      const x = (e.clientX - from.x) / REACH, y = (e.clientY - from.y) / REACH, far = Math.hypot(x, y), k = far > 1 ? 1 / far : 1; knob.style.transform = `translate(${x * k * REACH}px, ${y * k * REACH}px)`;
      way.run = far > 1.25; way.much = far < START ? 0 : Math.min(1, (far - START) / .45); way.x = way.much ? x / far : 0; way.z = way.much ? y / far : 0; ring.classList.toggle('run', way.run); return true;
    },
    up(e) { if (e.pointerId !== id) return false; still(); return true; },
  };
}
