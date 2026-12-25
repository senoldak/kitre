import * as THREE from 'three';
import { createWalnutTextures, disposeObject3DResources } from './studioTextures';

const WINDOW_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WINDOW_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uCandle;
  uniform float uLightning;
  uniform float uBoltSeed;
  uniform float uWind;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  // Animated rain streak rivulets sliding diagonally with the wind
  float rainLayer(vec2 uv, float scale, float speed, float seed) {
    vec2 slanted = vec2(uv.x + uv.y * uWind * 0.14, uv.y);
    vec2 st = vec2(slanted.x * scale, slanted.y * scale * 0.45);
    vec2 id = floor(st);
    float n = hash21(id + seed);
    float colTime = uTime * speed * (0.65 + n * 0.7) + n * 24.0;
    float yShift = fract(colTime);

    vec2 f = fract(st);
    float xPos = 0.18 + 0.64 * hash21(id + seed + 17.3);
    float yHead = 1.0 - yShift;

    vec2 dDrop = vec2((f.x - xPos) * 2.1, (f.y - yHead) * 1.4);
    float drop = smoothstep(0.11, 0.02, length(dDrop));

    float trailMask = smoothstep(yHead, yHead + 0.42, f.y) * (1.0 - smoothstep(0.05, 0.10, abs(f.x - xPos)));
    return drop * 0.9 + trailMask * 0.25 * step(0.42, n);
  }

  // Soft drifting snowflakes outside the winter window
  float snowLayer(vec2 uv, float scale, float speed, float seed) {
    vec2 st = vec2(uv.x * scale + sin(uTime * 0.45 + uv.y * 5.0 + seed) * 0.28 + uTime * uWind * 0.25, uv.y * scale * 0.52 + uTime * speed);
    vec2 id = floor(st);
    vec2 f = fract(st);
    float n = hash21(id + seed);
    if (n < 0.68) return 0.0;
    vec2 p = vec2(0.2 + 0.6 * hash21(id + seed + 3.1), 0.2 + 0.6 * hash21(id + seed + 7.7));
    float d = length(f - p);
    float radius = 0.055 + 0.045 * hash21(id + seed + 11.4);
    return smoothstep(radius, radius * 0.22, d);
  }

  // Jagged branching lightning bolt silhouette in the distant storm sky
  float lightningBolt(vec2 uv, float seed) {
    float xBase = 0.16 + 0.68 * fract(seed * 0.37);
    float jag =
      sin(uv.y * 28.0 + seed * 9.0) * 0.018 +
      sin(uv.y * 64.0 - seed * 17.0) * 0.009 +
      sin(uv.y * 120.0 + seed * 5.0) * 0.004;
    float dMain = abs(uv.x - (xBase + jag + (0.25 - uv.y) * 0.08));
    float mainBolt = exp(-dMain * 185.0);
    // Short side fork near upper glass
    float forkDist = abs(uv.x - (xBase + jag + (uv.y - 0.12) * 0.35));
    float fork = exp(-forkDist * 220.0) * smoothstep(0.08, 0.22, uv.y);
    return clamp(mainBolt + fork * 0.7, 0.0, 1.0);
  }

  void main() {
    // Deep cool rainy midnight sky contrasting against the warm beeswax candle indoors
    vec3 skyBot = vec3(0.09, 0.135, 0.21);
    vec3 skyTop = vec3(0.035, 0.058, 0.105);
    vec3 col = mix(skyBot, skyTop, smoothstep(0.0, 0.6, vUv.y));

    // Distant storm lightning flash + sharp bolt silhouette
    if (uLightning > 0.005) {
      float bolt = lightningBolt(vUv, uBoltSeed);
      col += vec3(0.68, 0.80, 1.0) * (uLightning * 0.78);
      col += vec3(0.95, 0.98, 1.0) * (bolt * uLightning * 2.2);
    }

    // Warm distant courtyard bokeh lanterns blurred through wet glass
    float bokeh1 = exp(-length((vUv - vec2(0.28, 0.16)) * vec2(4.2, 4.0)) * 2.4) * 0.34;
    float bokeh2 = exp(-length((vUv - vec2(0.58, 0.22)) * vec2(4.6, 4.2)) * 2.8) * 0.24;
    float bokeh3 = exp(-length((vUv - vec2(0.42, 0.12)) * vec2(3.8, 3.6)) * 2.6) * 0.18;
    col += vec3(0.95, 0.62, 0.28) * (bokeh1 + bokeh2);
    col += vec3(0.55, 0.74, 0.98) * bokeh3;

    // Two layers of sliding rain streaks & droplets
    float r1 = rainLayer(vUv, 24.0, 0.28, 1.7);
    float r2 = rainLayer(vUv, 42.0, 0.19, 9.3);
    float rain = clamp(r1 + r2 * 0.75, 0.0, 1.0);

    // Two layers of soft winter snowflakes drifting past the glass
    float s1 = snowLayer(vUv, 16.0, 0.14, 3.2);
    float s2 = snowLayer(vUv, 28.0, 0.09, 12.7);
    float snow = clamp(s1 + s2 * 0.7, 0.0, 1.0);

    float rightWarm = smoothstep(0.40, 0.90, vUv.x);
    vec3 dropTint = mix(vec3(0.58, 0.76, 1.0), vec3(1.0, 0.78, 0.42) * (0.65 + 0.35 * uCandle), rightWarm);
    col += (dropTint + vec3(0.5, 0.6, 0.9) * uLightning) * rain * 0.85;
    col += mix(vec3(0.84, 0.90, 0.98), vec3(1.0, 0.90, 0.74), rightWarm * 0.45 * uCandle) * snow * (0.68 + uLightning * 0.4);

    // Warm candle reflection smeared gently on the lower-right glass pane
    float glassRefl = exp(-length((vUv - vec2(0.75, 0.12)) * vec2(2.8, 3.2)) * 1.9) * (0.48 * uCandle);
    col += vec3(1.0, 0.70, 0.32) * glassRefl;

    // Gentle condensation mist hugging the bottom sill
    float mist = (1.0 - smoothstep(0.0, 0.22, vUv.y)) * 0.16;
    col += vec3(0.36, 0.40, 0.46) * mist;

    gl_FragColor = vec4(col, 1.0);
  }
`;

/**
 * Rainy night atelier window sill & lower glass pane rising along the back edge
 * of the oiled walnut workbench, revealed when tilting the camera into perspective.
 */
export class WindowBackdrop {
  public readonly root = new THREE.Group();
  private readonly glassMat: THREE.ShaderMaterial;
  private readonly texturesToDispose: THREE.Texture[] = [];

  constructor() {
    const walnut = createWalnutTextures(4, 1);
    this.texturesToDispose.push(
      walnut.map,
      walnut.bumpMap,
      ...(walnut.roughnessMap ? [walnut.roughnessMap] : [])
    );

    const sillMat = new THREE.MeshPhysicalMaterial({
      map: walnut.map,
      bumpMap: walnut.bumpMap,
      bumpScale: 0.005,
      roughnessMap: walnut.roughnessMap,
      roughness: 0.55,
      metalness: 0.04,
      clearcoat: 0.22,
      clearcoatRoughness: 0.38,
    });

    // Deep wooden window sill spanning along the rear edge of the workbench
    const sill = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 0.085), sillMat);
    sill.position.set(0.15, 0.74, 0.002);
    sill.receiveShadow = true;
    sill.castShadow = true;
    this.root.add(sill);

    // Lower casement frame lip rising vertically from the sill
    const lowerRail = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.075, 0.075), sillMat);
    lowerRail.position.set(0.15, 0.80, 0.048);
    lowerRail.receiveShadow = true;
    this.root.add(lowerRail);

    // Rainy night glass pane standing upright directly behind the sill
    this.glassMat = new THREE.ShaderMaterial({
      vertexShader: WINDOW_VERTEX,
      fragmentShader: WINDOW_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uCandle: { value: 1.0 },
        uLightning: { value: 0.0 },
        uBoltSeed: { value: 1.0 },
        uWind: { value: 0.15 },
      },
    });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.35), this.glassMat);
    glass.rotation.x = Math.PI / 2;
    glass.position.set(0.15, 0.83, 0.72);
    this.root.add(glass);

    // Vertical wooden window mullions for unmistakable architectural frame depth
    const mullionGeom = new THREE.BoxGeometry(0.06, 0.065, 1.38);
    for (const mx of [-1.25, 0.2, 1.65]) {
      const mullion = new THREE.Mesh(mullionGeom, sillMat);
      mullion.position.set(mx, 0.80, 0.72);
      this.root.add(mullion);
    }

    // Horizontal lower muntin bar visible near the bottom of the window
    const muntin = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.05, 0.04), sillMat);
    muntin.position.set(0.15, 0.80, 0.28);
    this.root.add(muntin);
  }

  public update(
    time: number,
    candleIntensity: number,
    lightning = 0,
    boltSeed = 1,
    wind = 0.15
  ): void {
    this.glassMat.uniforms.uTime.value = time;
    this.glassMat.uniforms.uCandle.value = candleIntensity;
    this.glassMat.uniforms.uLightning.value = lightning;
    this.glassMat.uniforms.uBoltSeed.value = boltSeed;
    this.glassMat.uniforms.uWind.value = wind;

    // Subtle wooden casement rattle during strong wind gusts
    if (wind > 0.45) {
      const rattle = (wind - 0.45) * 0.0045;
      this.root.position.x = Math.sin(time * 52.0) * rattle;
      this.root.position.y = Math.cos(time * 43.0) * rattle * 0.6;
    } else {
      this.root.position.x = 0;
      this.root.position.y = 0;
    }
  }

  public dispose(): void {
    for (const t of this.texturesToDispose) {
      t.dispose();
    }
    disposeObject3DResources(this.root);
  }
}
