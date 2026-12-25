import { clampByte } from '../scene/studioTextures';
import { PAPERS, PaperType, SIM_HEIGHT, SIM_WIDTH } from '../types';

export interface SavedPrint {
  id: string;
  createdAt: number;
  paperType: PaperType;
  dataUrl: string;
  thumbUrl: string;
}

const DB_NAME = 'ebru-studio-gallery';
const STORE_NAME = 'prints';

/**
 * Composites raw bottom-up WebGL2 marbling pixels onto an upright 2K canvas
 * with authentic paper tint & subtle cotton fiber grain.
 */
export function composePaperPrintCanvas(
  pixels: Uint8Array,
  paperType: PaperType,
  targetCanvas?: HTMLCanvasElement
): HTMLCanvasElement {
  const canvas = targetCanvas ?? document.createElement('canvas');
  canvas.width = SIM_WIDTH;
  canvas.height = SIM_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const imgData = ctx.createImageData(SIM_WIDTH, SIM_HEIGHT);
  const dst = imgData.data;
  const paper = PAPERS[paperType];
  const pr = paper.rgb[0] * 255;
  const pg = paper.rgb[1] * 255;
  const pb = paper.rgb[2] * 255;
  const [tr, tg, tb] = paper.absorbTint;
  const grainScale = paper.grainStrength * 255;

  // Flip Y from WebGL bottom-up to top-down & composite translucent mineral film onto paper stock
  for (let y = 0; y < SIM_HEIGHT; y++) {
    const srcRow = (SIM_HEIGHT - 1 - y) * SIM_WIDTH * 4;
    const dstRow = y * SIM_WIDTH * 4;
    for (let x = 0; x < SIM_WIDTH; x++) {
      const si = srcRow + x * 4;
      const di = dstRow + x * 4;

      const alpha = Math.min(1, (pixels[si + 3] / 255) * 1.15);
      const invA = 1 - alpha;

      // Subtle cotton/laid paper fiber micro-grain
      const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const grain = (h - Math.floor(h) - 0.5) * grainScale;

      const r = pr * invA + pixels[si] * tr * alpha + grain;
      const g = pg * invA + pixels[si + 1] * tg * alpha + grain;
      const b = pb * invA + pixels[si + 2] * tb * alpha + grain;

      dst[di] = clampByte(r);
      dst[di + 1] = clampByte(g);
      dst[di + 2] = clampByte(b);
      dst[di + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

export function createThumbnailDataUrl(source: HTMLCanvasElement, maxWidth = 480): string {
  const scale = maxWidth / source.width;
  const thumb = document.createElement('canvas');
  thumb.width = Math.round(source.width * scale);
  thumb.height = Math.round(source.height * scale);
  const ctx = thumb.getContext('2d');
  if (ctx) {
    ctx.drawImage(source, 0, 0, thumb.width, thumb.height);
  }
  return thumb.toDataURL('image/jpeg', 0.86);
}

export class GalleryStore {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this.dbPromise;
  }

  public async save(print: SavedPrint): Promise<void> {
    const db = await this.open();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(print);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async list(): Promise<SavedPrint[]> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const items = (req.result as SavedPrint[]).sort((a, b) => b.createdAt - a.createdAt);
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  }

  public async remove(id: string): Promise<void> {
    const db = await this.open();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}
