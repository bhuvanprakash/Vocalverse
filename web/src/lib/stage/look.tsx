"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import {
  Color, DepthTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, type Object3D, type MeshStandardMaterial, type Texture, PerspectiveCamera, Plane, ShaderChunk, Vector2, Vector3, Vector4, WebGLRenderTarget,
} from "three";
import { filmOf, type Picture } from "@/lib/project/film";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { useShot } from "./curtain";
import { CopyShader } from "three/examples/jsm/shaders/CopyShader.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

// Three works out that a lamp does not reach a point, then still does all its shading there. Most lamps on a set are off or
// far away, so skipping those draws the same picture for much less.
ShaderChunk.lights_fragment_begin = ShaderChunk.lights_fragment_begin.replaceAll("RE_Direct( directLight,", "if ( directLight.visible ) RE_Direct( directLight,");

/* ---------- wet ground ---------- */

/** A mirror image of the scene for each floor height, blurred by how rough the ground is at that spot. */
class Mirror {
  readonly target = new WebGLRenderTarget(512, 512, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
  readonly uniforms = { uRefl: { value: this.target.texture as Texture | null }, uReflM: { value: new Matrix4() }, uWet: { value: 0 } };
  readonly camera = new PerspectiveCamera();
  constructor(readonly height: number) {}
}
const mirrors = new Map<number, Mirror>();
const mirrorAt = (height: number) => {
  let m = mirrors.get(height);
  if (!m) mirrors.set(height, (m = new Mirror(height)));
  return m;
};

/** Makes a standard material reflect the scene at the given floor height. Use as `onBeforeCompile`. */
export function wetGround(height: number) {
  const { uniforms } = mirrorAt(height);
  return (shader: Parameters<MeshStandardMaterial["onBeforeCompile"]>[0]) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform mat4 uReflM; varying vec4 vRefl; varying float vUp;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvRefl = uReflM * modelMatrix * vec4(transformed, 1.0); vUp = normalize(mat3(modelMatrix) * objectNormal).y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D uRefl; uniform float uWet; varying vec4 vRefl; varying float vUp;")
      .replace(
        "#include <opaque_fragment>",
        `if (uWet > 0.0 && vUp > 0.5) {
          vec2 ruv = vRefl.xy / vRefl.w + (normal.xy - normalize(vNormal).xy) * 0.05;
          float lod = sqrt(roughnessFactor) * 6.5;
          vec2 px = exp2(lod) / vec2(textureSize(uRefl, 0)) * 0.6;
          vec3 mirrored = (textureLod(uRefl, ruv + px, lod).rgb + textureLod(uRefl, ruv - px, lod).rgb + textureLod(uRefl, ruv + vec2(px.x, -px.y), lod).rgb + textureLod(uRefl, ruv - vec2(px.x, -px.y), lod).rgb) * 0.25;
          mirrored = min(mirrored, vec3(1.3));
          float grazing = pow(1.0 - saturate(dot(normalize(vNormal), geometryViewDir)), 3.0);
          float gloss = 1.0 - roughnessFactor;
          outgoingLight += mirrored * mix(0.1, 0.95, grazing) * gloss * gloss * uWet;
        }
        #include <opaque_fragment>`
      );
  };
}

const plane = new Plane(), normal = new Vector3(0, 1, 0), eye = new Vector3(), look = new Vector3(), clip = new Vector4(), q = new Vector4();
/** Renders the scene from below the floor; the near plane is tilted onto the floor so nothing under it shows. */
function renderMirror(m: Mirror, gl: import("three").WebGLRenderer, scene: import("three").Scene, cam: PerspectiveCamera) {
  const v = m.camera;
  eye.setFromMatrixPosition(cam.matrixWorld);
  if (eye.y <= m.height) return;
  cam.getWorldDirection(look).add(eye);
  v.position.set(eye.x, 2 * m.height - eye.y, eye.z);
  v.up.set(0, 1, 0).applyQuaternion(cam.quaternion);
  v.up.y *= -1;
  v.lookAt(look.x, 2 * m.height - look.y, look.z);
  v.near = cam.near;
  v.far = cam.far;
  v.updateMatrixWorld();
  v.projectionMatrix.copy(cam.projectionMatrix);
  m.uniforms.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);

  plane.setFromNormalAndCoplanarPoint(normal, look.set(0, m.height, 0)).applyMatrix4(v.matrixWorldInverse);
  clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  const e = v.projectionMatrix.elements;
  q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
  clip.multiplyScalar(2 / clip.dot(q));
  e[2] = clip.x;
  e[6] = clip.y;
  e[10] = clip.z + 1 - 0.003;
  e[14] = clip.w;
  v.projectionMatrixInverse.copy(v.projectionMatrix).invert();

  // The floor itself is in view here and must not read the image being drawn.
  m.uniforms.uRefl.value = null;
  gl.setRenderTarget(m.target);
  gl.clear();
  gl.render(scene, v);
  m.uniforms.uRefl.value = m.target.texture;
  gl.setRenderTarget(null);
}

/* ---------- lens ---------- */

const vertexShader = "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";

/** Depth of field with a real circle of confusion, so the set reads as something small and photographed. */
const LENS = {
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uNear: { value: 0.1 }, uFar: { value: 100 }, uFocus: { value: 12 }, uAperture: { value: 0 }, uSharp: { value: 1.6 }, uAspect: { value: 1 } },
  vertexShader,
  fragmentShader: `
    uniform sampler2D tDiffuse, tDepth; uniform float uNear, uFar, uFocus, uAperture, uAspect, uSharp; varying vec2 vUv;
    float dist(vec2 uv) { float z = texture2D(tDepth, uv).x; return uNear * uFar / (uFar - z * (uFar - uNear)); }
    float blur(float d) { return clamp(abs(d - uFocus) - uSharp, 0.0, 9.0) / d * uAperture; }
    void main() {
      float here = dist(vUv), c = min(blur(here), 0.007);
      vec3 sum = texture2D(tDiffuse, vUv).rgb; float spin = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))) * 6.2832; float total = 1.0;
      for (int i = 1; i < 18; i++) {
        float r = sqrt(float(i) / 18.0) * 0.007, a = float(i) * 2.39996 + spin;
        vec2 uv = vUv + vec2(cos(a), sin(a) * uAspect) * r;
        float d = dist(uv), theirs = min(blur(d), 0.007);
        // Things behind us only spread as far as we are blurred ourselves.
        float reach = d > here + 0.3 ? min(theirs, c) : theirs;
        float w = smoothstep(r * 0.7, r * 1.3 + 0.0002, reach);
        sum += min(texture2D(tDiffuse, uv).rgb, vec3(4.0)) * w; total += w;
      }
      gl_FragColor = vec4(sum / total, 1.0);
    }`,
};

/** How the open project wants to be filmed. The show on the front page has no project, so it keeps the plain picture. */
const PLAIN = { look: "natural", strength: 1, bars: false, cuts: false } as const;
let wanted = { film: filmOf(PLAIN), bars: 0 };
export const setFilm = (p: Picture | null) => { wanted = { film: filmOf(p ?? PLAIN), bars: p?.bars ? 1 : 0 }; };

/** Film: corners fall off, highlights warm, shadows cool, a little grain. */
const FILM = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uTint: { value: new Color(1, 1, 1) }, uSat: { value: 1 }, uCon: { value: 1 }, uFade: { value: 0 }, uGrain: { value: 0.035 }, uEdge: { value: 0.5 }, uGain: { value: new Vector3(1, 1, 1) }, uLift: { value: new Vector3() }, uBars: { value: 0 }, uShape: { value: 1.6 } },
  vertexShader,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uSat, uCon, uFade, uGrain, uEdge, uBars, uShape; uniform vec3 uTint, uGain, uLift; varying vec2 vUv;
    float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime) * 43758.5453); }
    void main() {
      vec2 d = vUv - 0.5; float edge = dot(d, d);
      vec3 c = vec3(texture2D(tDiffuse, vUv + d * edge * 0.006).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - d * edge * 0.006).b);
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(c * vec3(0.95, 0.99, 1.07), c * vec3(1.04, 1.0, 0.95), smoothstep(0.05, 0.6, l));
      c *= uTint * (1.0 - edge * uEdge);
      c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, uSat);
      c = (c - 0.42) * uCon + 0.42;
      c = clamp(c * uGain + uLift * (1.0 - l), 0.0, 1.0) * (1.0 - uFade) + uFade;
      c += (rnd(gl_FragCoord.xy) - 0.5) * uGrain * (1.0 - l * 0.6);
      // Cinema bars, 2.39 to 1. A picture that is already wider, or a tall phone, has no room for them.
      float bar = uShape > 1.2 ? max(0.0, 0.5 - uShape / 2.39 * 0.5) * uBars : 0.0;
      if (vUv.y < bar || vUv.y > 1.0 - bar) c = vec3(0.012, 0.013, 0.025);
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/**
 * The camera crew. Draws reflections, contact shading, focus, glow and film for whatever scene it is placed in.
 * If a device cannot keep up it gives up sharpness first, then focus and contact shading, then reflections, and never asks for them back.
 */
export function Look({ floors = [0], still, grade, aperture = 0.024 }: { floors?: number[]; still: boolean; grade: string; aperture?: number }) {
  const { gl, scene, camera, size, viewport, setDpr } = useThree();
  // Asking for each shader's error log makes the page wait for the graphics driver.
  gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
  const [quality, setQuality] = useState(3), filming = useShot((s) => s.film);
  const dpr = viewport.dpr;
  const frame = useRef(0);
  const born = useRef(0), ready = useRef<boolean | null>(null);

  const rig = useMemo(() => {
    const composer = new EffectComposer(gl, new WebGLRenderTarget(4, 4, { type: HalfFloatType }));
    // Only the scene itself needs smooth edges. Multisampling the effect passes too would cost more than the scene.
    const sharp = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4, depthTexture: new DepthTexture(4, 4) });
    const copy = new ShaderPass(CopyShader), shot = new RenderPass(scene, camera);
    shot.render = (renderer, _write, read) => {
      renderer.setRenderTarget(sharp);
      renderer.clear();
      renderer.render(scene, camera);
      // Contact shading takes the picture from `sharp` itself; without it somebody has to hand it on.
      if (!ao.enabled) copy.render(renderer, read, sharp, 0, false);
    };
    shot.setSize = (w, h) => sharp.setSize(w, h);
    shot.dispose = () => { sharp.dispose(); copy.dispose(); };
    const ao = new GTAOPass(scene, camera, 4, 4);
    ao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.4, thickness: 0.6, scale: 1.25, samples: 8 });
    ao.blendIntensity = 0.95;
    // Reuse the depth of the picture itself. Steam, rain and beams write none, so they stay out of it.
    ao.setGBuffer(sharp.depthTexture!);
    const shade = ao.render.bind(ao);
    ao.render = (renderer, write, _read, dt, mask) => shade(renderer, write, sharp, dt, mask);
    const lens = new ShaderPass(LENS);
    lens.uniforms.tDepth.value = sharp.depthTexture;
    const bloom = new UnrealBloomPass(new Vector2(4, 4), 0.42, 0.75, 1.0);
    const film = new ShaderPass(FILM);
    for (const p of [shot, ao, lens, bloom, new OutputPass(), film]) composer.addPass(p);
    return { composer, sharp, ao, lens, film, bloom };
  }, [gl, scene, camera]);

  useEffect(() => { born.current = performance.now(); }, []);
  useEffect(() => () => {
    for (const p of rig.composer.passes) p.dispose();
    rig.composer.dispose();
    gl.shadowMap.autoUpdate = true;
    scene.matrixWorldAutoUpdate = true;
  }, [rig, gl, scene]);

  useEffect(() => {
    // Dense screens hide jagged edges by themselves.
    rig.sharp.samples = dpr > 1 ? 2 : 4;
    rig.composer.setPixelRatio(dpr);
    rig.composer.setSize(size.width, size.height);
    // Contact shadows and focus are soft anyway, so half size is plenty.
    rig.ao.setSize(Math.round((size.width * dpr) / 2), Math.round((size.height * dpr) / 2));
    const h = Math.min(420, Math.round(size.height / 2));
    for (const f of floors) mirrorAt(f).target.setSize(Math.round((h * size.width) / size.height), h);
  }, [rig, size, dpr, floors]);

  useEffect(() => {
    rig.ao.enabled = rig.lens.enabled = quality > 1;
    if (quality < 3 && !filming) setDpr(1);
  }, [rig, quality, filming, setDpr]);

  /** The mood's own colour, evened out so it shifts hue more than brightness. */
  const tint = useMemo(() => {
    const c = new Color(grade).convertLinearToSRGB();
    const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
    c.multiplyScalar(0.95 / l);
    return new Color(1, 1, 1).lerp(c.setRGB(Math.min(c.r, 1.4), Math.min(c.g, 1.4), Math.min(c.b, 1.4)), 0.32);
  }, [grade]);

  useFrame((state, dt) => {
    const cam = camera as PerspectiveCamera;
    if (!ready.current) {
      if (ready.current === null) {
        // Every shader is built at the same time while the page stays free, instead of one after the other in the first picture.
        ready.current = false;
        const drawn: Object3D[] = [];
        scene.updateMatrixWorld();
        scene.traverseVisible((o) => { if (o.layers.test(cam.layers)) drawn.push(o); });
        gl.setRenderTarget(rig.sharp);
        const go = () => { ready.current = true; born.current = performance.now(); };
        const waiting = [...(gl.compile({ traverse: (f: (o: Object3D) => void) => drawn.forEach(f), traverseVisible: () => {} } as unknown as Object3D, cam, scene) as unknown as Set<object>)];
        // Three's own compileAsync throws when something leaves the stage while it waits. What has left needs no waiting for.
        const look = () => {
          const busy = waiting.some((m) => (gl.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady() === false);
          if (busy && !ready.current) setTimeout(look, 10); else if (!ready.current) go();
        };
        setTimeout(look, 10);
        gl.setRenderTarget(null);
        setTimeout(() => { if (!ready.current) go(); }, 4000);
      }
      return;
    }
    gl.domElement.dataset.quality ??= String(quality);
    // Everything has moved by now, so the passes below need not walk the scene again.
    scene.matrixWorldAutoUpdate = true;
    scene.updateMatrixWorld();
    scene.matrixWorldAutoUpdate = false;
    cam.updateMatrixWorld();
    // Shadows and reflections take turns; neither needs to be fresher than every other frame.
    const n = frame.current++;
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = n % 2 === 0;
    if (quality > 0 && n % 2 === 1 && floors.length) {
      for (const f of floors) mirrorAt(f).uniforms.uWet.value = 0;
      renderMirror(mirrorAt(floors[((n - 1) / 2) % floors.length]), gl, scene, cam);
    }
    for (const f of floors) mirrorAt(f).uniforms.uWet.value = quality > 0 ? 1 : 0;
    const target = (state.controls as unknown as { target?: Vector3 } | null)?.target;
    const u = rig.lens.uniforms;
    u.uNear.value = cam.near;
    u.uFar.value = cam.far;
    u.uFocus.value = eye.setFromMatrixPosition(cam.matrixWorld).distanceTo(target ?? look.set(0, 1, 0));
    // Focus a little in front of the middle of the set, but right on the thing in a close shot.
    u.uFocus.value -= Math.min(1, u.uFocus.value * 0.105);
    // Tight focus on the closed set; from further back the whole cast must stay sharp.
    u.uSharp.value = 2 + Math.max(0, u.uFocus.value - 8.8) * 0.75;
    u.uAperture.value = aperture;
    u.uAspect.value = size.width / size.height;
    (rig.film.uniforms.uTint.value as Color).lerp(tint, still ? 1 : 1 - Math.exp(-dt * 4));
    const f = rig.film.uniforms, go = still ? 1 : 1 - Math.exp(-dt * 6), { film, bars } = wanted;
    for (const [k, v] of [["uSat", film.sat], ["uCon", film.con], ["uFade", film.fade], ["uGrain", film.grain], ["uEdge", film.edge], ["uBars", bars]] as const) f[k].value += (v - f[k].value) * go;
    (f.uGain.value as Vector3).lerp(look.set(...film.gain), go);
    (f.uLift.value as Vector3).lerp(look.set(...film.lift), go);
    f.uShape.value = size.width / size.height;
    if (!still) rig.film.uniforms.uTime.value = state.clock.elapsedTime % 10;
    rig.composer.render(dt);
  }, 1);

  useEffect(() => { if (ready.current) gl.domElement.dataset.quality = String(quality); }, [gl, quality]);

  return <PerformanceMonitor bounds={() => [50, 60]} onDecline={() => !filming && performance.now() - born.current > 3000 && setQuality((n) => Math.max(0, n - 1))} />;
}
