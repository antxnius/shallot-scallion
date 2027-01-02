// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// The light of the picture: a sky with clouds that lights the scene and is mirrored in glass,
// darker corners, and the tones of a photograph. All of it is also in Shallot.

import * as THREE from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";

const SCREEN = /* glsl */ `varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Darkness of corners from the depth picture alone, for two sizes: joints and whole lanes. */
const CORNERS = /* glsl */ `
varying vec2 at; uniform sampler2D depth; uniform mat4 back; uniform vec2 pixel; uniform float focal;
vec3 place(vec2 p) { float d = texture2D(depth, p).r; vec4 q = back * vec4(vec3(p, d) * 2.0 - 1.0, 1.0); return q.xyz / q.w; }
float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float look(vec3 o, vec3 n, float radius, float turn, float jump) {
  float size = radius * focal / max(0.1, -o.z); if (size < 2.0) return 0.0; float near = smoothstep(2.0, 9.0, size); size = min(size, 220.0);
  float sum = 0.0;
  for (int i = 0; i < 6; i++) {
    float a = (float(i) + turn) * 1.0471976; vec2 dir = vec2(cos(a), sin(a)); float top = 0.08;
    for (int k = 0; k < 5; k++) {
      float s = (float(k) + 0.25 + 0.75 * jump) / 5.0; vec2 p = at + dir * pixel * size * s * s;
      if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) break;
      vec3 v = place(p) - o; float l = length(v); float fall = clamp(1.0 - l * l / (radius * radius), 0.0, 1.0);
      top = max(top, dot(v / max(l, 1e-4), n) * fall);
    }
    sum += top - 0.08;
  }
  // Far away it fades out. Cut off at once, it would draw a line across every meadow.
  return near * sum / 6.0;
}
void main() {
  float d = texture2D(depth, at).r; if (d >= 0.99999) { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; }
  vec3 o = place(at); vec3 r = place(at + vec2(pixel.x, 0.0)) - o; vec3 l = o - place(at - vec2(pixel.x, 0.0));
  vec3 u = place(at + vec2(0.0, pixel.y)) - o; vec3 b = o - place(at - vec2(0.0, pixel.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
  float t = noise(gl_FragCoord.xy); float j = noise(gl_FragCoord.yx + 17.3);
  float fine = look(o, n, 0.35, t, j); float wide = look(o, n, 2.6, fract(t + 0.37), fract(j + 0.61));
  float open = clamp(1.0 - 1.15 * fine, 0.0, 1.0) * clamp(1.0 - 1.35 * wide, 0.0, 1.0);
  gl_FragColor = vec4(open, -o.z / 400.0, 0.0, 1.0);
}`;

const SOFTEN = /* glsl */ `
varying vec2 at; uniform sampler2D dark; uniform vec2 step1;
void main() {
  vec2 c = texture2D(dark, at).rg; float sum = c.r; float w = 1.0;
  for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 q = texture2D(dark, at + step1 * float(i)).rg;
    float k = exp(-float(i * i) * 0.12) * exp(-abs(q.g - c.g) / max(0.00002, c.g * 0.012)); sum += q.r * k; w += k; }
  gl_FragColor = vec4(sum / w, c.g, 0.0, 1.0);
}`;

const DEVELOP = /* glsl */ `
varying vec2 at; uniform sampler2D light; uniform sampler2D dark; uniform float exposure; uniform vec2 pixel;
vec3 curve(vec3 x) { // ACES in the form of Stephen Hill
  const mat3 a = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 b = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  x = a * x; x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081); return clamp(b * x, 0.0, 1.0);
}
void main() {
  vec3 c = texture2D(light, at).rgb; float open = texture2D(dark, at).r;
  // Corners keep a little of the colour that is thrown around in them.
  vec3 tint = mix(vec3(1.0), vec3(1.05, 1.0, 0.95), 1.0 - open); c *= mix(vec3(1.0), vec3(open), 0.92) * tint;
  c = curve(c * exposure);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, 0.94);
  vec2 q = at - 0.5; c *= 1.0 - 0.22 * dot(q, q);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  gl_FragColor = vec4(c + grain * 0.008, 1.0);
}`;

/** The colour where land and sky meet: the haze, paler and as bright as the foot of the sky. */
const FOOT = (haze: string): string => `mix( vec3( dot( ${haze}, vec3( 0.3, 0.59, 0.11 ) ) ), ${haze}, 0.6 ) * 2.1`;
// Near by the haze is thin and blue. Towards the horizon it takes on the colour of the sky, or the land would end in a dark line.
THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace("fogColor,", `mix( fogColor, ${FOOT("fogColor")}, smoothstep( 0.35, 0.95, fogFactor ) ),`);

const pass = (fragmentShader: string, uniforms: Record<string, unknown>): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({ vertexShader: SCREEN, fragmentShader, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), depthTest: false, depthWrite: false, toneMapped: false });

export class Picture {
  readonly sky = new Sky();
  /** What is mirrored in glass: the place itself, seen from the middle of it. */
  readonly mirror = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  private readonly renderer: THREE.WebGLRenderer;
  private readonly eye = new THREE.CubeCamera(0.2, 900, this.mirror);
  private readonly full = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private readonly flat = new THREE.Scene();
  private readonly lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly corners = pass(CORNERS, { depth: null, back: new THREE.Matrix4(), pixel: new THREE.Vector2(), focal: 1 });
  private readonly soften = pass(SOFTEN, { dark: null, step1: new THREE.Vector2() });
  private readonly develop = pass(DEVELOP, { light: null, dark: null, exposure: 1, pixel: new THREE.Vector2() });
  private light: THREE.WebGLRenderTarget | null = null;
  private dark: THREE.WebGLRenderTarget[] = [];
  private around: THREE.WebGLRenderTarget | null = null;
  exposure = 1.14;
  triangles = 0;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    this.full.frustumCulled = false;
    this.flat.add(this.full);
    this.sky.scale.setScalar(1200);
    this.sky.renderOrder = -2;
    this.sky.frustumCulled = false;
    // The haze over the ground goes on into the foot of the sky, so that the land does not end in a hard line. It
    // thins out slowly at first: a sharp beginning is a line across the sky, seen from high up.
    const { uniforms, fragmentShader } = this.sky.material;
    Object.assign(uniforms, { foot: { value: new THREE.Color() }, footOn: { value: 1 } });
    this.sky.material.fragmentShader = fragmentShader
      .replace("void main()", "uniform vec3 foot; uniform float footOn;\nvoid main()")
      .replace("gl_FragColor = vec4( texColor, 1.0 );", `texColor = exp( mix( log( max( texColor, 1e-4 ) ), log( ${FOOT("foot")} ), footOn * exp( -pow( max( direction.y, 0.0 ) * 9.0, 2.0 ) ) ) ); gl_FragColor = vec4( texColor, 1.0 );`);
    this.lens.position.z = 0.5;
  }

  /** The sky for this place of the sun, and the light that comes from it. */
  setSky(scene: THREE.Scene, sun: THREE.Vector3, day: boolean): void {
    const u = this.sky.material.uniforms;
    u.sunPosition.value.copy(sun).normalize();
    u.rayleigh.value = day ? 1.35 : 2.4;
    u.mieCoefficient.value = 0.004;
    u.cloudCoverage.value = 0.34;
    u.cloudDensity.value = 0.25;
    u.cloudElevation.value = 0.8;
    u.cloudScale.value = 0.00012;
    u.time.value = 340;
    const maker = new THREE.PMREMGenerator(this.renderer);
    const only = new THREE.Scene();
    const ground = new THREE.Mesh(new THREE.CircleGeometry(600, 32).rotateX(-Math.PI / 2).translate(0, -6, 0), new THREE.MeshBasicMaterial({ color: 0x6b6459 }));
    u.showSunDisc.value = 0;
    u.footOn.value = 0; // the light stays that of the whole sky
    const haze = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 16), new THREE.MeshBasicMaterial({ color: day ? 0xd6d0c4 : 0x6a5a58, side: THREE.BackSide, transparent: true, opacity: 0.74, depthWrite: false }));
    only.add(this.sky, ground, haze);
    this.around?.dispose();
    this.around = maker.fromScene(only, 0, 0.1, 1000);
    u.showSunDisc.value = 1;
    u.footOn.value = 1;
    if (scene.fog) u.foot.value.copy(scene.fog.color);
    maker.dispose();
    scene.add(this.sky);
    scene.environment = this.around.texture;
  }

  /** Take the picture that is mirrored in glass. */
  look(scene: THREE.Scene, from: THREE.Vector3): void {
    this.eye.position.copy(from);
    this.eye.update(this.renderer, scene);
  }

  private size(w: number, h: number): void {
    if (this.light && this.light.width === w && this.light.height === h) return;
    this.light?.dispose();
    for (const d of this.dark) d.dispose();
    this.light = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
    this.light.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.dark = [0, 1].map(() => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }));
  }

  private run(material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void {
    this.full.material = material;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.flat, this.lens);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.size(size.x, size.y);
    const [light, [a, b]] = [this.light!, this.dark];
    const fresh = this.renderer.shadowMap.needsUpdate;
    this.renderer.setRenderTarget(light);
    this.renderer.render(scene, camera);
    this.triangles = this.renderer.info.render.triangles;
    if (fresh) this.renderer.shadowMap.needsUpdate = false;
    const pixel = new THREE.Vector2(1 / size.x, 1 / size.y);
    const c = this.corners.uniforms;
    c.depth.value = light.depthTexture;
    c.back.value.copy(camera.projectionMatrixInverse);
    c.pixel.value.copy(pixel);
    c.focal.value = (size.y / 2) * camera.projectionMatrix.elements[5];
    this.run(this.corners, a);
    for (const [from, to, x, y] of [[a, b, 1, 0], [b, a, 0, 1], [a, b, 2, 0], [b, a, 0, 2]] as const) {
      this.soften.uniforms.dark.value = from.texture;
      this.soften.uniforms.step1.value.set(pixel.x * x, pixel.y * y);
      this.run(this.soften, to);
    }
    Object.assign(this.develop.uniforms.light, { value: light.texture });
    Object.assign(this.develop.uniforms.dark, { value: a.texture });
    this.develop.uniforms.exposure.value = this.exposure;
    this.run(this.develop, null);
  }
}
