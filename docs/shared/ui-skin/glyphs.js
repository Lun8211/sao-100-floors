// ai_assisted: true · human_reviewed: false
// Solid 32x32 pictograms for weapon, item and sword-skill slots. They take the text colour.
const turned = (d) => `<g transform="rotate(45 16 16)">${d}</g>`;
const GLYPHS = {
  hammer: turned('<path d="M8.5 3.5h15l1.5 2v5l-1.5 2h-15l-1.5-2v-5zM14.4 12.5h3.2V30h-3.2z"/>'),
  sword: turned('<path d="M14.2 4 16 .8 17.8 4v16.4h-3.6zM9.6 20.4h12.8v2.3H9.6zM14.9 22.7h2.2v5h-2.2zM16 27.2l2 2-2 2-2-2z"/>'),
  rapier: turned('<path d="M15.2 2.6 16 0l.8 2.6v18h-1.6zM10.4 23.2c0-3.6 2.4-5.8 5.6-5.8s5.6 2.2 5.6 5.8h-2.2c0-2.2-1.4-3.6-3.4-3.6s-3.4 1.4-3.4 3.6zM14.9 21h2.2v9.6h-2.2z"/>'),
  falchion: turned('<path d="M13.6 20.4 14 8c.2-4 3-6.800 7-7.600-.6 7-.8 13.400-2.800 20zM10.200 20.400h11.200v2.300H10.200zM14.900 22.700h2.200v6.600l-1.100 1.500-1.100-1.500z"/>'),
  dash: '<path d="M8 16 23.500 11.200 31 16l-7.500 4.800zM1 9.800l15-1.700-11 3.200zM1 22.200l15 1.700-11-3.200zM0 15.200h6v1.600H0z"/>',
  main: '<path d="M3 26.500C15.500 25.500 24.500 16.500 26.500 2c5.500 13.500-5 29-23.500 24.500zM3.500 19C11 17.500 16 12.500 17.800 5.500c1.400 8-5.300 14.700-14.300 13.500z"/>',
  guard: '<path fill-rule="evenodd" d="M16 2 27.500 6v9c0 7.300-4.700 12.300-11.500 15C9.200 27.300 4.500 22.300 4.500 15V6zm0 3.200L7.500 8.200V15c0 5.500 3.300 9.400 8.500 11.700z"/>',
  switch: '<path d="M3 13.600h16.200V8.400L30 15H3zM29 18.400H12.800v5.200L2 17h27z"/>',
  burst: '<path d="m16 .5 2.700 12.800L31.500 16l-12.800 2.700L16 31.500l-2.700-12.800L.5 16l12.800-2.700zM6 6l5 3.400L9.400 11zM26 6l-5 3.400 1.600 1.600zM6 26l5-3.400L9.400 21zM26 26l-5-3.400 1.600-1.600z"/>',
  fillet: '<path fill-rule="evenodd" d="M2 16C7 8 16.500 7.300 22.500 13L30 8.500 28 16l2 7.500-7.500-4.500C16.500 24.700 7 24 2 16zm6.800-2.600a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400z"/>',
  oil: '<path fill-rule="evenodd" d="M16 2c5.400 7.300 9 11.900 9 17.300a9 9 0 0 1-18 0C7 13.900 10.600 9.300 16 2zm-5.600 17.200c0 3.300 2.300 5.600 5.400 5.700v-2.200c-1.900-.1-3.200-1.500-3.200-3.500z"/>',
  crystal: '<path d="M16 1 24 9.500 16 31 8 9.500z"/>'
};

export const glyphNames = Object.keys(GLYPHS);
export const glyph = (name) => `<svg class="glyph" viewBox="0 0 32 32" aria-hidden="true">${Object.hasOwn(GLYPHS, name) ? GLYPHS[name] : GLYPHS.burst}</svg>`;

/** Fills every element that names its pictogram in `data-glyph`. */
export function paintGlyphs(root = document) {
  for (const el of root.querySelectorAll('[data-glyph]')) el.innerHTML = glyph(el.dataset.glyph);
}
