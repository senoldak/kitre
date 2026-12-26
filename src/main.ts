import { FoleyAudio } from './audio/FoleyAudio';
import { detectInitialLang, Lang, LOCALES, saveLang } from './i18n';
import { StudioScene, TrayPointerSample } from './scene/StudioScene';
import { computeDropRadius, generateSplatterDrops, subdivideSegment } from './sim/marblingMath';
import { layTraditionalBattal, seedStarterEbru } from './sim/starterPatterns';
import {
  composePaperPrintCanvas,
  createThumbnailDataUrl,
  GalleryStore,
  SavedPrint,
} from './storage/GalleryStore';
import { PAPERS, PaperType, PIGMENTS, PigmentDef, ToolId } from './types';
import { PigmentTray } from './ui/PigmentTray';

function hasWebGL2(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    return Boolean(testCanvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

function bootstrap(): void {
  const canvasHost = document.getElementById('canvas-host') as HTMLElement;
  const webglError = document.getElementById('webgl-error') as HTMLElement;
  const studioHint = document.getElementById('studio-hint') as HTMLElement;
  const brandSub = document.getElementById('brand-sub') as HTMLElement;
  const langButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.lang-btn'));
  const btnUndo = document.getElementById('btn-undo') as HTMLButtonElement;
  const btnBattal = document.getElementById('btn-battal') as HTMLButtonElement;
  const btnSkim = document.getElementById('btn-skim') as HTMLButtonElement;
  const btnRain = document.getElementById('btn-rain') as HTMLButtonElement;
  const btnSound = document.getElementById('btn-sound') as HTMLButtonElement;
  const btnGallery = document.getElementById('btn-gallery') as HTMLButtonElement;
  const galleryBadge = document.getElementById('gallery-badge') as HTMLElement;
  const btnPaperLift = document.getElementById('btn-paper-lift') as HTMLButtonElement;
  const oxGallLabel = document.getElementById('ox-gall-label') as HTMLElement;
  const oxGallSlider = document.getElementById('ox-gall-slider') as HTMLInputElement;
  const oxGallValue = document.getElementById('ox-gall-value') as HTMLElement;
  const pigmentContainer = document.getElementById('pigment-dishes') as HTMLElement;
  const toolButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.tool-btn'));
  const paperPills = Array.from(document.querySelectorAll<HTMLButtonElement>('.paper-pill'));

  // Print preview modal elements
  const printModal = document.getElementById('print-modal') as HTMLElement;
  const printTitle = document.getElementById('print-title') as HTMLElement;
  const printPreviewCanvas = document.getElementById('print-preview-canvas') as HTMLCanvasElement;
  const printSheen = document.getElementById('print-sheen') as HTMLElement;
  const dryingStatus = document.getElementById('drying-status') as HTMLElement;
  const btnClosePrint = document.getElementById('btn-close-print') as HTMLButtonElement;
  const btnContinueTray = document.getElementById('btn-continue-tray') as HTMLButtonElement;
  const btnSaveGallery = document.getElementById('btn-save-gallery') as HTMLButtonElement;
  const btnDownloadPng = document.getElementById('btn-download-png') as HTMLButtonElement;

  // Gallery modal elements
  const galleryModal = document.getElementById('gallery-modal') as HTMLElement;
  const galleryTitle = document.getElementById('gallery-title') as HTMLElement;
  const gallerySubtitle = document.getElementById('gallery-subtitle') as HTMLElement;
  const galleryGrid = document.getElementById('gallery-grid') as HTMLElement;
  const btnCloseGallery = document.getElementById('btn-close-gallery') as HTMLButtonElement;

  let currentLang: Lang = detectInitialLang();
  const t = () => LOCALES[currentLang];

  if (!hasWebGL2()) {
    webglError.querySelector('h2')!.textContent = t().webglTitle;
    webglError.querySelector('p')!.textContent = t().webglBody;
    webglError.hidden = false;
    return;
  }

  // Application state
  let activeTool: ToolId = 'brush';
  let activePigment: PigmentDef = PIGMENTS[0];
  let activePaper: PaperType = 'cream';
  let oxGall = 0.55;
  let toolParkedInWater = false;
  let hintDismissed = false;
  let strokeMoved = false;
  let strokeStartSample: TrayPointerSample | null = null;
  let splatterAccum = 0;
  let dryingTimer = 0;
  let currentPrintSaved = false;
  let lastFocusedEl: HTMLElement | null = null;

  const getActiveModal = (): HTMLElement | null => {
    if (!printModal.hidden) return printModal;
    if (!galleryModal.hidden) return galleryModal;
    return null;
  };

  const rememberFocusAndEnter = (modal: HTMLElement, initialFocus: HTMLElement) => {
    lastFocusedEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    requestAnimationFrame(() => {
      if (!modal.hidden) initialFocus.focus();
    });
  };

  const restoreFocus = () => {
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
    }
    lastFocusedEl = null;
  };

  const audio = new FoleyAudio();
  const gallery = new GalleryStore();

  // Unlock procedural ambient rain smoothly on first user interaction
  const unlockAmbientAudio = () => {
    audio.unlock();
    window.removeEventListener('pointerdown', unlockAmbientAudio);
    window.removeEventListener('keydown', unlockAmbientAudio);
  };
  window.addEventListener('pointerdown', unlockAmbientAudio, { passive: true });
  window.addEventListener('keydown', unlockAmbientAudio, { passive: true });

  const dismissHint = () => {
    if (hintDismissed) return;
    hintDismissed = true;
    studioHint.classList.add('is-hidden');
  };

  const syncUndoButton = () => {
    btnUndo.disabled = !studio.marbling.canUndo;
  };

  const updateHoverRadius = () => {
    if (activeTool === 'brush') {
      studio.setHoverRadius(computeDropRadius(0.052, oxGall, 0.55));
    } else if (activeTool === 'biz') {
      studio.setHoverRadius(0.018);
    } else if (activeTool === 'comb') {
      studio.setHoverRadius(0.045);
    } else {
      studio.setHoverRadius(0.08);
    }
  };

  // Three.js & WebGL2 Studio Scene
  const studio = new StudioScene(canvasHost, {
    onStrokeStart(sample) {
      if (toolParkedInWater) {
        toolParkedInWater = false;
        studio.waterBowl.clearParkedTool();
        audio.playDishDip(false);
      }
      dismissHint();
      strokeMoved = false;
      strokeStartSample = sample;
      splatterAccum = 0;
      studio.marbling.saveUndoSnapshot();
      syncUndoButton();

      if (activeTool === 'brush') {
        const drops = generateSplatterDrops(
          sample.u,
          sample.v,
          oxGall,
          sample.pressure,
          0.06,
          Math.random,
          Boolean(activePigment.isNeft)
        );
        for (const d of drops) {
          studio.marbling.addDrop(
            d.x,
            d.y,
            d.radius,
            activePigment.rgb,
            activePigment.density,
            Boolean(activePigment.isNeft)
          );
        }
        studio.wave.disturb(sample.u, sample.v, 0.04, 0.11);
        studio.addDeskSplatter(sample.u, sample.v, activePigment.hex, oxGall);
        studio.triggerToolFlick();
        audio.playSplatter(oxGall);
      } else if (activeTool === 'vortex') {
        studio.marbling.applyVortex(sample.u, sample.v, 0.11, 0.34);
        studio.wave.disturb(sample.u, sample.v, 0.04, 0.09);
        audio.playLiquidDrag(0.35);
      } else {
        studio.wave.disturb(sample.u, sample.v, 0.025, 0.07);
      }
    },

    onStrokeMove(prev, curr) {
      const dist = Math.hypot(curr.u - prev.u, curr.v - prev.v);
      if (dist > 0.004) strokeMoved = true;

      if (activeTool === 'brush') {
        splatterAccum += dist;
        if (splatterAccum >= 0.055) {
          splatterAccum = 0;
          const drops = generateSplatterDrops(
            curr.u,
            curr.v,
            oxGall * 0.9,
            curr.pressure,
            curr.velocity,
            Math.random,
            Boolean(activePigment.isNeft)
          );
          for (const d of drops) {
            studio.marbling.addDrop(
              d.x,
              d.y,
              d.radius * 0.85,
              activePigment.rgb,
              activePigment.density,
              Boolean(activePigment.isNeft)
            );
          }
          studio.wave.disturb(curr.u, curr.v, 0.032, 0.08);
          studio.addDeskSplatter(curr.u, curr.v, activePigment.hex, oxGall);
          studio.triggerToolFlick();
          audio.playDrop(oxGall);
        }
      } else if (activeTool === 'biz') {
        const width = 0.02 + curr.pressure * 0.014;
        for (const [x0, y0, x1, y1] of subdivideSegment(prev.u, prev.v, curr.u, curr.v, 0.015)) {
          studio.marbling.dragTine(x0, y0, x1, y1, width, 0.88);
        }
        studio.wave.disturb(curr.u, curr.v, 0.024, 0.06);
        audio.playLiquidDrag(curr.velocity);
      } else if (activeTool === 'comb') {
        for (const [x0, y0, x1, y1] of subdivideSegment(prev.u, prev.v, curr.u, curr.v, 0.014)) {
          studio.marbling.dragComb(x0, y0, x1, y1, 19, 0.011, 0.62);
        }
        studio.wave.disturb(curr.u, curr.v, 0.035, 0.05);
        audio.playLiquidDrag(curr.velocity * 1.1);
      } else if (activeTool === 'vortex') {
        const dirSign = curr.u >= prev.u ? 1 : -1;
        studio.marbling.applyVortex(curr.u, curr.v, 0.105, 0.22 * dirSign);
        studio.wave.disturb(curr.u, curr.v, 0.032, 0.06);
        audio.playLiquidDrag(curr.velocity);
      }
    },

    onStrokeEnd() {
      // A stationary tap with the biz places a crisp single droplet (ideal for Hatip / Lale)
      if (activeTool === 'biz' && !strokeMoved && strokeStartSample) {
        const r = computeDropRadius(0.026, oxGall, strokeStartSample.pressure);
        studio.marbling.addDrop(
          strokeStartSample.u,
          strokeStartSample.v,
          r,
          activePigment.rgb,
          activePigment.density,
          Boolean(activePigment.isNeft)
        );
        studio.wave.disturb(strokeStartSample.u, strokeStartSample.v, 0.03, 0.09);
        audio.playDrop(oxGall);
      }
      strokeStartSample = null;
    },

    onOutsideTap(u, v) {
      if (activeTool !== 'brush') return;
      dismissHint();
      studio.addDeskSplatter(u, v, activePigment.hex, oxGall, 7);
      studio.triggerToolFlick();
      audio.playSplatter(oxGall);
    },

    onWaterBowlClick() {
      dismissHint();
      audio.playDishDip(false);
      if (!toolParkedInWater) {
        toolParkedInWater = true;
        studio.waterBowl.parkTool(activeTool, activePigment.hex, Boolean(activePigment.isNeft));
        studio.setPigmentColor('#cfc8bc');
        studio.toolModel.setVisible(false);
      } else {
        toolParkedInWater = false;
        studio.waterBowl.clearParkedTool();
        studio.setPigmentColor(activePigment.hex);
      }
    },

    onLightning() {
      audio.scheduleThunder();
    },

    onWindowRattle() {
      audio.playWindowRattle();
    },
  });

  // Handle WebGL context loss gracefully
  studio.renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    webglError.hidden = false;
    webglError.querySelector('h2')!.textContent = t().gpuLostTitle;
    webglError.querySelector('p')!.textContent = t().gpuLostBody;
  });

  // Seed a welcoming, subtle traditional starter Ebru on initial load
  seedStarterEbru(studio);
  syncUndoButton();

  // Tactile Porcelain Pigment Dishes
  const pigmentTray = new PigmentTray(pigmentContainer, {
    onSelectPigment(pigment, wipedOnRim) {
      if (toolParkedInWater) {
        toolParkedInWater = false;
        studio.waterBowl.clearParkedTool();
      }
      activePigment = pigment;
      studio.setPigmentColor(pigment.hex);
      audio.playDishDip(wipedOnRim);
      // If user dips into a dish while holding Comb/Vortex, switch smoothly back to Brush
      if (activeTool === 'comb' || activeTool === 'vortex') {
        setTool('brush');
      }
    },
  });

  // Tool rack
  const setTool = (tool: ToolId) => {
    if (toolParkedInWater) {
      toolParkedInWater = false;
      studio.waterBowl.clearParkedTool();
    }
    activeTool = tool;
    studio.setActiveTool(tool);
    for (const btn of toolButtons) {
      const isSelected = btn.dataset.tool === tool;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-checked', String(isSelected));
    }
    updateHoverRadius();
  };

  for (const btn of toolButtons) {
    btn.addEventListener('click', () => {
      const t = btn.dataset.tool as ToolId | undefined;
      if (t) setTool(t);
    });
  }

  // Ox-gall (Öd) control
  const formatPercent = (val: number) => (currentLang === 'tr' ? `%${val}` : `${val}%`);
  oxGallSlider.addEventListener('input', () => {
    const val = Number(oxGallSlider.value);
    oxGall = val / 100;
    oxGallValue.textContent = formatPercent(val);
    updateHoverRadius();
  });

  // Paper stock selector
  for (const pill of paperPills) {
    pill.addEventListener('click', () => {
      const p = pill.dataset.paper as PaperType | undefined;
      if (!p) return;
      activePaper = p;
      studio.setPaperType(p);
      for (const other of paperPills) {
        const selected = other === pill;
        other.classList.toggle('is-active', selected);
        other.setAttribute('aria-checked', String(selected));
      }
    });
  }

  // Topbar actions
  btnUndo.addEventListener('click', () => {
    if (studio.marbling.undo()) {
      syncUndoButton();
    }
  });

  btnBattal.addEventListener('click', () => {
    dismissHint();
    studio.marbling.saveUndoSnapshot();
    layTraditionalBattal(studio, Math.floor(Math.random() * 10000));
    audio.playSplatter(0.65);
    syncUndoButton();
  });

  btnSkim.addEventListener('click', () => {
    dismissHint();
    studio.marbling.clear(true);
    studio.wave.disturb(0.5, 0.5, 0.14, 0.28);
    audio.playSkim();
    syncUndoButton();
  });

  btnRain.addEventListener('click', () => {
    const next = !audio.isRainEnabled;
    audio.setRainEnabled(next);
    btnRain.classList.toggle('is-active', next);
    btnRain.setAttribute('aria-pressed', String(next));
  });

  btnSound.addEventListener('click', () => {
    const next = !audio.isEnabled;
    audio.setEnabled(next);
    btnSound.classList.toggle('is-active', next);
    btnSound.setAttribute('aria-pressed', String(next));
  });

  // 3D Paper Lift & Drying Preview
  btnPaperLift.addEventListener('click', () => {
    dismissHint();
    btnPaperLift.disabled = true;
    studio.wave.disturb(0.5, 0.5, 0.12, 0.18);

    studio.triggerPaperLift({
      onPeelStart: () => {
        audio.playPaperPeel();
      },
      onComplete: () => {
        btnPaperLift.disabled = false;
        openPrintPreview();
      },
    });
  });

  const openPrintPreview = () => {
    const pixels = studio.marbling.readPixels();
    composePaperPrintCanvas(pixels, activePaper, printPreviewCanvas);

    currentPrintSaved = false;
    btnSaveGallery.disabled = false;
    btnSaveGallery.textContent = t().saveToGallery;

    // Reset wet-to-dry sheen animation
    printSheen.classList.remove('is-dry');
    const paperFullName = t().papers[activePaper].full;
    printPreviewCanvas.setAttribute('role', 'img');
    printPreviewCanvas.setAttribute('aria-label', paperFullName);
    dryingStatus.textContent = t().dryingInProgress(paperFullName);
    printModal.hidden = false;
    rememberFocusAndEnter(printModal, btnDownloadPng);

    clearTimeout(dryingTimer);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        printSheen.classList.add('is-dry');
      });
    });

    dryingTimer = window.setTimeout(() => {
      dryingStatus.textContent = t().dryingComplete(t().papers[activePaper].full);
    }, 3600);
  };

  const closePrintPreview = () => {
    if (printModal.hidden) return;
    clearTimeout(dryingTimer);
    printModal.hidden = true;
    restoreFocus();
  };

  btnClosePrint.addEventListener('click', closePrintPreview);
  btnContinueTray.addEventListener('click', closePrintPreview);

  btnDownloadPng.addEventListener('click', () => {
    const link = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    link.download = `ebru-${activePaper}-${stamp}.png`;
    link.href = printPreviewCanvas.toDataURL('image/png');
    link.click();
  });

  btnSaveGallery.addEventListener('click', async () => {
    if (currentPrintSaved) return;
    btnSaveGallery.disabled = true;
    try {
      const record: SavedPrint = {
        id: `ebru-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: Date.now(),
        paperType: activePaper,
        dataUrl: printPreviewCanvas.toDataURL('image/png'),
        thumbUrl: createThumbnailDataUrl(printPreviewCanvas),
      };
      await gallery.save(record);
      currentPrintSaved = true;
      btnSaveGallery.textContent = t().savedCheck;
      await refreshGalleryBadge();
    } catch {
      btnSaveGallery.disabled = false;
      btnSaveGallery.textContent = t().saveFailed;
    }
  });

  // Local Studio Gallery
  const refreshGalleryBadge = async () => {
    try {
      const items = await gallery.list();
      galleryBadge.textContent = String(items.length);
      galleryBadge.hidden = items.length === 0;
    } catch {
      galleryBadge.hidden = true;
    }
  };

  const renderGallery = async () => {
    galleryGrid.innerHTML = '';
    const items = await gallery.list().catch(() => [] as SavedPrint[]);
    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'gallery-empty';
      empty.textContent = t().galleryEmpty;
      galleryGrid.appendChild(empty);
      return;
    }

    for (const item of items) {
      const card = document.createElement('div');
      card.className = 'gallery-item';

      const paperName = t().papers[item.paperType]?.full ?? PAPERS[item.paperType]?.name ?? 'Ebru';
      const safeThumb = item.thumbUrl.startsWith('data:image/') ? item.thumbUrl : '';
      const safeData = item.dataUrl.startsWith('data:image/') ? item.dataUrl : '';
      const img = document.createElement('img');
      if (safeThumb) img.src = safeThumb;
      img.alt = paperName;

      const meta = document.createElement('div');
      meta.className = 'gallery-item-meta';
      const dateStr = new Date(item.createdAt).toLocaleDateString(t().dateLocale, {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
      const paperSpan = document.createElement('span');
      paperSpan.textContent = paperName;
      const dateSpan = document.createElement('span');
      dateSpan.textContent = dateStr;
      meta.append(paperSpan, dateSpan);

      const actions = document.createElement('div');
      actions.className = 'gallery-item-actions';

      const dlBtn = document.createElement('button');
      dlBtn.className = 'gallery-mini-btn';
      dlBtn.textContent = t().download;
      dlBtn.addEventListener('click', () => {
        if (!safeData) return;
        const a = document.createElement('a');
        a.download = `${item.id}.png`;
        a.href = safeData;
        a.click();
      });

      const delBtn = document.createElement('button');
      delBtn.className = 'gallery-mini-btn';
      delBtn.textContent = t().delete;
      delBtn.addEventListener('click', async () => {
        await gallery.remove(item.id);
        await refreshGalleryBadge();
        await renderGallery();
      });

      actions.append(dlBtn, delBtn);
      card.append(img, meta, actions);
      galleryGrid.appendChild(card);
    }
  };

  btnGallery.addEventListener('click', async () => {
    galleryModal.hidden = false;
    rememberFocusAndEnter(galleryModal, btnCloseGallery);
    await renderGallery();
  });

  const closeGallery = () => {
    if (galleryModal.hidden) return;
    galleryModal.hidden = true;
    restoreFocus();
  };

  btnCloseGallery.addEventListener('click', closeGallery);

  // Backdrop click to close modals
  printModal.addEventListener('click', (e) => {
    if (e.target === printModal) closePrintPreview();
  });
  galleryModal.addEventListener('click', (e) => {
    if (e.target === galleryModal) closeGallery();
  });

  // Keyboard shortcuts + accessible focus trap inside active modal
  window.addEventListener('keydown', (e) => {
    const activeModal = getActiveModal();
    if (e.key === 'Tab' && activeModal) {
      const focusables = Array.from(
        activeModal.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length > 0) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
      return;
    }

    if (e.key === 'Escape') {
      closePrintPreview();
      closeGallery();
      return;
    }
    if (activeModal) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (studio.marbling.undo()) syncUndoButton();
      return;
    }
    if (e.key === '1') setTool('brush');
    else if (e.key === '2') setTool('biz');
    else if (e.key === '3') setTool('comb');
    else if (e.key === '4') setTool('vortex');
    else if (e.key === '5') pigmentTray.selectByIndex(0);
  });

  // Apply active language across all UI chrome without resetting the bath
  const applyLanguage = (lang: Lang) => {
    currentLang = lang;
    saveLang(lang);
    const s = LOCALES[lang];

    document.documentElement.lang = lang === 'no' ? 'nb' : lang;
    document.title = s.pageTitle;
    brandSub.textContent = s.brandSub;

    btnUndo.title = s.undoTitle;
    btnUndo.setAttribute('aria-label', s.undo);
    btnUndo.querySelector('span')!.textContent = s.undo;

    btnBattal.title = s.battalTitle;
    btnBattal.setAttribute('aria-label', s.battalTitle);
    btnBattal.querySelector('span')!.textContent = s.battal;

    btnSkim.title = s.skimTitle;
    btnSkim.setAttribute('aria-label', s.skimTitle);
    btnSkim.querySelector('span')!.textContent = s.skim;

    btnRain.title = s.rainTitle;
    btnRain.setAttribute('aria-label', s.rainTitle);
    btnRain.querySelector('span')!.textContent = s.rain;

    btnSound.title = s.soundTitle;
    btnSound.setAttribute('aria-label', s.soundTitle);

    btnGallery.title = s.galleryTitle;
    btnGallery.setAttribute('aria-label', s.galleryTitle);
    btnGallery.querySelector('span')!.textContent = s.gallery;

    btnPaperLift.title = s.paperLiftTitle;
    btnPaperLift.querySelector('span')!.textContent = s.paperLift;

    studioHint.textContent = s.studioHint;
    oxGallLabel.textContent = s.oxGall;
    oxGallValue.textContent = formatPercent(Number(oxGallSlider.value));

    for (const pill of paperPills) {
      const p = pill.dataset.paper as PaperType | undefined;
      if (!p) continue;
      pill.textContent = s.papers[p].short;
      pill.title = s.papers[p].full;
    }

    for (const btn of toolButtons) {
      const tool = btn.dataset.tool as ToolId | undefined;
      if (!tool) continue;
      btn.title = s.tools[tool].title;
      btn.querySelector('span')!.textContent = s.tools[tool].label;
    }

    pigmentTray.setLabels(s.pigments, s.dishTitleSuffix);

    printTitle.textContent = s.printTitle;
    btnClosePrint.setAttribute('aria-label', s.close);
    btnContinueTray.textContent = s.backToTray;
    btnSaveGallery.textContent = currentPrintSaved ? s.savedCheck : s.saveToGallery;
    btnDownloadPng.textContent = s.downloadPng;

    galleryTitle.textContent = s.galleryHeading;
    gallerySubtitle.textContent = s.gallerySubtitle;
    btnCloseGallery.setAttribute('aria-label', s.close);

    for (const lb of langButtons) {
      lb.classList.toggle('is-active', lb.dataset.lang === lang);
    }

    if (!galleryModal.hidden) {
      void renderGallery();
    }
  };

  for (const lb of langButtons) {
    lb.addEventListener('click', () => {
      const lang = lb.dataset.lang as Lang | undefined;
      if (lang) applyLanguage(lang);
    });
  }

  applyLanguage(currentLang);
  updateHoverRadius();
  void refreshGalleryBadge();

  window.addEventListener('beforeunload', () => {
    clearTimeout(dryingTimer);
    pigmentTray.dispose();
    audio.dispose();
    studio.dispose();
  });
}

bootstrap();
