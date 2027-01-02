// For MeshStandardMaterial; no three.js import. Each frame call setPeopleLight(0 by day .. 1 after dark).
// Keeps people readable in the evening. After dark a face turned away from the lamps gets only the faint sky light, and a
// face turned to them takes on their amber. The scene lights stay as they are: people alone get a low cool fill from the
// side of the viewer and less of the lamp colour. By day the shader skips all of it.
const evening = {value:0}, lead = {value:0}, none = {value:0}, less = {value:1}, far = {value:0};
let shown = 0, place = 0;

export const setPeopleLight = amount => { evening.value = amount; };
// The hero the player steers, for lightPeople(root,true) or lightLead(root). Both numbers are 0 until a floor sets them, and then the shader skips all of it.
// 0..1: he alone stands out against a dark room, while the win is shown.
export const setHeroLight = amount => { shown = amount; lead.value = Math.max(shown,place); };
// 0..1: the same light for as long as he is in a dark place. The stronger of the two holds. Call it each frame.
// The second number, 0..1, is for a fight seen from far back, where he is only a few pixels tall: a wide pale outline and lighter cloth. Left out, it is 0.
export const setLeadLight = (amount,outline = 0) => { place = amount; far.value = outline; lead.value = Math.max(shown,place); };

const fill = `
  if (peopleEvening > 0.) {
    vec3 own = max(diffuseColor.rgb,vec3(.04)), got = outgoingLight/own;
    float power = dot(got,vec3(.3,.55,.15)), least = .23*(.55+.45*max(0.,normal.z));
    got = mix(got,power*vec3(1.03,1.,.95),.45);
    got += vec3(.9,.97,1.12)*(sqrt(power*power+least*least)-power);
    outgoingLight = mix(outgoingLight,got*own,min(1.,peopleEvening));
  }
  if (heroLead > 0.) {
    // Light from the viewer's side for skin, trim and bright cloth, up to a level and no further. Black cloth and hair stay black and get a
    // fraction of it, by which their folds still show; they stand out by the edge alone, in the colours of the fireworks: jade to the left,
    // gold to the right. After dark the lamps do most of it already.
    vec3 own = max(diffuseColor.rgb,vec3(.004));
    float paint = dot(own,vec3(.3,.55,.15)), power = dot(outgoingLight,vec3(.3,.55,.15))/paint, bright = smoothstep(.035,.16,max(own.r,max(own.g,own.b)));
    float night = heroLess*min(1.,peopleEvening), want = mix(.36,.72*(1.-.45*smoothstep(.15,.6,paint)),bright)*(.6+.4*max(0.,normal.z))*(1.-.45*night);
    float edge = smoothstep(.45,.9,1.-max(dot(normal,normalize(vViewPosition)),0.));
    vec3 lit = outgoingLight+own*vec3(1.,.98,.95)*max(0.,want-power);
    lit += edge*(1.-.7*bright)*mix(vec3(.05,.2,.18),vec3(.3,.19,.07),smoothstep(-.5,.5,normal.x));
    if (heroFar > 0.) {
      float wide = smoothstep(.30,.78,1.-max(dot(normal,normalize(vViewPosition)),0.));
      lit += heroFar*((own*.7+vec3(.022,.031,.042))*(1.-.75*bright)+wide*(1.-.45*bright)*vec3(.42,.68,.82));
    }
    outgoingLight = mix(outgoingLight,lit,heroLead);
  }
  #include <opaque_fragment>`;

export function compile(shader) {
  shader.uniforms.peopleEvening = evening;
  shader.uniforms.heroLead = none;
  shader.uniforms.heroLess = less;
  shader.uniforms.heroFar = far;
  shader.fragmentShader = 'uniform float peopleEvening,heroLead,heroLess,heroFar;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',fill);
}
const compileHero = shader => { compile(shader); shader.uniforms.heroLead = lead; };
const compileLead = shader => { compileHero(shader); shader.uniforms.heroLess = none; };

// Monsters have dark coats and no face to light. They get a cool line along their outline, a little of their own colour and
// more of it where it is as bright and warm as their eyes.
const outline = `
  if (peopleEvening > 0.) {
    vec3 own = diffuseColor.rgb;
    float edge = pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.)*(.45+.55*smoothstep(-.4,.6,normal.y));
    float ember = smoothstep(.18,.5,own.r-own.b)*smoothstep(.3,.6,own.r);
    outgoingLight += min(1.,peopleEvening)*(own*(vec3(.09,.11,.15)+1.1*ember)+vec3(.05,.075,.115)*edge);
  }
  #include <opaque_fragment>`;

function compileBeast(shader) {
  shader.uniforms.peopleEvening = evening;
  shader.fragmentShader = 'uniform float peopleEvening;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',outline);
}

export const lightBeast = material => { if (material.isMeshStandardMaterial) material.onBeforeCompile = compileBeast; };

export function lightPeople(root, hero = false) {
  root.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) o.material.onBeforeCompile = hero ? compileHero : compile; });
}

// The heroes of a floor that lights them with setLeadLight alone, also at night: the same light, and after dark as strong as by day.
export function lightLead(root) {
  root.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) o.material.onBeforeCompile = compileLead; });
}
