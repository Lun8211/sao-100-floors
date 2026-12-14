/**
 * SAO 100 Floors — Floor 001 Aincrad Cinema Lighting & Depth-Aware Contact AO Pipeline
 *
 * Inspired by Floor 041's lightweight single-pass depth-aware architecture (credit: @michaelthwan),
 * tailored specifically for Town of Beginnings' four canon moods (Afternoon, Dawn, Dusk, Warning):
 *  - 1x WebGL2 4x MSAA RenderTarget + DepthTexture (rock-solid, zero HalfFloat MRT white-screen traps)
 *  - 1x Quarter-res linear bright-pass Bloom buffer (10-tap golden-spiral soft glow)
 *  - 14-tap golden-angle Screen-Space Contact AO with sky-cool crevice tint & 110m sky/horizon cutoff
 *  - Smooth Filmic highlight roll-off + SAO A-1 Pictures anime cinema color grade + mood-reactive vignette
 */

import * as THREE from 'three';

export function createAincradCinemaPipeline(renderer, camera) {
  if (!renderer.capabilities.isWebGL2) return null;

  const samples = Math.min(renderer.capabilities.maxSamples || 0, 4);
  const surface = new THREE.WebGLRenderTarget(2, 2, {
    samples,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter
  });
  surface.depthTexture = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType);

  const bloomTarget = new THREE.WebGLRenderTarget(2, 2, {
    depthBuffer: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter
  });

  const texel = { value: new THREE.Vector2(1 / 1280, 1 / 720) };
  const stretch = { value: new THREE.Vector2(1, 1) };
  const frustum = { value: new THREE.Vector2(camera.near, camera.far) };
  const uDusk = { value: 0.0 };
  const uDawn = { value: 0.0 };
  const uWarning = { value: 0.0 };

  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const quadVS = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `;

  function makePass(fragmentShader, uniforms) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: quadVS,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(quadGeo, mat);
    mesh.frustumCulled = false;
    const sc = new THREE.Scene();
    sc.add(mesh);
    return { scene: sc, material: mat };
  }

  // Pass 1: Quarter-resolution linear luminance threshold bloom extract
  const bloomPass = makePass(
    /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D uPicture;
    uniform vec2 uTexel;
    uniform float uDusk;
    uniform float uWarning;

    void main() {
      vec3 acc = vec3(0.0);
      float low = mix(0.62, 0.44, max(uDusk, uWarning));
      float high = mix(1.08, 0.86, max(uDusk, uWarning));
      for (int i = 0; i < 4; i++) {
        vec2 off = vec2(float(i % 2), float(i / 2)) * 2.0 - 1.0;
        vec3 c = texture2D(uPicture, vUv + uTexel * off * 1.4).rgb;
        float lum = dot(c, vec3(0.299, 0.587, 0.114));
        acc += c * smoothstep(low, high, lum);
      }
      gl_FragColor = vec4(acc * 0.25, 1.0);
    }
    `,
    { uPicture: { value: surface.texture }, uTexel: texel, uDusk, uWarning }
  );

  // Pass 2: 14-tap Screen-Space Contact AO + 10-tap Golden-Spiral Soft Bloom + SAO Anime Cinema Grade
  const compositePass = makePass(
    /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D uPicture;
    uniform sampler2D uDepth;
    uniform sampler2D uBloom;
    uniform vec2 uTexel;
    uniform vec2 uStretch;
    uniform vec2 uFrustum;
    uniform float uDusk;
    uniform float uDawn;
    uniform float uWarning;

    float linearZ(vec2 uv) {
      float d = texture2D(uDepth, uv).r;
      return (uFrustum.x * uFrustum.y) / (uFrustum.y + d * (uFrustum.x - uFrustum.y));
    }

    vec3 eyePos(vec2 uv) {
      return vec3((uv - 0.5) * uStretch, -1.0) * linearZ(uv);
    }

    vec3 bestSlope(vec3 p, vec2 delta) {
      vec3 a = eyePos(vUv + delta) - p;
      vec3 b = p - eyePos(vUv - delta);
      return abs(a.z) < abs(b.z) ? a : b;
    }

    float computeContactAO() {
      vec3 p = eyePos(vUv);
      float distZ = -p.z;
      // Preserve pristine sky dome, clouds & overhead Floor 002 steel disk!
      if (distZ > 112.0 || distZ < 0.25) return 1.0;

      vec3 dx = bestSlope(p, vec2(uTexel.x, 0.0));
      vec3 dy = bestSlope(p, vec2(0.0, uTexel.y));
      vec3 n = normalize(cross(dx, dy));

      float radius = clamp(distZ * 0.072, 0.20, 1.85);
      float occ = 0.0;
      float seed = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.28318;
      vec2 dir = vec2(cos(seed), sin(seed));
      // Golden-angle rotation matrix (~2.39996 rad) for noise-free circular sampling
      const mat2 rot = mat2(-0.73739, 0.67549, -0.67549, -0.73739);

      for (int i = 0; i < 14; i++) {
        float s = (float(i) + 1.0) / 14.0;
        vec2 sampleUv = vUv + dir * (0.06 + s * s * 0.94) * radius / (distZ * uStretch);
        vec3 delta = eyePos(sampleUv) - p;
        float len = max(0.0001, length(delta));
        occ += max(0.0, dot(n, delta) / len - 0.11) * (1.0 - smoothstep(0.0, radius, len));
        dir = rot * dir;
      }

      float fade = 1.0 - smoothstep(54.0, 112.0, distZ);
      return 1.0 - min(0.58, occ * 0.145) * fade;
    }

    vec3 filmicToneMap(vec3 x) {
      // Smooth AgX/ACES-inspired cinema highlight rolloff (preserves ivory plaster & sky pastel clarity)
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    void main() {
      vec3 col = texture2D(uPicture, vUv).rgb;

      // 10-tap golden-spiral soft bloom gather
      vec3 glow = texture2D(uBloom, vUv).rgb * 2.0;
      for (int j = 0; j < 10; j++) {
        float ang = float(j) * 2.39996;
        vec2 off = vec2(cos(ang), sin(ang)) * uTexel * (4.0 + float(j) * 1.65);
        glow += texture2D(uBloom, vUv + off).rgb;
      }
      glow /= 12.0;

      // Sky-tinted Architectural Contact AO (grounds cobblestones, beams, arches, pillars & character boots!)
      float ao = computeContactAO();
      vec3 aoShadowTint = mix(vec3(0.89, 0.93, 1.0), vec3(0.95, 0.86, 0.92), uDusk);
      aoShadowTint = mix(aoShadowTint, vec3(1.0, 0.82, 0.84), uWarning);
      col *= mix(aoShadowTint, vec3(1.0), ao) * mix(1.0, ao, 0.92);

      // Soft energy-conserving linear bloom (warm lanterns/braziers/rose-window glow)
      float bloomStrength = 0.16 + uDusk * 0.24 + uDawn * 0.10 + uWarning * 0.22;
      col += glow * bloomStrength * (1.0 - clamp(col * 0.72, 0.0, 0.88));

      // Filmic highlight rolloff + single clean linear->sRGB gamma encode
      col = filmicToneMap(col * 1.08);
      col = pow(max(vec3(0.0), col), vec3(0.454545));

      // Restrained anime-cinema S-curve contrast + atmospheric shadow lift
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.19);
      vec3 shadowLift = mix(vec3(0.016, 0.022, 0.048), vec3(0.028, 0.016, 0.036), uDusk);
      shadowLift = mix(shadowLift, vec3(0.042, 0.010, 0.014), uWarning);
      col += shadowLift * (1.0 - col);

      // Warm sunlit highlight kiss (classic A-1 Pictures Town of Beginnings sunlit ivory/gold palette!)
      vec3 grade = mix(vec3(1.018, 1.002, 0.976), vec3(1.045, 0.985, 0.935), uDusk);
      grade = mix(grade, vec3(1.03, 1.005, 0.99), uDawn);
      grade = mix(grade, vec3(1.06, 0.92, 0.90), uWarning);
      col *= grade;

      // Delicate cinematic vignette
      vec2 centered = vUv - 0.5;
      float vigStrength = mix(0.28, 0.44, uWarning);
      col *= 1.025 - vigStrength * dot(centered, centered);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
    `,
    {
      uPicture: { value: surface.texture },
      uDepth: { value: surface.depthTexture },
      uBloom: { value: bloomTarget.texture },
      uTexel: texel,
      uStretch: stretch,
      uFrustum: frustum,
      uDusk,
      uDawn,
      uWarning
    }
  );

  const drawSize = new THREE.Vector2();

  return {
    setMood(timeKey) {
      uDusk.value = timeKey === 'dusk' ? 1.0 : 0.0;
      uDawn.value = timeKey === 'dawn' ? 1.0 : 0.0;
      uWarning.value = timeKey === 'warning' ? 1.0 : 0.0;
    },
    render(scene) {
      renderer.getDrawingBufferSize(drawSize);
      const w = Math.max(2, Math.floor(drawSize.x));
      const h = Math.max(2, Math.floor(drawSize.y));
      if (surface.width !== w || surface.height !== h) {
        surface.setSize(w, h);
        bloomTarget.setSize(Math.max(2, Math.ceil(w / 4)), Math.max(2, Math.ceil(h / 4)));
        texel.value.set(1 / w, 1 / h);
      }
      frustum.value.set(camera.near, camera.far);
      stretch.value.set(
        2 / (camera.projectionMatrix.elements[0] || 1),
        2 / (camera.projectionMatrix.elements[5] || 1)
      );

      // Render linear scene into MSAA + Depth target
      const prevTone = renderer.toneMapping;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.setRenderTarget(surface);
      renderer.render(scene, camera);

      renderer.setRenderTarget(bloomTarget);
      renderer.render(bloomPass.scene, orthoCam);

      renderer.setRenderTarget(null);
      renderer.render(compositePass.scene, orthoCam);
      renderer.toneMapping = prevTone;
    },
    dispose() {
      surface.dispose();
      bloomTarget.dispose();
      quadGeo.dispose();
      bloomPass.material.dispose();
      compositePass.material.dispose();
    }
  };
}
