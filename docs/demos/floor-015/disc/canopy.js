// ai_assisted: true · human_reviewed: false
// Shared screen-door mask. A leaf and its distant representation must
// never write the same pixel in the transition band.
export const canopyDither = /* glsl */`
vec3 canopyTint(float hue, float height) {
  vec3 species = mix(vec3(1.08,1.,.84),vec3(.88,1.03,.98),hue);
  return species * mix(vec3(.77,.84,.9),vec3(1.19,1.12,.94),smoothstep(.16,.84,height));
}
float canopyThreshold() {
  vec2 p = floor(gl_FragCoord.xy);
  return fract(52.982 * fract(dot(p,vec2(.06711056,.00583715))));
}
`;

export const farLeaves = /* glsl */`
  // The atlas is baked on transparent black. Recover the colour of the
  // remaining foliage, rather than an average with the tile's background.
  vec2 atlas = vec2(textureSize(uIc,0));
  vec2 footprint = fwidth(vU)*atlas;
  float footprintPx = max(1.,max(footprint.x,footprint.y));
  vec4 canopy = texture(uIc,vU);
  vec3 objectN = texture(uIn,vU).xyz;
  if (canopy.a < .025 || canopyThreshold() >= vI.x) discard;
  float boost = 1.+.27*min(4.5,log2(footprintPx));
  vec3 leaf = canopy.rgb / canopy.a;
  float edge = smoothstep(.12,.63,canopy.a);
  vec3 hue = canopyTint(vI.z,vI.y);
  diffuseColor = vec4(leaf*leaf*hue*vTn*mix(.93,1.,edge),canopy.a*boost);
`;

// Lower trunk flares, with roots tapering below grade on the downhill side.
// The forks are only present in the close mesh, well within its existing crown.
export function treeRoots(mesh, species) {
  const r=[.27,.26,.16,.36][species], cell=species===2 ? 12 : -11;
  for (let i=0;i<5;i++) {
    const a=i*2.39996+species*.91, s=Math.sin(a), c=Math.cos(a);
    const length=r*(2.25+.32*(i%3));
    mesh.tube([[length*c,-.44,length*s,.035],
      [.56*length*c,.055,.56*length*s,r*.43],
      [.60*r*c,.42+.06*(i%3),.60*r*s,r*.34]],cell,4);
  }
}

// The original square grid spends its corners outside the draw radius.
// Reuse that space for a second tree per thinned cell in the middle distance.
export function canopyCells(n, outer) {
  const cells=new Float32Array(n*n*3);
  if (!outer) {
    for(let k=0;k<n*n;k++){cells[k*3]=k%n;cells[k*3+1]=Math.floor(k/n);}
    return cells;
  }
  let at=0;
  for (let layer=0;layer<2;layer++) {
    const radius=layer ? 66 : n/2;
    for(let z=-radius;z<=radius;z++) for(let x=-radius;x<=radius;x++) {
      if (x*x+z*z>radius*radius) continue;
      if (at>=cells.length) throw Error('Distant canopy exceeds its original instance budget');
      cells[at++]=x; cells[at++]=z; cells[at++]=layer;
    }
  }
  return cells.subarray(0,at);
}

// One persistent anchor and a companion, drawn from the same 3x3 group
// as the nine full-density trees. Negative coordinates use floor, not truncation.
export const pickCanopy = /* glsl */`
vec2 canopyCell(vec2 group, float layer) {
  uint seed = th(ivec2(group));
  float pick = mod(float(seed%9u) + 4.*layer,9.);
  return group*3. + vec2(mod(pick,3.),floor(pick/3.));
}`;
