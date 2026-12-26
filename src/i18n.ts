import { PaperType, ToolId } from './types';

export type Lang = 'tr' | 'en' | 'no';

export interface LocaleStrings {
  pageTitle: string;
  brandSub: string;
  undo: string;
  undoTitle: string;
  battal: string;
  battalTitle: string;
  skim: string;
  skimTitle: string;
  rain: string;
  rainTitle: string;
  soundTitle: string;
  gallery: string;
  galleryTitle: string;
  paperLift: string;
  paperLiftTitle: string;
  oxGall: string;
  studioHint: string;
  webglTitle: string;
  webglBody: string;
  gpuLostTitle: string;
  gpuLostBody: string;
  printTitle: string;
  dryingInProgress: (paperName: string) => string;
  dryingComplete: (paperName: string) => string;
  backToTray: string;
  saveToGallery: string;
  savedCheck: string;
  saveFailed: string;
  downloadPng: string;
  galleryHeading: string;
  gallerySubtitle: string;
  galleryEmpty: string;
  download: string;
  delete: string;
  close: string;
  dateLocale: string;
  dishTitleSuffix: string;
  papers: Record<PaperType, { short: string; full: string }>;
  tools: Record<ToolId, { label: string; title: string }>;
  pigments: Record<string, { name: string; subtitle: string }>;
}

export const LOCALES: Record<Lang, LocaleStrings> = {
  tr: {
    pageTitle: 'EBRU — Geleneksel Türk Ebru Atölyesi',
    brandSub: 'Atölye',
    undo: 'Geri Al',
    undoTitle: 'Geri Al (Ctrl+Z)',
    battal: 'Battal',
    battalTitle: 'Geleneksel Battal Zemin At',
    skim: 'Sıyır',
    skimTitle: 'Tekneyi Sıyır (Temizle)',
    rain: 'Yağmur',
    rainTitle: 'Yağmur Sesi Aç/Kapa',
    soundTitle: 'Atölye Sesleri',
    gallery: 'Galeri',
    galleryTitle: 'Atölye Galerisi',
    paperLift: 'Kağıt Al',
    paperLiftTitle: 'Kağıt Yatır ve Sıyır',
    oxGall: 'Öd',
    studioHint: 'Kaseden boya al, tekneye dokun veya fırçayı salla',
    webglTitle: 'WebGL2 Gerekli',
    webglBody: 'Bu ebru atölyesi GPU hızlandırmalı WebGL2 gerektirir. Lütfen güncel bir tarayıcı ile açın.',
    gpuLostTitle: 'GPU Bağlantısı Kesildi',
    gpuLostBody: 'Sayfayı yenileyerek atölyeye devam edebilirsiniz.',
    printTitle: 'Kağıt Alındı',
    dryingInProgress: (p) => `${p} — ıslak parıltı matlaşarak kuruyor…`,
    dryingComplete: (p) => `${p} — kurudu, indirmeye hazır.`,
    backToTray: 'Tekneye Dön',
    saveToGallery: 'Galeriye Kaydet',
    savedCheck: 'Kaydedildi ✓',
    saveFailed: 'Kaydedilemedi',
    downloadPng: 'PNG İndir (2K)',
    galleryHeading: 'Atölye Galerisi',
    gallerySubtitle: 'Bu tarayıcıda saklanan ebru baskıların',
    galleryEmpty: 'Henüz kaydedilmiş ebru baskısı yok. "Kağıt Al" ile ilk baskını oluşturabilirsin.',
    download: 'İndir',
    delete: 'Sil',
    close: 'Kapat',
    dateLocale: 'tr-TR',
    dishTitleSuffix: 'Batır veya kenarına sıyır',
    papers: {
      cream: { short: 'Krem', full: 'Krem Ebru Kağıdı' },
      aged: { short: 'Aharlı', full: 'Eskitilmiş Aharlı' },
      cotton: { short: 'Pamuk', full: 'İnce Pamuklu' },
    },
    tools: {
      brush: { label: 'Fırça', title: 'At Kılı Fırça (1) — Battal & Serpmeli' },
      biz: { label: 'Biz', title: 'Biz (2) — Gelgit, Şal, Hatip & Çiçek' },
      comb: { label: 'Tarak', title: 'Tarak (3) — Taraklı Ebru' },
      vortex: { label: 'Girdap', title: 'Kalın Biz / Girdap (4) — Bülbül Yuvası' },
    },
    pigments: {
      civit: { name: 'Çivit', subtitle: 'Lâcivert Toprak' },
      gulbahar: { name: 'Gülbahar', subtitle: 'Oksit Kırmızı' },
      sari: { name: 'Sarı Aşı', subtitle: 'Okra Toprak' },
      cam: { name: 'Çam', subtitle: 'Anadolu Yeşili' },
      is: { name: 'İs Siyahı', subtitle: 'Kandil İsi' },
      neft: { name: 'Neft', subtitle: 'Somaki Açıcı' },
    },
  },

  en: {
    pageTitle: 'EBRU — Traditional Turkish Marbling Atelier',
    brandSub: 'Atelier',
    undo: 'Undo',
    undoTitle: 'Undo (Ctrl+Z)',
    battal: 'Battal',
    battalTitle: 'Lay Traditional Battal Ground',
    skim: 'Skim',
    skimTitle: 'Skim Bath Clean',
    rain: 'Rain',
    rainTitle: 'Toggle Rain Ambience',
    soundTitle: 'Atelier Audio',
    gallery: 'Gallery',
    galleryTitle: 'Atelier Gallery',
    paperLift: 'Pull Print',
    paperLiftTitle: 'Lay Paper & Pull Print',
    oxGall: 'Ox Gall',
    studioHint: 'Dip into a dish, touch the bath or flick the brush',
    webglTitle: 'WebGL2 Required',
    webglBody: 'This marbling atelier requires GPU-accelerated WebGL2. Please open in a modern browser.',
    gpuLostTitle: 'GPU Context Lost',
    gpuLostBody: 'Refresh the page to return to the atelier.',
    printTitle: 'Print Pulled',
    dryingInProgress: (p) => `${p} — drying from wet sheen to matte…`,
    dryingComplete: (p) => `${p} — dry and ready to download.`,
    backToTray: 'Back to Bath',
    saveToGallery: 'Save to Gallery',
    savedCheck: 'Saved ✓',
    saveFailed: 'Save failed',
    downloadPng: 'Download PNG (2K)',
    galleryHeading: 'Atelier Gallery',
    gallerySubtitle: 'Your marbled prints saved in this browser',
    galleryEmpty: 'No saved prints yet. Use "Pull Print" to lift your first sheet.',
    download: 'Download',
    delete: 'Delete',
    close: 'Close',
    dateLocale: 'en-US',
    dishTitleSuffix: 'Dip or wipe on rim',
    papers: {
      cream: { short: 'Cream', full: 'Cream Marbling Paper' },
      aged: { short: 'Aged', full: 'Burnished Aged Paper' },
      cotton: { short: 'Cotton', full: 'Fine Cotton Paper' },
    },
    tools: {
      brush: { label: 'Brush', title: 'Horsehair Brush (1) — Battal & Splatter' },
      biz: { label: 'Stylus', title: 'Stylus / Biz (2) — Gelgit, Shawl & Florals' },
      comb: { label: 'Comb', title: 'Comb (3) — Nonpareil Combed Ebru' },
      vortex: { label: 'Swirl', title: 'Thick Stylus (4) — Nightingale’s Nest Swirl' },
    },
    pigments: {
      civit: { name: 'Indigo', subtitle: 'Deep Earth Blue' },
      gulbahar: { name: 'Crimson', subtitle: 'Iron Oxide Red' },
      sari: { name: 'Ochre', subtitle: 'Yellow Earth' },
      cam: { name: 'Pine', subtitle: 'Anatolian Green' },
      is: { name: 'Soot', subtitle: 'Lampblack' },
      neft: { name: 'Turpentine', subtitle: 'Somaki Opener' },
    },
  },

  no: {
    pageTitle: 'EBRU — Tradisjonelt Tyrkisk Ebru-atelier',
    brandSub: 'Atelier',
    undo: 'Angre',
    undoTitle: 'Angre (Ctrl+Z)',
    battal: 'Battal',
    battalTitle: 'Legg tradisjonell Battal-bunn',
    skim: 'Skum av',
    skimTitle: 'Rens vannoverflaten',
    rain: 'Regn',
    rainTitle: 'Regnlyd av/på',
    soundTitle: 'Atelierlyder',
    gallery: 'Galleri',
    galleryTitle: 'Ateliergalleri',
    paperLift: 'Ta trykk',
    paperLiftTitle: 'Legg papir og trekk av trykk',
    oxGall: 'Oksegalle',
    studioHint: 'Dypp i en skål, berør badet eller rist penselen',
    webglTitle: 'WebGL2 påkrevd',
    webglBody: 'Dette ebru-atelieret krever GPU-akselerert WebGL2. Vennligst åpne i en moderne nettleser.',
    gpuLostTitle: 'GPU-tilkobling brutt',
    gpuLostBody: 'Last inn siden på nytt for å fortsette i atelieret.',
    printTitle: 'Trykk tatt',
    dryingInProgress: (p) => `${p} — tørker fra våt glans til matt papir…`,
    dryingComplete: (p) => `${p} — tørt og klart til nedlasting.`,
    backToTray: 'Tilbake til badet',
    saveToGallery: 'Lagre i galleri',
    savedCheck: 'Lagret ✓',
    saveFailed: 'Kunne ikke lagre',
    downloadPng: 'Last ned PNG (2K)',
    galleryHeading: 'Ateliergalleri',
    gallerySubtitle: 'Dine marmorerte trykk lagret i denne nettleseren',
    galleryEmpty: 'Ingen lagrede trykk ennå. Bruk «Ta trykk» for å løfte ditt første ark.',
    download: 'Last ned',
    delete: 'Slett',
    close: 'Lukk',
    dateLocale: 'nb-NO',
    dishTitleSuffix: 'Dypp eller stryk mot kanten',
    papers: {
      cream: { short: 'Krem', full: 'Krem ebru-papir' },
      aged: { short: 'Aldret', full: 'Aldret ahar-papir' },
      cotton: { short: 'Bomull', full: 'Fint bomullspapir' },
    },
    tools: {
      brush: { label: 'Pensel', title: 'Hestehårspensel (1) — Battal & sprut' },
      biz: { label: 'Nål', title: 'Ebru-nål / Biz (2) — Gelgit, sjal & blomster' },
      comb: { label: 'Kam', title: 'Kam (3) — Kammet ebru' },
      vortex: { label: 'Virvel', title: 'Tykk nål (4) — Nattergalrede-virvel' },
    },
    pigments: {
      civit: { name: 'Indigo', subtitle: 'Dyp jordblå' },
      gulbahar: { name: 'Karmosin', subtitle: 'Oksidrød' },
      sari: { name: 'Oker', subtitle: 'Gul jordfarge' },
      cam: { name: 'Furu', subtitle: 'Anatolisk grønn' },
      is: { name: 'Sot', subtitle: 'Lampesort' },
      neft: { name: 'Terpentin', subtitle: 'Somaki-åpner' },
    },
  },
};

const STORAGE_KEY = 'ebru-studio-lang';

export function detectInitialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'tr' || saved === 'en' || saved === 'no') return saved;
  } catch {
    // ignore storage restrictions
  }
  const nav = (navigator.language || '').toLowerCase();
  if (nav.startsWith('nb') || nav.startsWith('nn') || nav.startsWith('no')) return 'no';
  if (nav.startsWith('en')) return 'en';
  return 'tr';
}

export function saveLang(lang: Lang): void {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ignore
  }
}
