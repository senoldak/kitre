import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { MarblingEngine } from '../sim/MarblingEngine';
import { WaveField } from '../sim/WaveField';
import { PaperType, ToolId, TRAY_ASPECT } from '../types';
import { AtmosphereFX } from './AtmosphereFX';
import { Candle3D } from './Candle3D';
import { DeskSplatter } from './DeskSplatter';
import { PaperLift } from './PaperLift';
import {
  createAtelierDeskTextures,
  createAtelierEnvironment,
  createBrushedBrassTextures,
  createWalnutTextures,
} from './studioTextures';
import { ToolModel } from './ToolModel';
import { WaterBowl3D } from './WaterBowl3D';
import { WindowBackdrop } from './WindowBackdrop';

const WATER_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

/**
 * Wet kitre (tragacanth gum) water surface shader:
 * Combines crisp 2048px marbling FBO with real-time GPU wave normals,
 * studio-window specular sheen, subtle meniscus shadow at tray edges,
 * and delicate paper-like organic surface depth.
 */
const WATER_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D uMarbling;
  uniform sampler2D uWave;
  uniform vec2 uWaveTexel;
  uniform float uTime;
  uniform float uFlicker;
  uniform float uHearth;
  uniform vec2 uHoverUv;
  uniform float uHoverActive;
  uniform float uHoverRadius;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    // Compute wave surface normal via central differences
    float hL = texture2D(uWave, clamp(vUv + vec2(-uWaveTexel.x, 0.0), 0.0, 1.0)).r * 2.0 - 1.0;
    float hR = texture2D(uWave, clamp(vUv + vec2( uWaveTexel.x, 0.0), 0.0, 1.0)).r * 2.0 - 1.0;
    float hD = texture2D(uWave, clamp(vUv + vec2(0.0, -uWaveTexel.y), 0.0, 1.0)).r * 2.0 - 1.0;
    float hU = texture2D(uWave, clamp(vUv + vec2(0.0,  uWaveTexel.y), 0.0, 1.0)).r * 2.0 - 1.0;

    // Virtually zero pattern bounce — thickened kitre is viscous, only subtle surface sheen ripples
    vec2 refrUv = clamp(vUv + vec2(hL - hR, hD - hU) * 0.0005, 0.001, 0.999);
    vec4 pigmentTex = texture2D(uMarbling, refrUv);

    // Subtle micro-relief normal from floating mineral pigment film thickness (alpha channel)
    vec2 pStep = vec2(1.0 / 1024.0, 1.0 / 724.0);
    float aL = texture2D(uMarbling, clamp(refrUv - vec2(pStep.x, 0.0), 0.0, 1.0)).a;
    float aR = texture2D(uMarbling, clamp(refrUv + vec2(pStep.x, 0.0), 0.0, 1.0)).a;
    float aD = texture2D(uMarbling, clamp(refrUv - vec2(0.0, pStep.y), 0.0, 1.0)).a;
    float aU = texture2D(uMarbling, clamp(refrUv + vec2(0.0, pStep.y), 0.0, 1.0)).a;

    // Translucent kitre tray floor shows subtly where pigment film is thin
    float trayDepth = 1.0 - length((vUv - 0.5) * vec2(0.75, 0.65)) * 0.14;
    vec3 kitreFloor = vec3(0.875, 0.858, 0.822) * trayDepth;
    vec3 surfaceSrgb = mix(kitreFloor, pigmentTex.rgb, clamp(pigmentTex.a * 1.15, 0.0, 1.0));
    // Convert sRGB FBO pigment back to linear space so EffectComposer + OutputPass
    // preserve rich, deep mineral earth colors instead of washing them out (fixes double gamma)
    vec3 surfaceColor = pow(clamp(surfaceSrgb, 0.0, 1.0), vec3(2.15));

    vec3 normal = normalize(vec3(
      (hL - hR) * 0.85 + (aL - aR) * 0.28,
      (hD - hU) * 0.85 + (aD - aU) * 0.28,
      1.0
    ));
    vec3 viewDir = normalize(vec3(0.0, -0.48, 0.88));

    // Warm beeswax candle reflection aligned with the 3D candle above the water bowl (top-right)
    vec3 candleDir = normalize(vec3(0.58 + (uFlicker - 1.0) * 0.22, 0.52, 0.70));
    vec3 halfCandle = normalize(candleDir + viewDir);
    float specCandle = pow(max(dot(normal, halfCandle), 0.0), 82.0) * (0.68 * uFlicker);
    float candleSheen = pow(max(dot(normal, halfCandle), 0.0), 10.0) * (0.14 * uFlicker);

    // Shimmering golden candle flame reflection dancing on the wet kitre surface
    vec2 flameCenter = vec2(0.82 + (uFlicker - 1.0) * 0.05, 0.74 - (uFlicker - 1.0) * 0.04);
    vec2 flameUv = vUv + normal.xy * 0.16;
    float flameDist = length((flameUv - flameCenter) * vec2(1.1, 0.85));
    float flameRefl = exp(-flameDist * flameDist * 11.0) * (0.20 * uFlicker);

    vec3 hearthDir = normalize(vec3(-0.66, -0.45 + (uHearth - 1.0) * 0.2, 0.62));
    vec3 halfHearth = normalize(hearthDir + viewDir);
    float specHearth = pow(max(dot(normal, halfHearth), 0.0), 42.0) * (0.28 * uHearth);
    float hearthWash = exp(-length((vUv - vec2(0.14, 0.14)) * vec2(0.95, 1.05)) * 2.0) * (0.15 * uHearth);

    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.0) * (0.095 * uFlicker);

    // Warm candlelight illumination falloff breathing gently across the bath
    float candlePool = exp(-length((vUv - vec2(0.62, 0.56)) * vec2(0.95, 0.9)) * 0.75);
    float lightLevel = mix(0.82, 1.12, clamp(uFlicker * 0.52 + uHearth * 0.48 - 0.45, 0.0, 1.0));
    vec3 warmTint = mix(vec3(0.78, 0.66, 0.54), vec3(1.05, 0.95, 0.82), candlePool) * lightLevel;

    // Deep recessed meniscus inner rim shadow + warm molten-brass meniscus glint
    vec2 edge = min(vUv, 1.0 - vUv);
    float meniscus = smoothstep(0.0, 0.03, min(edge.x, edge.y));
    float meniscusShade = mix(0.64, 1.0, meniscus);
    float rimGlint = (1.0 - smoothstep(0.003, 0.015, min(edge.x, edge.y))) * (0.18 * uFlicker);

    vec3 col = surfaceColor * meniscusShade * warmTint;
    col += vec3(1.0, 0.76, 0.42) * (specCandle + candleSheen + flameRefl + rimGlint);
    col += vec3(1.0, 0.48, 0.18) * (specHearth + hearthWash);
    col += vec3(0.98, 0.82, 0.60) * fresnel;

    // Delicate translucent brass hover ring on the water surface
    if (uHoverActive > 0.5) {
      vec2 hd = (vUv - uHoverUv) * vec2(1.4142, 1.0);
      float dist = length(hd);
      float ring = smoothstep(uHoverRadius + 0.003, uHoverRadius, dist) *
                   smoothstep(uHoverRadius - 0.004, uHoverRadius - 0.001, dist);
      float dotC = 1.0 - smoothstep(0.002, 0.0045, dist);
      col = mix(col, vec3(0.76, 0.64, 0.42), (ring * 0.45 + dotC * 0.35));
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

export interface TrayPointerSample {
  u: number;
  v: number;
  pressure: number;
  velocity: number;
  pointerType: string;
}

export interface StudioSceneCallbacks {
  onStrokeStart: (sample: TrayPointerSample) => void;
  onStrokeMove: (prev: TrayPointerSample, curr: TrayPointerSample) => void;
  onStrokeEnd: () => void;
  onOutsideTap?: (u: number, v: number) => void;
  onWaterBowlClick?: () => void;
  onLightning?: () => void;
  onWindowRattle?: () => void;
}

const FILM_GRAIN_VIGNETTE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0.0 },
    uGrain: { value: 0.016 },
    uVignette: { value: 0.32 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uGrain;
    uniform float uVignette;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;

      // Subtle analog film grain to dissolve digital smoothness
      float n = (hash(vUv * 512.0 + vec2(fract(uTime * 1.7) * 97.0, fract(uTime * 2.3) * 53.0)) - 0.5) * uGrain;
      col += n;

      // Warm cinema vignette drawing focus into the marbling bath & candlelight
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * uVignette * 2.2;
      col *= clamp(vig, 0.55, 1.0);

      gl_FragColor = vec4(col, tex.a);
    }
  `,
};

const TRAY_HEIGHT = 1.0;
const TRAY_WIDTH = TRAY_HEIGHT * TRAY_ASPECT;

export class StudioScene {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly marbling: MarblingEngine;
  public readonly wave: WaveField;
  public readonly paperLift: PaperLift;
  public readonly toolModel: ToolModel;
  public readonly waterBowl: WaterBowl3D;
  public readonly candle: Candle3D;
  public readonly windowBackdrop: WindowBackdrop;

  private readonly host: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly waterMesh: THREE.Mesh;
  private readonly waterMat: THREE.ShaderMaterial;
  private readonly deskPlane: THREE.Mesh;
  private readonly deskSplatter: DeskSplatter;
  private readonly atmosphere: AtmosphereFX;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly candleLight: THREE.PointLight;
  private readonly hearthLight: THREE.PointLight;
  private readonly lightningLight: THREE.DirectionalLight;

  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly filmPass: ShaderPass;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly callbacks: StudioSceneCallbacks;
  private readonly envTexturesToDispose: THREE.Texture[] = [];

  private rafId = 0;
  private lastTime = 0;
  private activePointerId: number | null = null;
  private lastSample: TrayPointerSample | null = null;
  private lastMoveTime = 0;
  private disposed = false;

  constructor(host: HTMLElement, callbacks: StudioSceneCallbacks) {
    this.host = host;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.host.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Sunlit atelier PMREM environment for authentic brass, steel & wet-surface reflections
    const envMap = createAtelierEnvironment(this.renderer);
    this.scene.environment = envMap;
    this.scene.environmentIntensity = 0.85;
    this.envTexturesToDispose.push(envMap);

    // Slight overhead artisan desk perspective (mostly top-down, slight natural tilt)
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
    this.camera.position.set(0, -0.14, 2.15);
    this.camera.lookAt(0, 0, 0);

    // Simulation engines sharing the WebGL2 renderer
    this.marbling = new MarblingEngine(this.renderer);
    this.wave = new WaveField(this.renderer);

    // Candlelit & fireplace hearth atelier lighting with live organic flicker
    const hemi = new THREE.HemisphereLight(0xffd2a0, 0x2a1c14, 0.72);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xffc987, 1.15);
    this.keyLight.position.set(-1.7, 1.85, 2.4);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 8;
    this.keyLight.shadow.camera.left = -2.2;
    this.keyLight.shadow.camera.right = 2.2;
    this.keyLight.shadow.camera.top = 2.2;
    this.keyLight.shadow.camera.bottom = -2.2;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.radius = 5;
    this.scene.add(this.keyLight);

    // Warm beeswax candle light grazing top-left of the tekne & walnut desk
    this.candleLight = new THREE.PointLight(0xffb154, 2.2, 5.2, 1.5);
    this.candleLight.position.set(-1.15, 0.92, 0.78);
    this.scene.add(this.candleLight);

    // Deep breathing fireplace ember glow from the lower-right side
    this.hearthLight = new THREE.PointLight(0xff6b26, 1.75, 5.8, 1.5);
    this.hearthLight.position.set(1.45, -1.05, 0.65);
    this.scene.add(this.hearthLight);

    // Cool moonlight-blue directional flash when distant lightning strikes outside the window
    this.lightningLight = new THREE.DirectionalLight(0xaad0ff, 0);
    this.lightningLight.position.set(0.0, 2.2, 1.4);
    this.scene.add(this.lightningLight);

    // Build sunlit stone/travertine atelier tabletop + walnut & brass marbling tray (Tekne)
    this.deskPlane = this.buildAtelierDesk();
    this.buildTrayFrame();

    // Transparent artisan paint-splatter overlay covering walnut rails, brass corners & desk
    this.deskSplatter = new DeskSplatter(TRAY_WIDTH, TRAY_HEIGHT);
    this.scene.add(this.deskSplatter.mesh);

    // Wet kitre water surface
    this.waterMat = new THREE.ShaderMaterial({
      vertexShader: WATER_VERTEX,
      fragmentShader: WATER_FRAGMENT,
      uniforms: {
        uMarbling: { value: this.marbling.getTexture() },
        uWave: { value: this.wave.getTexture() },
        uWaveTexel: { value: new THREE.Vector2(1 / 256, 1 / 180) },
        uTime: { value: 0 },
        uFlicker: { value: 1.0 },
        uHearth: { value: 1.0 },
        uHoverUv: { value: new THREE.Vector2(0.5, 0.5) },
        uHoverActive: { value: 0 },
        uHoverRadius: { value: 0.032 },
      },
    });
    this.waterMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(TRAY_WIDTH, TRAY_HEIGHT, 1, 1),
      this.waterMat
    );
    this.waterMesh.position.set(0, 0, 0);
    this.scene.add(this.waterMesh);

    // 3D Paper Lift mesh
    this.paperLift = new PaperLift(TRAY_WIDTH, TRAY_HEIGHT, this.marbling.getTexture());
    this.scene.add(this.paperLift.mesh);

    // Crafted 3D active Ebru tool (brush, biz, comb, vortex)
    this.toolModel = new ToolModel();
    this.scene.add(this.toolModel.root);

    // Handcrafted 3D glazed ceramic rinse-water bowl beside the tekne
    this.waterBowl = new WaterBowl3D();
    this.scene.add(this.waterBowl.root);

    // Real 3D beeswax candle in aged-brass saucer positioned above the water bowl
    this.candle = new Candle3D();
    this.scene.add(this.candle.root);

    // Rainy night atelier window sill & lower pane revealed behind the tilted workbench
    this.windowBackdrop = new WindowBackdrop();
    this.scene.add(this.windowBackdrop.root);

    // Stochastic candle/hearth flicker, storm lightning, wind gusts & floating dust motes
    this.atmosphere = new AtmosphereFX({
      onLightning: () => this.callbacks.onLightning?.(),
      onWindowRattle: () => this.callbacks.onWindowRattle?.(),
    });
    this.scene.add(this.atmosphere.dustPoints);

    // Cinematic post-processing: selective HDR bloom for candle flame/brass + subtle film grain & vignette
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, this.host.clientWidth), Math.max(1, this.host.clientHeight)),
      0.24,
      0.48,
      0.88
    );
    this.composer.addPass(this.bloomPass);
    this.filmPass = new ShaderPass(FILM_GRAIN_VIGNETTE_SHADER);
    this.composer.addPass(this.filmPass);
    this.composer.addPass(new OutputPass());

    this.resize();
    this.bindEvents();
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private buildAtelierDesk(): THREE.Mesh {
    const deskTex = createAtelierDeskTextures();
    this.envTexturesToDispose.push(deskTex.map, deskTex.bumpMap);

    const deskMat = new THREE.MeshPhysicalMaterial({
      map: deskTex.map,
      bumpMap: deskTex.bumpMap,
      bumpScale: 0.004,
      roughness: 0.78,
      metalness: 0.02,
      clearcoat: 0.16,
      clearcoatRoughness: 0.45,
    });

    const desk = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 6.2), deskMat);
    desk.position.set(0, 0, -0.042);
    desk.receiveShadow = true;
    this.scene.add(desk);
    return desk;
  }

  private buildTrayFrame(): void {
    const group = new THREE.Group();

    const frameThickness = 0.05;
    const frameDepth = 0.068;
    const brassInset = 0.01;

    const walnutH = createWalnutTextures(3, 1);
    const walnutV = createWalnutTextures(1, 3);
    const brassTex = createBrushedBrassTextures();
    this.envTexturesToDispose.push(
      walnutH.map,
      walnutH.bumpMap,
      ...(walnutH.roughnessMap ? [walnutH.roughnessMap] : []),
      walnutV.map,
      walnutV.bumpMap,
      ...(walnutV.roughnessMap ? [walnutV.roughnessMap] : []),
      brassTex.map,
      brassTex.bumpMap
    );

    const woodMatH = new THREE.MeshPhysicalMaterial({
      map: walnutH.map,
      bumpMap: walnutH.bumpMap,
      bumpScale: 0.0045,
      roughnessMap: walnutH.roughnessMap,
      roughness: 0.52,
      metalness: 0.04,
      clearcoat: 0.28,
      clearcoatRoughness: 0.34,
    });

    const woodMatV = new THREE.MeshPhysicalMaterial({
      map: walnutV.map,
      bumpMap: walnutV.bumpMap,
      bumpScale: 0.0045,
      roughnessMap: walnutV.roughnessMap,
      roughness: 0.52,
      metalness: 0.04,
      clearcoat: 0.28,
      clearcoatRoughness: 0.34,
    });

    const brassMat = new THREE.MeshStandardMaterial({
      map: brassTex.map,
      bumpMap: brassTex.bumpMap,
      bumpScale: 0.0025,
      roughness: 0.28,
      metalness: 0.88,
    });

    // Outer 4 oiled Anatolian walnut rails casting real PCF soft shadows onto the stone desk
    const topBar = new THREE.Mesh(
      new THREE.BoxGeometry(TRAY_WIDTH + frameThickness * 2, frameThickness, frameDepth),
      woodMatH
    );
    topBar.position.set(0, TRAY_HEIGHT / 2 + frameThickness / 2, 0.002);
    topBar.castShadow = true;
    topBar.receiveShadow = true;

    const bottomBar = topBar.clone();
    bottomBar.position.y = -(TRAY_HEIGHT / 2 + frameThickness / 2);

    const leftBar = new THREE.Mesh(
      new THREE.BoxGeometry(frameThickness, TRAY_HEIGHT, frameDepth),
      woodMatV
    );
    leftBar.position.set(-(TRAY_WIDTH / 2 + frameThickness / 2), 0, 0.002);
    leftBar.castShadow = true;
    leftBar.receiveShadow = true;

    const rightBar = leftBar.clone();
    rightBar.position.x = TRAY_WIDTH / 2 + frameThickness / 2;

    group.add(topBar, bottomBar, leftBar, rightBar);

    // Fine brushed brass inner basin liner & raised lip
    const bTop = new THREE.Mesh(
      new THREE.BoxGeometry(TRAY_WIDTH + brassInset * 2, brassInset, 0.022),
      brassMat
    );
    bTop.position.set(0, TRAY_HEIGHT / 2 + brassInset / 2, 0.028);
    bTop.castShadow = true;
    bTop.receiveShadow = true;

    const bBot = bTop.clone();
    bBot.position.y = -(TRAY_HEIGHT / 2 + brassInset / 2);

    const bLeft = new THREE.Mesh(
      new THREE.BoxGeometry(brassInset, TRAY_HEIGHT, 0.022),
      brassMat
    );
    bLeft.position.set(-(TRAY_WIDTH / 2 + brassInset / 2), 0, 0.028);
    bLeft.castShadow = true;
    bLeft.receiveShadow = true;

    const bRight = bLeft.clone();
    bRight.position.x = TRAY_WIDTH / 2 + brassInset / 2;

    group.add(bTop, bBot, bLeft, bRight);

    // 4 Handcrafted aged-brass corner brackets (pirinç köşebentler) with miniature rivets
    const cornerArmLen = 0.095;
    const cornerThick = 0.0045;
    const rivetGeom = new THREE.CylinderGeometry(0.0042, 0.0042, 0.005, 12);
    rivetGeom.rotateX(Math.PI / 2);

    const corners: Array<[number, number]> = [
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, -1],
    ];
    for (const [sx, sy] of corners) {
      const cx = sx * (TRAY_WIDTH / 2 + frameThickness);
      const cy = sy * (TRAY_HEIGHT / 2 + frameThickness);

      const armH = new THREE.Mesh(
        new THREE.BoxGeometry(cornerArmLen, frameThickness + 0.006, cornerThick),
        brassMat
      );
      armH.position.set(cx - sx * (cornerArmLen / 2 - 0.002), cy - sy * (frameThickness / 2), 0.0375);

      const armV = new THREE.Mesh(
        new THREE.BoxGeometry(frameThickness + 0.006, cornerArmLen, cornerThick),
        brassMat
      );
      armV.position.set(cx - sx * (frameThickness / 2), cy - sy * (cornerArmLen / 2 - 0.002), 0.0375);

      const r1 = new THREE.Mesh(rivetGeom, brassMat);
      r1.position.set(cx - sx * 0.072, cy - sy * (frameThickness / 2), 0.041);

      const r2 = new THREE.Mesh(rivetGeom, brassMat);
      r2.position.set(cx - sx * (frameThickness / 2), cy - sy * 0.072, 0.041);

      group.add(armH, armV, r1, r2);
    }

    this.scene.add(group);
  }

  public setHoverRadius(radius: number): void {
    this.waterMat.uniforms.uHoverRadius.value = radius;
  }

  public setActiveTool(tool: ToolId): void {
    this.toolModel.setTool(tool);
  }

  public setPigmentColor(hex: string): void {
    this.toolModel.setPigmentColor(hex);
  }

  public triggerToolFlick(): void {
    this.toolModel.triggerFlick();
  }

  /**
   * Throws organic stray pigment droplets onto the walnut tray rails, brass corner brackets,
   * and surrounding workbench when flicking the horsehair brush near the edges (or directly outside).
   */
  public addDeskSplatter(
    trayU: number,
    trayV: number,
    hex: string,
    oxGall: number,
    forceCount = 0
  ): void {
    this.deskSplatter.addSplatter(trayU, trayV, hex, oxGall, forceCount);
  }

  public setPaperType(paperType: PaperType): void {
    this.paperLift.setPaperType(paperType);
  }

  public triggerPaperLift(callbacks: { onPeelStart?: () => void; onComplete?: () => void }): void {
    if (this.paperLift.isActive) return;
    this.waterMat.uniforms.uHoverActive.value = 0;
    this.toolModel.setVisible(false);
    this.renderer.domElement.style.cursor = 'default';
    this.paperLift.start(this.marbling.getTexture(), callbacks);
  }

  public resize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(width, height, false);
    this.composer?.setSize(width, height);
    this.bloomPass?.resolution.set(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    // Fit the tray + side 3D water bowl & candle with a ~29 deg tilted perspective revealing the rainy window sill
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const trayWithFrameH = TRAY_HEIGHT + 0.24;
    const isWide = this.camera.aspect >= 1.18;
    const totalW = isWide ? TRAY_WIDTH + 0.68 : TRAY_WIDTH + 0.2;
    const centerOffsetX = isWide ? 0.19 : 0.0;

    // Position the 3D ceramic bowl & beeswax candle above it beside the tray on wide screens
    this.waterBowl.root.visible = isWide;
    this.waterBowl.root.position.set(TRAY_WIDTH / 2 + 0.275, -0.22, -0.041);
    this.candle.root.visible = isWide;
    this.candle.root.position.set(TRAY_WIDTH / 2 + 0.275, 0.27, -0.041);

    const distForH = trayWithFrameH / (2 * Math.tan(vFovRad / 2));
    const distForW = totalW / (2 * Math.tan(vFovRad / 2) * this.camera.aspect);
    const targetDist = Math.max(distForH, distForW) * 1.18;

    // Deep ~33 deg artisan standing tilt showing the lower rainy night window & sill behind the desk
    const tiltRad = THREE.MathUtils.degToRad(33.0);
    this.camera.position.set(
      centerOffsetX,
      -Math.sin(tiltRad) * targetDist - 0.14,
      Math.cos(tiltRad) * targetDist
    );
    this.camera.lookAt(centerOffsetX, 0.13, 0.04);
  };

  private hitTestTray(
    clientX: number,
    clientY: number
  ): { u: number; v: number; wx: number; wy: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObject(this.waterMesh, false);
    if (hits.length === 0 || !hits[0].uv) return null;

    const { x: u, y: v } = hits[0].uv;
    if (u < 0 || u > 1 || v < 0 || v > 1) return null;
    return { u, v, wx: hits[0].point.x, wy: hits[0].point.y };
  }

  private hitTestDesk(clientX: number, clientY: number): { wx: number; wy: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObject(this.deskPlane, false);
    if (hits.length === 0) return null;
    return { wx: hits[0].point.x, wy: hits[0].point.y };
  }

  private hitTestWaterBowl(clientX: number, clientY: number): boolean {
    if (!this.waterBowl.root.visible) return false;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    return this.raycaster.intersectObject(this.waterBowl.hitMesh, false).length > 0;
  }

  private hitTestCandle(clientX: number, clientY: number): boolean {
    if (!this.candle.root.visible) return false;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    return this.raycaster.intersectObject(this.candle.hitMesh, false).length > 0;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.paperLift.isActive) return;
    if (this.activePointerId !== null) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    // 1. Check click on the 3D beeswax candle (blow out / relight)
    if (this.hitTestCandle(e.clientX, e.clientY)) {
      this.candle.toggle();
      return;
    }

    // 2. Check click on the 3D ceramic rinse-water bowl on the desk
    if (this.hitTestWaterBowl(e.clientX, e.clientY)) {
      this.callbacks.onWaterBowlClick?.();
      return;
    }

    const hit = this.hitTestTray(e.clientX, e.clientY);
    if (!hit) {
      // Allow splattering directly onto the walnut frame or surrounding desk when clicking outside the water
      const deskHit = this.hitTestDesk(e.clientX, e.clientY);
      if (deskHit) {
        const u = deskHit.wx / TRAY_WIDTH + 0.5;
        const v = deskHit.wy / TRAY_HEIGHT + 0.5;
        this.callbacks.onOutsideTap?.(u, v);
      }
      return;
    }

    this.activePointerId = e.pointerId;
    this.renderer.domElement.setPointerCapture(e.pointerId);

    const sample: TrayPointerSample = {
      u: hit.u,
      v: hit.v,
      pressure: e.pressure > 0 ? e.pressure : 0.55,
      velocity: 0,
      pointerType: e.pointerType,
    };
    this.lastSample = sample;
    this.lastMoveTime = performance.now();
    this.waterMat.uniforms.uHoverUv.value.set(hit.u, hit.v);
    this.waterMat.uniforms.uHoverActive.value = 1;
    this.toolModel.setVisible(true);
    this.toolModel.setPose(hit.wx, hit.wy, true);
    this.renderer.domElement.style.cursor = 'none';

    this.callbacks.onStrokeStart(sample);
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.paperLift.isActive) return;
    const hit = this.hitTestTray(e.clientX, e.clientY);

    if (
      this.activePointerId === null &&
      (this.hitTestWaterBowl(e.clientX, e.clientY) || this.hitTestCandle(e.clientX, e.clientY))
    ) {
      this.waterMat.uniforms.uHoverActive.value = 0;
      this.toolModel.setVisible(false);
      this.renderer.domElement.style.cursor = 'pointer';
      return;
    }

    if (hit) {
      this.waterMat.uniforms.uHoverUv.value.set(hit.u, hit.v);
      this.waterMat.uniforms.uHoverActive.value = 1;
      const isDown = this.activePointerId === e.pointerId;
      const dx = this.lastSample ? hit.u - this.lastSample.u : 0;
      const dy = this.lastSample ? hit.v - this.lastSample.v : 0;
      this.toolModel.setVisible(true);
      this.toolModel.setPose(hit.wx, hit.wy, isDown, dx, dy);
      this.renderer.domElement.style.cursor = 'none';

      // Fast hand/brush motion across the tray creates a subtle real air draft on the candle flame
      this.atmosphere.addHandDraft(dx, dy);
    } else if (this.activePointerId === null) {
      this.waterMat.uniforms.uHoverActive.value = 0;
      this.toolModel.setVisible(false);
      this.renderer.domElement.style.cursor = 'default';
    }

    if (this.activePointerId !== e.pointerId || !hit || !this.lastSample) return;

    const now = performance.now();
    const dt = Math.max(4, now - this.lastMoveTime) / 1000;
    const dx = hit.u - this.lastSample.u;
    const dy = hit.v - this.lastSample.v;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.0018) return;

    const curr: TrayPointerSample = {
      u: hit.u,
      v: hit.v,
      pressure: e.pressure > 0 ? e.pressure : 0.55,
      velocity: Math.min(2.5, dist / dt),
      pointerType: e.pointerType,
    };

    this.callbacks.onStrokeMove(this.lastSample, curr);
    this.lastSample = curr;
    this.lastMoveTime = now;
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    if (this.renderer.domElement.hasPointerCapture(e.pointerId)) {
      this.renderer.domElement.releasePointerCapture(e.pointerId);
    }
    const hit = this.hitTestTray(e.clientX, e.clientY);
    if (hit) {
      this.toolModel.setPose(hit.wx, hit.wy, false);
    } else {
      this.toolModel.setVisible(false);
      this.renderer.domElement.style.cursor = 'default';
    }
    this.activePointerId = null;
    this.lastSample = null;
    this.callbacks.onStrokeEnd();
  };

  private onPointerLeave = (): void => {
    if (this.activePointerId === null) {
      this.waterMat.uniforms.uHoverActive.value = 0;
      this.toolModel.setVisible(false);
      this.renderer.domElement.style.cursor = 'default';
    }
  };

  private bindEvents(): void {
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('pointercancel', this.onPointerUp);
    el.addEventListener('pointerleave', this.onPointerLeave);
    window.addEventListener('resize', this.resize);
  }

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    // Step damped surface wave heightfield
    this.wave.step();
    this.paperLift.update(dt);
    this.toolModel.update(dt);
    this.waterBowl.update(dt);

    const t = now * 0.001;
    const fx = this.atmosphere.update(dt, t);
    const {
      candleFlicker,
      candleSwayX,
      candleSwayY,
      hearthFlicker,
      lightningFlash,
      boltSeed,
      windLevel,
    } = fx;

    this.lightningLight.intensity = lightningFlash * 3.2;

    // Drive the physical 3D beeswax candle flame & read back its live lit fade
    const litFactor = this.candle.update(dt, t, candleFlicker, candleSwayX, candleSwayY);
    this.windowBackdrop.update(t, candleFlicker * litFactor, lightningFlash, boltSeed, windLevel);

    // Gentle shadow sway + warmth shift originating from the actual 3D candle above the water bowl
    this.keyLight.intensity = 1.05 * (0.45 + 0.55 * litFactor) * (0.84 + candleFlicker * 0.22);
    this.keyLight.position.x = 1.35 + candleSwayX * 0.95;
    this.keyLight.position.y = 1.25 + candleSwayY * 0.8;

    const cx = this.candle.root.position.x;
    const cy = this.candle.root.position.y;
    this.candleLight.intensity = 3.2 * candleFlicker * litFactor;
    this.candleLight.position.set(cx + candleSwayX, cy + candleSwayY, 0.36);
    this.candleLight.color.setHSL(0.082 + (candleFlicker - 0.9) * 0.04, 0.95, 0.64);

    this.hearthLight.intensity = 2.0 * hearthFlicker;
    this.hearthLight.position.x = -1.45 + (hearthFlicker - 1.0) * 0.22;
    this.hearthLight.color.setHSL(0.046 + (hearthFlicker - 0.9) * 0.028, 0.96, 0.56);

    // Keep water shader bound to latest ping-pong FBO textures & live firelight
    this.waterMat.uniforms.uMarbling.value = this.marbling.getTexture();
    this.waterMat.uniforms.uWave.value = this.wave.getTexture();
    this.waterMat.uniforms.uTime.value = t;
    this.waterMat.uniforms.uFlicker.value = candleFlicker * (0.18 + 0.82 * litFactor);
    this.waterMat.uniforms.uHearth.value = hearthFlicker;

    this.atmosphere.setDustOpacity((0.14 + 0.26 * litFactor) * (0.85 + candleFlicker * 0.2));

    this.filmPass.uniforms.uTime.value = t;
    this.composer.render();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointermove', this.onPointerMove);
    el.removeEventListener('pointerup', this.onPointerUp);
    el.removeEventListener('pointercancel', this.onPointerUp);
    el.removeEventListener('pointerleave', this.onPointerLeave);
    window.removeEventListener('resize', this.resize);

    for (const t of this.envTexturesToDispose) {
      t.dispose();
    }
    this.paperLift.dispose();
    this.toolModel.dispose();
    this.waterBowl.dispose();
    this.candle.dispose();
    this.windowBackdrop.dispose();
    this.deskSplatter.dispose();
    this.atmosphere.dispose();
    this.composer.dispose();
    this.marbling.dispose();
    this.wave.dispose();
    this.waterMesh.geometry.dispose();
    this.waterMat.dispose();
    this.renderer.dispose();
    el.remove();
  }
}
