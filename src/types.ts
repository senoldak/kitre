export type ToolId = 'brush' | 'biz' | 'comb' | 'vortex';

export type PaperType = 'cream' | 'aged' | 'cotton';

export interface PigmentDef {
  id: string;
  name: string;
  subtitle: string;
  hex: string;
  /** Mineral pigment RGB in [0, 1] */
  rgb: [number, number, number];
  /** Natural mineral film density / opacity character (0..1) */
  density: number;
  /** Whether this dish is Neft (turpentine) that opens lacy Somaki pores */
  isNeft?: boolean;
}

export interface PaperDef {
  id: PaperType;
  name: string;
  hex: string;
  rgb: [number, number, number];
  grainStrength: number;
  absorbTint: [number, number, number];
}

export const TRAY_ASPECT = 1.4142; // Traditional 35x50cm / A-series ebru tekne proportion
export const SIM_WIDTH = 2048;
export const SIM_HEIGHT = 1448;

/**
 * Authentic Ottoman / Turkish earth-mineral pigment palette (Toprak Boyalar) + Neft.
 * Calibrated for natural muted mineral richness rather than harsh digital primaries.
 */
export const PIGMENTS: readonly PigmentDef[] = [
  {
    id: 'civit',
    name: 'Çivit',
    subtitle: 'Lâcivert Toprak',
    hex: '#1b385c',
    rgb: [0.106, 0.22, 0.361],
    density: 0.84,
  },
  {
    id: 'gulbahar',
    name: 'Gülbahar',
    subtitle: 'Oksit Kırmızı',
    hex: '#8f2d27',
    rgb: [0.561, 0.176, 0.153],
    density: 0.8,
  },
  {
    id: 'sari',
    name: 'Sarı Aşı',
    subtitle: 'Okra Toprak',
    hex: '#c48d2d',
    rgb: [0.769, 0.553, 0.176],
    density: 0.74,
  },
  {
    id: 'cam',
    name: 'Çam',
    subtitle: 'Anadolu Yeşili',
    hex: '#224f40',
    rgb: [0.133, 0.31, 0.251],
    density: 0.82,
  },
  {
    id: 'is',
    name: 'İs Siyahı',
    subtitle: 'Kandil İsi',
    hex: '#1f1d1b',
    rgb: [0.122, 0.114, 0.106],
    density: 0.9,
  },
  {
    id: 'neft',
    name: 'Neft',
    subtitle: 'Somaki Açıcı',
    hex: '#efe7d6',
    rgb: [0.955, 0.928, 0.878],
    density: 0.22,
    isNeft: true,
  },
] as const;

export const PAPERS: Record<PaperType, PaperDef> = {
  cream: {
    id: 'cream',
    name: 'Krem Ebru Kağıdı',
    hex: '#f4ede0',
    rgb: [0.957, 0.929, 0.878],
    grainStrength: 0.048,
    absorbTint: [0.985, 0.968, 0.935],
  },
  aged: {
    id: 'aged',
    name: 'Eskitilmiş Aharlı',
    hex: '#e5d6bc',
    rgb: [0.898, 0.839, 0.737],
    grainStrength: 0.068,
    absorbTint: [0.925, 0.882, 0.805],
  },
  cotton: {
    id: 'cotton',
    name: 'İnce Pamuklu',
    hex: '#faf7f1',
    rgb: [0.98, 0.969, 0.945],
    grainStrength: 0.034,
    absorbTint: [0.992, 0.988, 0.978],
  },
};
