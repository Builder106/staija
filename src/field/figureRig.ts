import { gsap } from 'gsap';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  TextureLoader,
  Vector2,
  Vector4,
} from 'three';

// Multi-zone 2D skeletal mesh rig + eyelid blink + ambient idea motes
// for the six illustrated student cutouts. Rendered in an orthographic
// pass inside the shared Three.js renderer on GSAP's single clock.

export interface FigureSpec {
  src: string;
  aspect: number;
  skin: [number, number, number];
  /** Left & right eye UV boxes: [uMin, uMax, vMin, vMax] (bottom-up UV). */
  eyeL: [number, number, number, number];
  eyeR: [number, number, number, number];
  /** Typing / laptop glow anchor UV [u, v], or [0, 0] if none. */
  laptop: [number, number];
}

export const FIGURE_SPECS: Record<string, FigureSpec> = {
  'coat-gele-wave': {
    src: '/people/coat-gele-wave.webp',
    aspect: 200 / 600,
    skin: [0.463, 0.22, 0.176],
    eyeL: [0.445, 0.56, 0.81, 0.846],
    eyeR: [0.64, 0.745, 0.81, 0.85],
    laptop: [0, 0],
  },
  'coat-braids': {
    src: '/people/coat-braids.webp',
    aspect: 215 / 600,
    skin: [0.439, 0.204, 0.161],
    eyeL: [0.332, 0.425, 0.885, 0.912],
    eyeR: [0.463, 0.546, 0.881, 0.907],
    laptop: [0.64, 0.66],
  },
  'coat-hijab-laptop': {
    src: '/people/coat-hijab-laptop.webp',
    aspect: 197 / 600,
    skin: [0.545, 0.267, 0.204],
    eyeL: [0.372, 0.46, 0.908, 0.93],
    eyeR: [0.508, 0.562, 0.906, 0.927],
    laptop: [0.68, 0.68],
  },
  'coat-afro-notebook': {
    src: '/people/coat-afro-notebook.webp',
    aspect: 222 / 600,
    skin: [0.427, 0.184, 0.149],
    eyeL: [0.405, 0.495, 0.812, 0.853],
    eyeR: [0.57, 0.665, 0.814, 0.855],
    laptop: [0.68, 0.62],
  },
  'coat-glasses-sitting': {
    src: '/people/coat-glasses-sitting.webp',
    aspect: 447 / 600,
    skin: [0.416, 0.216, 0.169],
    eyeL: [0.414, 0.476, 0.77, 0.81],
    eyeR: [0.517, 0.579, 0.77, 0.81],
    laptop: [0.5, 0.34],
  },
  'locs-laptop-sitting': {
    src: '/people/locs-laptop-sitting.webp',
    aspect: 352 / 600,
    skin: [0.475, 0.251, 0.208],
    eyeL: [0.418, 0.496, 0.78, 0.817],
    eyeR: [0.543, 0.621, 0.781, 0.817],
    laptop: [0.5, 0.34],
  },
};

const KIND_INDEX: Record<string, number> = {
  'coat-gele-wave': 0,
  'coat-braids': 1,
  'coat-hijab-laptop': 2,
  'coat-afro-notebook': 3,
  'coat-glasses-sitting': 4,
  'locs-laptop-sitting': 5,
};

export interface RiggedInstance {
  mesh: Mesh;
  mat: ShaderMaterial;
  kind: number;
  aspect: number;
  laptop: [number, number];
  /** Current screen placement for motes and cursor attraction. */
  x: number;
  y: number;
  h: number;
  turn: number;
  alpha: number;
}

const VERT = /* glsl */ `
  uniform float uTime;
  uniform float uKind;
  uniform float uPhase;
  uniform float uArrive;
  uniform float uAspect;
  uniform vec2 uLook;
  varying vec2 vUv;

  vec2 rot(vec2 p, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec2(p.x * c - p.y * s, p.x * s + p.y * c);
  }

  void main() {
    vUv = uv;
    vec3 p = position;
    float t = uTime;
    float sitting = step(3.5, uKind);

    // 1. Anchor feet (or cross-legged base) cleanly on the globe surface.
    float pin = sitting > 0.5
      ? smoothstep(0.08, 0.38, uv.y)
      : smoothstep(0.03, 0.24, uv.y);

    // 2. Dual-harmonic breathing: chest expands horizontally and lifts shoulders.
    float breath = sin(t * 1.45 + uPhase) * 0.65 + sin(t * 2.9 + uPhase * 1.3) * 0.35;
    float chestZone = smoothstep(0.36, 0.56, uv.y) * (1.0 - smoothstep(0.68, 0.82, uv.y));
    p.x *= 1.0 + breath * 0.022 * chestZone;
    p.y += breath * 0.008 * smoothstep(0.35, 0.72, uv.y);

    // 3. Organic spine weight-shift + gentle S-curve posture sway.
    float sway = sin(t * 0.82 + uPhase) * 0.65 + sin(t * 1.35 + uPhase * 0.7) * 0.35;
    float swayAmp = sitting > 0.5 ? 0.012 : 0.022;
    p.x += sway * swayAmp * pin * (0.4 + 0.6 * uv.y);
    // Subtle forward/back rock for sitting coders.
    if (sitting > 0.5) {
      p.y += sin(t * 1.15 + uPhase) * 0.009 * pin;
    }

    // 4. Head tilt, thoughtful nod, and subtle cursor-curiosity lean.
    float neckY = sitting > 0.5 ? 0.68 : 0.72;
    float headMask = smoothstep(neckY - 0.04, neckY + 0.07, uv.y);
    float nod = sin(t * 0.72 + uPhase * 1.7) * 0.008 + sin(t * 2.1 + uPhase) * 0.003;
    float headTilt = sin(t * 0.58 + uPhase * 2.1) * 0.055 + uLook.x * 0.045;
    vec2 headPivot = vec2(0.0, neckY);
    vec2 relHead = p.xy - headPivot;
    relHead = rot(relHead, headTilt * headMask);
    relHead.y += (nod + uLook.y * 0.008) * headMask;
    p.xy = mix(p.xy, headPivot + relHead, headMask);

    // 5. Character-specific hero limb & secondary cloth/hair motion.
    if (uKind < 0.5) {
      // coat-gele-wave: smooth wave along raised arm + gele puff sway.
      float armMask = smoothstep(0.35, 0.14, uv.x)
        * smoothstep(0.48, 0.62, uv.y)
        * (1.0 - smoothstep(0.81, 0.87, uv.y));
      float cycle = fract(t * 0.22 + uPhase * 0.15);
      float burst = smoothstep(0.0, 0.12, cycle) * (1.0 - smoothstep(0.58, 0.75, cycle));
      float waveAngle = sin(t * 6.2 + uPhase) * (0.085 * burst + 0.025);
      vec2 shoulder = vec2((0.33 - 0.5) * uAspect, 0.58);
      vec2 armRel = rot(p.xy - shoulder, waveAngle * armMask);
      p.xy = mix(p.xy, shoulder + armRel, armMask);
      // Gele top puff flutter.
      float geleMask = smoothstep(0.88, 0.96, uv.y);
      p.x += sin(t * 1.6 + uPhase + uv.y * 4.0) * 0.008 * geleMask;
    } else if (uKind < 1.5) {
      // coat-braids: flowing braids trail + typing hands + coat hem flutter.
      float braids = (1.0 - smoothstep(0.28, 0.42, uv.x)) * smoothstep(0.70, 0.86, uv.y);
      p.x += sin(t * 1.85 - uv.y * 8.0 + uPhase) * 0.013 * braids;
      float typing = smoothstep(0.32, 0.44, uv.x) * (1.0 - smoothstep(0.62, 0.72, uv.x))
        * smoothstep(0.56, 0.62, uv.y) * (1.0 - smoothstep(0.66, 0.72, uv.y));
      p.y += sin(t * 9.5 + uv.x * 18.0) * 0.005 * typing;
      float hem = smoothstep(0.28, 0.36, uv.y) * (1.0 - smoothstep(0.46, 0.54, uv.y))
        * smoothstep(0.16, 0.30, abs(uv.x - 0.5));
      p.x += sin(t * 1.7 + uv.y * 6.0 + uPhase) * 0.011 * hem;
    } else if (uKind < 2.5) {
      // coat-hijab-laptop: hijab drape ripple + typing fingers + coat/skirt breeze.
      float drape = smoothstep(0.74, 0.88, uv.y) * smoothstep(0.14, 0.34, abs(uv.x - 0.5));
      p.x += sin(t * 1.5 - uv.y * 7.0 + uPhase) * 0.009 * drape;
      float typing = smoothstep(0.35, 0.48, uv.x) * (1.0 - smoothstep(0.65, 0.75, uv.x))
        * smoothstep(0.58, 0.64, uv.y) * (1.0 - smoothstep(0.68, 0.74, uv.y));
      p.y += sin(t * 8.8 + uv.x * 20.0) * 0.005 * typing;
      float skirt = smoothstep(0.14, 0.28, uv.y) * (1.0 - smoothstep(0.46, 0.56, uv.y))
        * smoothstep(0.15, 0.32, abs(uv.x - 0.5));
      p.x += sin(t * 1.45 + uv.y * 5.0 + uPhase) * 0.01 * skirt;
    } else if (uKind < 3.5) {
      // coat-afro-notebook: animated pointing hand + bouncy afro crown.
      float pointArm = smoothstep(0.34, 0.12, uv.x)
        * smoothstep(0.50, 0.64, uv.y)
        * (1.0 - smoothstep(0.78, 0.85, uv.y));
      float gesture = sin(t * 3.1 + uPhase) * 0.07 + sin(t * 6.2 + uPhase) * 0.02;
      vec2 shoulder = vec2((0.32 - 0.5) * uAspect, 0.58);
      p.xy = mix(p.xy, shoulder + rot(p.xy - shoulder, gesture * pointArm), pointArm);
      float afro = smoothstep(0.84, 0.96, uv.y);
      p.xy += vec2(sin(t * 2.1 + uPhase) * 0.007, cos(t * 2.6 + uPhase) * 0.009) * afro;
    } else if (uKind < 4.5) {
      // coat-glasses-sitting: alternating left/right shoulder/arm typing rhythm.
      float arms = smoothstep(0.26, 0.38, uv.y) * (1.0 - smoothstep(0.58, 0.68, uv.y))
        * smoothstep(0.14, 0.28, abs(uv.x - 0.5));
      float sideSign = sign(uv.x - 0.5);
      p.y += sin(t * 8.2 + sideSign * 1.9 + uPhase) * 0.006 * arms;
    } else {
      // locs-laptop-sitting: lively typing shoulders + bouncy hair spikes.
      float arms = smoothstep(0.26, 0.38, uv.y) * (1.0 - smoothstep(0.58, 0.68, uv.y))
        * smoothstep(0.15, 0.28, abs(uv.x - 0.5));
      float sideSign = sign(uv.x - 0.5);
      p.y += sin(t * 9.0 + sideSign * 2.1 + uPhase) * 0.006 * arms;
      float spikes = smoothstep(0.84, 0.95, uv.y);
      p.x += sin(t * 2.4 - uv.y * 9.0 + uPhase) * 0.012 * spikes;
      p.y += cos(t * 2.4 + uPhase) * 0.006 * spikes;
    }

    // 6. Elastic arrival drop-in onto their dot.
    float drop = (1.0 - uArrive) * 0.16;
    p.y += drop;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D uTex;
  uniform float uTime;
  uniform float uKind;
  uniform float uPhase;
  uniform float uAlpha;
  uniform vec3 uSkin;
  uniform vec4 uEyeL;
  uniform vec4 uEyeR;
  uniform vec2 uLaptop;
  varying vec2 vUv;

  float inBox(vec2 uv, vec4 b) {
    return step(b.x, uv.x) * step(uv.x, b.y) * step(b.z, uv.y) * step(uv.y, b.w);
  }

  void main() {
    vec4 tex = texture2D(uTex, vUv);
    if (tex.a < 0.03) discard;

    vec3 col = tex.rgb;
    float t = uTime;

    // 1. Subtle upper-left lilac rim light matching the globe's key light.
    float edgeProbe = texture2D(uTex, vUv + vec2(0.012, -0.006)).a;
    float rim = tex.a * (1.0 - smoothstep(0.1, 0.85, edgeProbe)) * smoothstep(0.2, 0.9, vUv.y);
    col = mix(col, vec3(0.75, 0.65, 1.0), rim * 0.28);

    // 2. Natural human blink cycle (single blinks + occasional double-blink).
    if (t > 0.001) {
      float period = 3.9 + mod(uPhase * 1.37, 1.8);
      float cyc = mod(t + uPhase * 2.1, period);
      // Primary blink near start of period; double-blink on every other cycle.
      float b1 = smoothstep(0.0, 0.075, cyc) * (1.0 - smoothstep(0.09, 0.19, cyc));
      float dblOn = step(0.5, fract((t + uPhase * 2.1) / (period * 2.0)));
      float b2 = dblOn * smoothstep(0.28, 0.35, cyc) * (1.0 - smoothstep(0.36, 0.45, cyc));
      float closeAmt = clamp(b1 + b2, 0.0, 1.0);

      if (closeAmt > 0.01) {
        for (int e = 0; e < 2; e++) {
          vec4 eb = e == 0 ? uEyeL : uEyeR;
          if (inBox(vUv, eb) > 0.5) {
            float lidBottom = mix(eb.w, eb.z - 0.002, closeAmt);
            float covered = smoothstep(lidBottom - 0.003, lidBottom + 0.002, vUv.y);
            // Dark lash crease along the closing lid edge.
            float lash = smoothstep(0.0045, 0.0, abs(vUv.y - lidBottom)) * closeAmt;
            col = mix(col, uSkin, covered * 0.96);
            col = mix(col, vec3(0.11, 0.04, 0.06), lash * 0.75);
          }
        }
      }
    }

    // 3. Soft laptop screen-light flicker & sticker warmth.
    if (uLaptop.y > 0.01 && t > 0.001) {
      float d = distance(vUv, uLaptop);
      float glow = smoothstep(0.24, 0.02, d);
      float flicker = 0.65 + 0.35 * sin(t * 4.7 + uPhase * 3.0) * cos(t * 2.3);
      col += vec3(0.18, 0.15, 0.28) * glow * flicker * 0.14;
    }

    // 4. Glasses golden-frame sheen sweep on coat-glasses-sitting (kind 4).
    if (abs(uKind - 4.0) < 0.5 && t > 0.001) {
      float glassesBand = inBox(vUv, vec4(0.38, 0.61, 0.74, 0.82));
      float sweepPos = fract(t * 0.19 + uPhase) * 2.4 - 0.4;
      float diag = (vUv.x - 0.38) * 1.8 + (vUv.y - 0.74) * 1.4;
      float glint = smoothstep(0.08, 0.0, abs(diag - sweepPos)) * glassesBand;
      col += vec3(1.0, 0.92, 0.7) * glint * 0.45;
    }

    gl_FragColor = vec4(col, tex.a * uAlpha);
  }
`;

export class FigureRig {
  scene = new Scene();
  camera = new OrthographicCamera(0, 1, 1, 0, -50, 50);
  private instances: RiggedInstance[] = [];
  private loader = new TextureLoader();
  private motesGeo = new BufferGeometry();
  private motesMat: ShaderMaterial;
  private moteCount = 0;
  private arriveObj = { v: 0 };
  private awayObj = { v: 0 };
  private pointer = new Vector2(0.5, 0.5);

  constructor(names: string[], initiallyArrived: boolean) {
    this.arriveObj.v = initiallyArrived ? 1 : 0;

    names.forEach((src, i) => {
      const spec = FIGURE_SPECS[src];
      if (!spec) return;
      const geo = new PlaneGeometry(spec.aspect, 1, 28, 56);
      // Shift pivot to exact bottom-center foot point.
      geo.translate(0, 0.5, 0);

      const tex = this.loader.load(spec.src);

      const mat = new ShaderMaterial({
        side: DoubleSide,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        uniforms: {
          uTex: { value: tex },
          uTime: { value: 0 },
          uKind: { value: KIND_INDEX[src] ?? 0 },
          uPhase: { value: i * 1.37 },
          uArrive: { value: this.arriveObj.v },
          uAlpha: { value: 1 },
          uAspect: { value: spec.aspect },
          uLook: { value: new Vector2(0, 0) },
          uSkin: { value: spec.skin },
          uEyeL: { value: new Vector4(...spec.eyeL) },
          uEyeR: { value: new Vector4(...spec.eyeR) },
          uLaptop: { value: new Vector2(...spec.laptop) },
        },
        vertexShader: VERT,
        fragmentShader: FRAG,
      });

      const mesh = new Mesh(geo, mat);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.instances.push({
        mesh,
        mat,
        kind: KIND_INDEX[src] ?? 0,
        aspect: spec.aspect,
        laptop: spec.laptop,
        x: 0,
        y: 0,
        h: 0,
        turn: 0,
        alpha: 0,
      });
    });

    // Ambient idea motes rising softly from active students (3 per figure).
    this.moteCount = this.instances.length * 3;
    this.motesGeo.setAttribute(
      'position',
      new BufferAttribute(new Float32Array(this.moteCount * 3), 3),
    );
    this.motesGeo.setAttribute('aAlpha', new BufferAttribute(new Float32Array(this.moteCount), 1));
    this.motesGeo.setAttribute('aHue', new BufferAttribute(new Float32Array(this.moteCount), 1));
    this.motesMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: AdditiveBlending,
      uniforms: { uPixel: { value: 1 } },
      vertexShader: /* glsl */ `
        uniform float uPixel;
        attribute float aAlpha;
        attribute float aHue;
        varying float vA;
        varying float vHue;
        void main() {
          vA = aAlpha;
          vHue = aHue;
          gl_PointSize = uPixel * 4.5;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        varying float vHue;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float core = smoothstep(0.5, 0.08, d);
          vec3 col = mix(vec3(1.0, 0.83, 0.35), vec3(0.76, 0.62, 1.0), vHue);
          gl_FragColor = vec4(col, core * vA);
        }`,
    });
    const motes = new Points(this.motesGeo, this.motesMat);
    motes.frustumCulled = false;
    this.scene.add(motes);
  }

  resize(w: number, h: number, dpr: number) {
    this.camera.left = 0;
    this.camera.right = w;
    // Screen Y runs downward from top = 0, bottom = h.
    this.camera.top = 0;
    this.camera.bottom = h;
    this.camera.updateProjectionMatrix();
    this.motesMat.uniforms.uPixel.value = dpr;
  }

  setPointer(nx: number, ny: number) {
    this.pointer.set(nx, ny);
  }

  setArrived(on: boolean, instant = false) {
    gsap.to(this.arriveObj, {
      v: on ? 1 : 0,
      duration: instant ? 0 : 0.9,
      ease: 'back.out(1.6)',
      overwrite: true,
    });
  }

  setAway(away: boolean, instant = false) {
    gsap.to(this.awayObj, {
      v: away ? 1 : 0,
      duration: instant ? 0 : 0.5,
      ease: 'power2.out',
      overwrite: true,
    });
  }

  updateInstance(
    index: number,
    x: number,
    y: number,
    heightPx: number,
    turnRad: number,
    fade: number,
  ) {
    const inst = this.instances[index];
    if (!inst || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(heightPx)) return;
    inst.x = x;
    inst.y = y;
    inst.h = heightPx;
    inst.turn = turnRad;
    inst.alpha = fade;

    inst.mesh.position.set(x, y, 0);
    // Because ortho camera top=0, bottom=h flips Y, positive scale.y points upward
    // when multiplied by -heightPx!
    inst.mesh.scale.set(heightPx, -heightPx, 1);
    inst.mesh.rotation.z = turnRad;
  }

  step(timeSec: number, w: number, h: number, reduced: boolean) {
    const t = reduced ? 0 : timeSec;
    const visGlobal = this.arriveObj.v * (1 - this.awayObj.v);
    const px = this.pointer.x * w;
    const py = this.pointer.y * h;

    const mPos = this.motesGeo.attributes.position as BufferAttribute;
    const mA = this.motesGeo.attributes.aAlpha as BufferAttribute;
    const mHue = this.motesGeo.attributes.aHue as BufferAttribute;
    let mi = 0;

    for (let i = 0; i < this.instances.length; i++) {
      const inst = this.instances[i];
      const u = inst.mat.uniforms;
      u.uTime.value = t;
      u.uArrive.value = this.arriveObj.v;
      const alpha = inst.alpha * visGlobal;
      u.uAlpha.value = alpha;
      inst.mesh.visible = alpha > 0.01;

      // Subtle curiosity lean toward cursor when nearby.
      const headX = inst.x;
      const headY = inst.y - inst.h * 0.8;
      const dx = Math.max(-1, Math.min(1, (px - headX) / Math.max(120, w * 0.3)));
      const dy = Math.max(-1, Math.min(1, (py - headY) / Math.max(120, h * 0.3)));
      const look = u.uLook.value as Vector2;
      if (reduced || !Number.isFinite(dx) || !Number.isFinite(dy)) {
        look.set(0, 0);
      } else {
        if (!Number.isFinite(look.x) || !Number.isFinite(look.y)) look.set(0, 0);
        look.x += (dx - look.x) * 0.08;
        look.y += (-dy - look.y) * 0.08;
      }

      // 3 ambient rising motes per student.
      for (let m = 0; m < 3; m++) {
        if (reduced || alpha < 0.05) {
          mA.setX(mi, 0);
          mi++;
          continue;
        }
        const life = (t * 0.28 + i * 0.37 + m * 0.333) % 1;
        const originY = inst.laptop[1] > 0.01 ? inst.laptop[1] : 0.72;
        const ox = ((inst.laptop[0] || 0.32) - 0.5) * inst.aspect * inst.h;
        const oy = -originY * inst.h;
        const driftX = Math.sin(life * Math.PI * 2 + m * 2.1 + i) * inst.h * 0.07;
        const riseY = -life * inst.h * 0.24;
        const c = Math.cos(inst.turn);
        const s = Math.sin(inst.turn);
        const rx = ox + driftX;
        const ry = oy + riseY;
        mPos.setXYZ(mi, inst.x + rx * c - ry * s, inst.y + rx * s + ry * c, 1);
        mA.setX(mi, Math.sin(life * Math.PI) * 0.55 * alpha);
        mHue.setX(mi, (i + m) % 2);
        mi++;
      }
    }

    mPos.needsUpdate = true;
    mA.needsUpdate = true;
    mHue.needsUpdate = true;
  }

  destroy() {
    for (const inst of this.instances) {
      inst.mesh.geometry.dispose();
      inst.mat.dispose();
    }
    this.motesGeo.dispose();
    this.motesMat.dispose();
  }
}
