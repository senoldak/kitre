import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
}

/**
 * Generates a warm candlelit & hearth-fire atelier PMREM environment map
 * so brushed brass brackets, wire coils, steel needles, and wet kitre catch
 * rich molten-gold firelight reflections.
 */
export function createAtelierEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x16100c);

  // Warm beeswax candle flame softbox (top-left)
  const candleMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 2.1, 0.9) });
  const candlePlane = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.2), candleMat);
  candlePlane.position.set(-4.2, 3.8, 4.4);
  candlePlane.lookAt(0, 0, 0);
  envScene.add(candlePlane);

  // Deep flickering hearth / fireplace amber glow (bottom-right)
  const hearthMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 1.15, 0.42) });
  const hearthPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 4.2), hearthMat);
  hearthPlane.position.set(5.2, -3.2, 3.0);
  hearthPlane.lookAt(0, 0, 0);
  envScene.add(hearthPlane);

  // Soft warm ochre ceiling bounce
  const ceilingMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.36, 0.22) });
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), ceilingMat);
  ceiling.position.set(0, 0, 6.2);
  ceiling.lookAt(0, 0, 0);
  envScene.add(ceiling);

  const rt = pmrem.fromScene(envScene, 0.045);
  pmrem.dispose();
  candleMat.dispose();
  hearthMat.dispose();
  ceilingMat.dispose();
  candlePlane.geometry.dispose();
  hearthPlane.geometry.dispose();
  ceiling.geometry.dispose();

  return rt.texture;
}

/**
 * Generates dark Anatolian walnut grain textures (diffuse + bump + roughness).
 */
export function createWalnutTextures(repeatX = 1, repeatY = 1): PbrTextureSet {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const cCtx = colCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const warp = Math.sin(v * 6.283 * 2.0 + Math.sin(u * 12.0) * 0.6) * 0.14;
      const rings = Math.sin((u * 16.0 + warp * 8.0) * Math.PI);
      const grain = rings * 0.5 + 0.5;
      const pores = Math.sin(x * 1.9 + Math.sin(y * 0.25) * 4.0) * 0.5 + 0.5;
      const fine = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const noise = fine - Math.floor(fine);

      const tone = 0.24 + grain * 0.34 - pores * 0.08 + (noise - 0.5) * 0.06;
      const i = (y * size + x) * 4;
      cImg.data[i] = clampByte(tone * 145);
      cImg.data[i + 1] = clampByte(tone * 96);
      cImg.data[i + 2] = clampByte(tone * 64);
      cImg.data[i + 3] = 255;

      const bump = clampByte((grain * 0.65 + (1 - pores) * 0.35) * 255);
      bImg.data[i] = bImg.data[i + 1] = bImg.data[i + 2] = bump;
      bImg.data[i + 3] = 255;

      const rough = clampByte((0.46 + pores * 0.22 + (1 - grain) * 0.14) * 255);
      rImg.data[i] = rImg.data[i + 1] = rImg.data[i + 2] = rough;
      rImg.data[i + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(colCanvas);
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, bumpMap, roughnessMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
  }
  return { map, bumpMap, roughnessMap };
}

/**
 * Generates brushed aged brass textures with subtle micro-scratches & artisan patina.
 */
export function createBrushedBrassTextures(): PbrTextureSet {
  const size = 256;
  const colCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  colCanvas.width = bumpCanvas.width = size;
  colCanvas.height = bumpCanvas.height = size;

  const cCtx = colCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const streak = Math.sin(y * 1.7) * 0.5 + 0.5;
    for (let x = 0; x < size; x++) {
      const fine = Math.sin(y * 37.3 + x * 0.4) * 0.5 + 0.5;
      const patina = Math.sin(x * 0.05) * Math.cos(y * 0.06) * 0.06;
      const v = 0.78 + (streak * 0.1 + fine * 0.08 - 0.09) + patina;

      const i = (y * size + x) * 4;
      cImg.data[i] = clampByte(v * 214);
      cImg.data[i + 1] = clampByte(v * 176);
      cImg.data[i + 2] = clampByte(v * 104);
      cImg.data[i + 3] = 255;

      const bVal = clampByte((streak * 0.5 + fine * 0.5) * 255);
      bImg.data[i] = bImg.data[i + 1] = bImg.data[i + 2] = bVal;
      bImg.data[i + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(colCanvas);
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

/**
 * Generates a rich oil-rubbed dark Ottoman walnut workbench surface
 * bathed in warm candlelight pool & deep cozy hearth vignette.
 */
export function createAtelierDeskTextures(): PbrTextureSet {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  colCanvas.width = bumpCanvas.width = size;
  colCanvas.height = bumpCanvas.height = size;

  const cCtx = colCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;

      // Deep horizontal artisan wood planks with subtle organic grain
      const plankSeam = Math.exp(-Math.pow(Math.sin(v * Math.PI * 5.0), 2) * 260.0);
      const warp = Math.sin(u * 8.0 + Math.cos(v * 14.0) * 0.7) * 0.16;
      const grain = Math.sin((v * 34.0 + warp * 5.0) * Math.PI) * 0.5 + 0.5;
      const fine = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const noise = fine - Math.floor(fine);

      // Warm candle pool near center-left & cozy dark perimeter
      const candlePool = Math.exp(-Math.pow(Math.hypot((u - 0.38) * 1.45, (v - 0.36) * 1.45), 2) * 1.4);
      const vignette = 0.42 + candlePool * 0.68;

      const tone = (0.28 + grain * 0.16 - plankSeam * 0.18 + (noise - 0.5) * 0.04) * vignette;
      const i = (y * size + x) * 4;
      cImg.data[i] = clampByte(tone * 142);
      cImg.data[i + 1] = clampByte(tone * 94);
      cImg.data[i + 2] = clampByte(tone * 62);
      cImg.data[i + 3] = 255;

      const bump = clampByte((0.5 + (grain - 0.5) * 0.45 - plankSeam * 0.45 + (noise - 0.5) * 0.2) * 255);
      bImg.data[i] = bImg.data[i + 1] = bImg.data[i + 2] = bump;
      bImg.data[i + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(colCanvas);
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bumpMap };
}

export function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

/**
 * Shared recursive disposal helper for Three.js Object3D hierarchies.
 */
export function disposeObject3DResources(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
}
