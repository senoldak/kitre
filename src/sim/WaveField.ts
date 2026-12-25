import * as THREE from 'three';

const WAVE_W = 256;
const WAVE_H = 180;

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/**
 * Verlet 2D damped wave heightfield encoded in UnsignedByte RG channels
 * centered at 0.5 (universal WebGL2 support, zero float-FBO caveats).
 * R = current height, G = previous height.
 */
const STEP_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uWave;
  uniform vec2 uTexel;
  uniform float uDamping;

  void main() {
    vec4 center = texture2D(uWave, vUv);
    float curr = center.r * 2.0 - 1.0;
    float prev = center.g * 2.0 - 1.0;

    float left  = texture2D(uWave, clamp(vUv + vec2(-uTexel.x, 0.0), 0.0, 1.0)).r * 2.0 - 1.0;
    float right = texture2D(uWave, clamp(vUv + vec2( uTexel.x, 0.0), 0.0, 1.0)).r * 2.0 - 1.0;
    float down  = texture2D(uWave, clamp(vUv + vec2(0.0, -uTexel.y), 0.0, 1.0)).r * 2.0 - 1.0;
    float up    = texture2D(uWave, clamp(vUv + vec2(0.0,  uTexel.y), 0.0, 1.0)).r * 2.0 - 1.0;

    float avg = 0.25 * (left + right + down + up);
    float nextH = (avg * 2.0 - prev) * uDamping;

    // Soft edge absorption near tray walls
    vec2 edge = min(vUv, 1.0 - vUv);
    float wall = smoothstep(0.0, 0.04, min(edge.x, edge.y));
    nextH *= mix(0.85, 1.0, wall);

    gl_FragColor = vec4(
      clamp(nextH * 0.5 + 0.5, 0.0, 1.0),
      clamp(curr  * 0.5 + 0.5, 0.0, 1.0),
      0.5,
      1.0
    );
  }
`;

const DISTURB_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uWave;
  uniform vec2 uCenter;
  uniform float uRadius;
  uniform float uStrength;

  void main() {
    vec4 c = texture2D(uWave, vUv);
    float curr = c.r * 2.0 - 1.0;
    float prev = c.g * 2.0 - 1.0;

    vec2 d = (vUv - uCenter) * vec2(1.4142, 1.0);
    float dist = length(d);
    if (dist < uRadius) {
      float falloff = cos((dist / uRadius) * 1.5707963);
      curr = clamp(curr + uStrength * falloff * falloff, -1.0, 1.0);
    }

    gl_FragColor = vec4(curr * 0.5 + 0.5, prev * 0.5 + 0.5, 0.5, 1.0);
  }
`;

const CLEAR_FRAGMENT = /* glsl */ `
  precision highp float;
  void main() {
    gl_FragColor = vec4(0.5, 0.5, 0.5, 1.0);
  }
`;

export class WaveField {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.OrthographicCamera;
  private readonly quad: THREE.Mesh;

  private readonly targets: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private readIndex = 0;

  private readonly stepMat: THREE.ShaderMaterial;
  private readonly disturbMat: THREE.ShaderMaterial;
  private readonly clearMat: THREE.ShaderMaterial;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.targets = [this.createTarget(), this.createTarget()];

    this.stepMat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: STEP_FRAGMENT,
      uniforms: {
        uWave: { value: null },
        uTexel: { value: new THREE.Vector2(1 / WAVE_W, 1 / WAVE_H) },
        uDamping: { value: 0.885 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.disturbMat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: DISTURB_FRAGMENT,
      uniforms: {
        uWave: { value: null },
        uCenter: { value: new THREE.Vector2(0.5, 0.5) },
        uRadius: { value: 0.04 },
        uStrength: { value: 0.35 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.clearMat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: CLEAR_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.clearMat);
    this.scene.add(this.quad);
    this.clear();
  }

  private createTarget(): THREE.WebGLRenderTarget {
    const rt = new THREE.WebGLRenderTarget(WAVE_W, WAVE_H, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false,
    });
    rt.texture.colorSpace = THREE.NoColorSpace;
    return rt;
  }

  private runPass(mat: THREE.ShaderMaterial, target?: THREE.WebGLRenderTarget): void {
    const prev = this.renderer.getRenderTarget();
    this.quad.material = mat;
    this.renderer.setRenderTarget(target ?? this.targets[1 - this.readIndex]);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(prev);
    if (!target) {
      this.readIndex = 1 - this.readIndex;
    }
  }

  public clear(): void {
    this.runPass(this.clearMat, this.targets[0]);
    this.runPass(this.clearMat, this.targets[1]);
  }

  public disturb(u: number, v: number, radius = 0.045, strength = 0.35): void {
    this.disturbMat.uniforms.uWave.value = this.targets[this.readIndex].texture;
    this.disturbMat.uniforms.uCenter.value.set(u, v);
    this.disturbMat.uniforms.uRadius.value = radius;
    this.disturbMat.uniforms.uStrength.value = strength;
    this.runPass(this.disturbMat);
  }

  public step(): void {
    this.stepMat.uniforms.uWave.value = this.targets[this.readIndex].texture;
    this.runPass(this.stepMat);
  }

  public getTexture(): THREE.Texture {
    return this.targets[this.readIndex].texture;
  }

  public dispose(): void {
    this.targets[0].dispose();
    this.targets[1].dispose();
    this.stepMat.dispose();
    this.disturbMat.dispose();
    this.clearMat.dispose();
    this.quad.geometry.dispose();
  }
}
