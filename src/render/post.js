import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uVignette: { value: 0.62 }, uChroma: { value: 0.0006 },
    uHit: { value: 0 }, uFlash: { value: 0 }, uFlashColor: { value: new THREE.Color(1, 1, 1) }, uDomain: { value: 0 },
    uInk: { value: 0 }, uGrain: { value: 0.03 }, uRes: { value: new THREE.Vector2(1, 1) }, uDim: { value: 0 },
    uSpeed: { value: 0 }, uInvert: { value: 0 }, uSat: { value: 0.94 },
    uSun: { value: new THREE.Vector2(0.5, 0.8) }, uRays: { value: 0 }, uRayCol: { value: new THREE.Color(1, 0.7, 0.5) },
    uTint: { value: new THREE.Color(1, 1, 1) }, uShade: { value: new THREE.Color(0.86, 0.97, 1.14) }, uHiTint: { value: new THREE.Color(1.06, 0.97, 0.93) },
    uLift: { value: 0 }, uContrast: { value: 1 }, uDomTint: { value: new THREE.Color(0.78, 0.55, 1.3) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: /* glsl */ `
    varying vec2 vUv; uniform sampler2D tDiffuse;
    uniform float uTime,uVignette,uChroma,uHit,uFlash,uDomain,uInk,uGrain,uDim,uSpeed,uInvert,uSat,uRays,uLift,uContrast; uniform vec2 uRes,uSun; uniform vec3 uFlashColor,uRayCol,uTint,uShade,uHiTint,uDomTint;
    float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 c = vUv - .5; float r = length(c);
      vec2 uv = vUv + c * sin(r*34. - uTime*7.) * .006 * uInk;
      float ca = uChroma * (r*r*3. + .2) + uHit*.0015;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + c*ca).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - c*ca).b;
      float v = 1. - smoothstep(.2, .98, r*1.28);
      col *= mix(vec3(1.), vec3(v), uVignette) * mix(vec3(1.), vec3(.93,.92,1.1), (1. - v) * uVignette); // the dark corners lean indigo, not dead grey
      col = mix(col, vec3(.9,.02,.04)*.8, uHit * smoothstep(.45,1.05,r*1.4) * .7); // damage reads at the screen edges only; the target stays clear
      col *= 1. - uDim*.65;
      // volumetric light: screen-space god rays marched toward the eclipse. Only what is genuinely bright (sky, lamps, FX) shafts through,
      // so the trees and architecture cut it into beams for free
      if (uRays > 0.001) {
        int rn = uRes.x < 900. ? 7 : 12; /* phones march fewer steps */ vec2 dir = (uSun - vUv) / float(rn); vec2 suv = vUv; vec3 acc = vec3(0.); float wgt = 1.;
        float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + fract(uTime*7.)*.618); // interleaved gradient noise: smooth, not glittery
        suv += dir * jit;
        for (int i = 0; i < 12; i++) {
          if (i >= rn) break; suv += dir; vec3 s = texture2D(tDiffuse, suv).rgb;
          float sl = dot(s, vec3(.299,.587,.114));
          acc += s * smoothstep(.8, 2.1, sl) * smoothstep(.4, .62, suv.y) * wgt; // only the upper frame feeds the shafts: ground lamps and embers no longer smear into glitter trails // high threshold: sky and lamps shaft, tiny ember sprites do not smear into streaks wgt *= .93;
        }
        float fall = smoothstep(1.3, .0, length(vUv - uSun));
        col += (acc / float(rn)) * uRayCol * uRays * (.45 + fall * 1.15);
      }
      col = mix(col, col*uDomTint + vec3(.02,0.,.06), uDomain*.55);
      col += uFlashColor * uFlash;
      // grade: restrained saturation, split-toned (cold teal-blue shadows, dusty rose highlights), gentle S-curve,
      // then a soft lift so blacks never crush to flat nothing
      float lum = dot(col, vec3(.299,.587,.114));
      col = mix(vec3(lum), col, uSat);
      float sh = 1. - smoothstep(.0, .35, lum), hi = smoothstep(.35, 1.4, lum);
      col = mix(col, col * uShade + vec3(.004,.008,.016), sh * .55);
      col = mix(col, col * uHiTint, hi * .4);
      col *= uTint;
      col = max((col - .18) * uContrast + .18, vec3(0.)); // per-chapter contrast around mid grey
      col = max(col, vec3(0.));
      col = col * (1.0 + .06 * (1. - lum)) + vec3(.011,.010,.016) + vec3(uLift) * (1. - lum); // lifted blacks: shadows keep colour and depth instead of crushing
      // soft halation: bright areas bleed a warm tint into their surroundings, like film
      col += vec3(1.,.55,.3) * smoothstep(.9, 2.2, lum) * .035;
      // radial speed lines when an attack is about to land
      float ang = atan(c.y, c.x);
      float sl = step(.9, hash(vec2(floor(ang*40.), floor(uTime*9.))));
      col += vec3(1.,.92,.85) * sl * smoothstep(.3,.7,r) * uSpeed * .28;
      // impact frame: a hard contrast pop. (It used to be a black/white ink inversion, which flipped the enemy into a
      // solid black shape for several frames and read as the enemy vanishing on hit.) Colours and silhouettes stay readable.
      vec3 pop = clamp((col - .5) * 1.45 + .5, 0., 1.6) * 1.08;
      col = mix(col, pop, uInvert * .85);
      float gl = 1. - smoothstep(.0, .8, lum) * .6; // grain lives in the shadows, like film
      vec3 gr = vec3(hash(vUv*uRes + fract(uTime)), hash(vUv*uRes*1.3 + fract(uTime*1.7) + 3.1), hash(vUv*uRes*.9 + fract(uTime*.6) + 7.7)) - .5;
      col += (gr * vec3(.7,.55,1.) + (gr.r) * .5) * uGrain * gl;
      gl_FragColor = vec4(col, 1.);
    }`,
};

export class Post {
  constructor(renderer, scene, camera) {
    this.renderer = renderer; this.camera = camera; this._sun = new THREE.Vector3();
    const size = renderer.getSize(new THREE.Vector2());
    // No MSAA by default: 4x multisampled half-float targets were the biggest GPU cost.
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 0 });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    // Sanitise before bloom: a single NaN / Inf pixel (an over-bright additive stack overflowing the half-float target,
    // or a degenerate shader value) gets smeared by the bloom blur into a hard black disc over the action. Zero it,
    // and clamp extreme HDR so no firefly can blow out the frame.
    this.composer.addPass(new ShaderPass({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); if (!all(lessThan(abs(c), vec4(1.0e30)))) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = clamp(c, 0.0, 48.0); }',
    }));
    this.bloom = new UnrealBloomPass(size.clone().multiplyScalar(0.5), 0.55, 0.5, 1.0) /* higher threshold + tighter radius: bodies stay crisp, only lights and FX glow */;
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
    // cheap edge smoothing now that the heavy multisampling is gone (stops shimmer on thin parts)
    this.fxaa = new ShaderPass(FXAAShader);
    this.composer.addPass(this.fxaa);
    this.u = this.grade.uniforms;
    this.enabled = true;
  }
  setSamples(n) {
    [this.composer.renderTarget1, this.composer.renderTarget2].forEach((t) => { t.samples = n; t.dispose(); });
  }
  setSize(w, h, pr) {
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.u.uRes.value.set(w * pr, h * pr);
    this.fxaa.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr));
    // FXAA softens texture detail; once we render at 1.5x+ density the extra pixels already anti-alias
    this.fxaa.enabled = pr < 1.5;
  }
  render() {
    // the eclipse hangs far up the road (-z): project it so the god rays converge on it, and fade them when it leaves the frame
    const c = this.camera; this._sun.set(c.position.x * 0.02, 120 + c.position.y, c.position.z - 340).project(c);
    this.u.uSun.value.set(this._sun.x * 0.5 + 0.5, this._sun.y * 0.5 + 0.5);
    if (this._sun.z > 1 || this._sun.z < -1) this.u.uRays.value *= 0;
    this.composer.render();
  }
}
