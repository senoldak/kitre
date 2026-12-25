import { PIGMENTS, PigmentDef } from '../types';

interface DishRipple {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

interface RimStreak {
  angle: number;
  innerR: number;
  outerR: number;
  alpha: number;
  width: number;
}

interface DishState {
  pigment: PigmentDef;
  button: HTMLButtonElement;
  labelEl: HTMLSpanElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  ripples: DishRipple[];
  streaks: RimStreak[];
  pointerDown: boolean;
}

const DISH_CANVAS_SIZE = 148;
const CENTER = DISH_CANVAS_SIZE / 2;
const OUTER_R = 66;
const WELL_R = 45;

export interface PigmentTrayCallbacks {
  onSelectPigment: (pigment: PigmentDef, wipedOnRim: boolean) => void;
}

/**
 * Interactive lower desk shelf with 6 glazed porcelain pigment dishes.
 * Dipping the brush/stylus into a dish triggers concentric liquid ripples;
 * dragging over the porcelain rim leaves authentic bristle wipe marks (Hanmo style).
 */
export class PigmentTray {
  private readonly dishes: DishState[] = [];
  private activeId: string = PIGMENTS[0].id;
  private rafId = 0;
  private readonly callbacks: PigmentTrayCallbacks;

  constructor(container: HTMLElement, callbacks: PigmentTrayCallbacks) {
    this.callbacks = callbacks;
    container.innerHTML = '';

    for (const pigment of PIGMENTS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dish-btn';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(pigment.id === this.activeId));
      btn.setAttribute('aria-label', `${pigment.name} — ${pigment.subtitle}`);
      btn.title = `${pigment.name} (${pigment.subtitle}) — Batır veya kenarına sıyır`;
      if (pigment.id === this.activeId) {
        btn.classList.add('is-active');
      }

      const canvas = document.createElement('canvas');
      canvas.width = DISH_CANVAS_SIZE;
      canvas.height = DISH_CANVAS_SIZE;
      canvas.className = 'dish-canvas';

      const label = document.createElement('span');
      label.className = 'dish-label';
      label.textContent = pigment.name;

      btn.append(canvas, label);
      container.appendChild(btn);

      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      const state: DishState = {
        pigment,
        button: btn,
        labelEl: label,
        canvas,
        ctx,
        ripples: [],
        streaks: [],
        pointerDown: false,
      };

      this.bindDishEvents(state);
      this.dishes.push(state);
      this.drawDish(state);
    }
  }

  public getActivePigment(): PigmentDef {
    return PIGMENTS.find((p) => p.id === this.activeId) ?? PIGMENTS[0];
  }

  public selectByIndex(index: number): void {
    const dish = this.dishes[index];
    if (!dish) return;
    this.activateDish(dish, CENTER, CENTER, false);
  }

  public setLabels(
    labels: Record<string, { name: string; subtitle: string }>,
    titleSuffix: string
  ): void {
    for (const dish of this.dishes) {
      const entry = labels[dish.pigment.id];
      if (!entry) continue;
      dish.labelEl.textContent = entry.name;
      dish.button.setAttribute('aria-label', `${entry.name} — ${entry.subtitle}`);
      dish.button.title = `${entry.name} (${entry.subtitle}) — ${titleSuffix}`;
    }
  }

  private bindDishEvents(dish: DishState): void {
    const getLocalPos = (e: PointerEvent) => {
      const rect = dish.canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * DISH_CANVAS_SIZE;
      const y = ((e.clientY - rect.top) / rect.height) * DISH_CANVAS_SIZE;
      return { x, y };
    };

    dish.button.addEventListener('pointerdown', (e) => {
      dish.pointerDown = true;
      const { x, y } = getLocalPos(e);
      const dist = Math.hypot(x - CENTER, y - CENTER);
      const onRim = dist > WELL_R * 0.88;
      if (onRim) {
        this.addRimStreak(dish, x, y);
      }
      this.activateDish(dish, x, y, onRim);
    });

    dish.button.addEventListener('pointermove', (e) => {
      if (!dish.pointerDown) return;
      const { x, y } = getLocalPos(e);
      const dist = Math.hypot(x - CENTER, y - CENTER);
      if (dist > WELL_R * 0.85 && dist < OUTER_R) {
        this.addRimStreak(dish, x, y);
        this.drawDish(dish);
      }
    });

    const endDrag = () => {
      dish.pointerDown = false;
    };
    dish.button.addEventListener('pointerup', endDrag);
    dish.button.addEventListener('pointerleave', endDrag);
    dish.button.addEventListener('pointercancel', endDrag);
  }

  private addRimStreak(dish: DishState, x: number, y: number): void {
    const angle = Math.atan2(y - CENTER, x - CENTER);
    // Add 3 fine horsehair bristle streaks radiating across the porcelain rim
    for (let i = -1; i <= 1; i++) {
      dish.streaks.push({
        angle: angle + i * 0.055 + (Math.random() - 0.5) * 0.03,
        innerR: WELL_R - 1,
        outerR: WELL_R + 10 + Math.random() * 9,
        alpha: 0.24 + Math.random() * 0.28,
        width: 1.5 + Math.random() * 2.2,
      });
    }
    if (dish.streaks.length > 70) {
      dish.streaks.splice(0, dish.streaks.length - 70);
    }
  }

  private activateDish(dish: DishState, x: number, y: number, wipedOnRim: boolean): void {
    this.activeId = dish.pigment.id;
    for (const d of this.dishes) {
      const active = d.pigment.id === this.activeId;
      d.button.classList.toggle('is-active', active);
      d.button.setAttribute('aria-checked', String(active));
    }

    // Spawn concentric ripple inside liquid well
    const clampedDist = Math.min(WELL_R * 0.65, Math.hypot(x - CENTER, y - CENTER));
    const ang = Math.atan2(y - CENTER, x - CENTER);
    dish.ripples.push({
      x: CENTER + Math.cos(ang) * clampedDist,
      y: CENTER + Math.sin(ang) * clampedDist,
      radius: 4,
      alpha: 0.72,
    });

    this.ensureAnimating();
    this.callbacks.onSelectPigment(dish.pigment, wipedOnRim);
  }

  private ensureAnimating(): void {
    if (this.rafId !== 0) return;
    const tick = () => {
      let anyActive = false;
      for (const dish of this.dishes) {
        if (dish.ripples.length > 0) {
          for (let i = dish.ripples.length - 1; i >= 0; i--) {
            const r = dish.ripples[i];
            r.radius += 1.25;
            r.alpha *= 0.925;
            if (r.alpha < 0.02 || r.radius > WELL_R * 1.15) {
              dish.ripples.splice(i, 1);
            }
          }
          this.drawDish(dish);
          if (dish.ripples.length > 0) anyActive = true;
        }
      }

      if (anyActive) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = 0;
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private drawDish(dish: DishState): void {
    const { ctx, pigment } = dish;
    ctx.clearRect(0, 0, DISH_CANVAS_SIZE, DISH_CANVAS_SIZE);

    // Soft ceramic contact shadow
    ctx.save();
    ctx.shadowColor = 'rgba(42, 33, 24, 0.24)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 5;
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, OUTER_R, 0, Math.PI * 2);
    ctx.fillStyle = '#f6f3ec';
    ctx.fill();
    ctx.restore();

    // Glazed porcelain outer rim gradient
    const rimGrad = ctx.createLinearGradient(
      CENTER - OUTER_R,
      CENTER - OUTER_R,
      CENTER + OUTER_R,
      CENTER + OUTER_R
    );
    rimGrad.addColorStop(0, '#ffffff');
    rimGrad.addColorStop(0.45, '#f2eee6');
    rimGrad.addColorStop(1, '#d8d0c3');

    ctx.beginPath();
    ctx.arc(CENTER, CENTER, OUTER_R, 0, Math.PI * 2);
    ctx.fillStyle = rimGrad;
    ctx.fill();

    // Subtle recessed porcelain inner bevel
    const innerBevel = ctx.createRadialGradient(
      CENTER + 4,
      CENTER + 5,
      WELL_R * 0.7,
      CENTER,
      CENTER,
      WELL_R + 7
    );
    innerBevel.addColorStop(0, '#c8bfb0');
    innerBevel.addColorStop(0.75, '#e7e1d6');
    innerBevel.addColorStop(1, '#f8f5ef');
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, WELL_R + 5, 0, Math.PI * 2);
    ctx.fillStyle = innerBevel;
    ctx.fill();

    // Persistent bristle wipe marks on the white glazed rim
    if (dish.streaks.length > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(CENTER, CENTER, OUTER_R - 2, 0, Math.PI * 2);
      ctx.clip();

      for (const s of dish.streaks) {
        ctx.strokeStyle = hexWithAlpha(pigment.hex, s.alpha);
        ctx.lineWidth = s.width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(CENTER + Math.cos(s.angle) * s.innerR, CENTER + Math.sin(s.angle) * s.innerR);
        ctx.lineTo(CENTER + Math.cos(s.angle) * s.outerR, CENTER + Math.sin(s.angle) * s.outerR);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Liquid pigment well (clipped)
    ctx.save();
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, WELL_R, 0, Math.PI * 2);
    ctx.clip();

    const wellGrad = ctx.createRadialGradient(
      CENTER - 10,
      CENTER - 12,
      4,
      CENTER,
      CENTER,
      WELL_R
    );
    if (pigment.isNeft) {
      wellGrad.addColorStop(0, '#fdfbf6');
      wellGrad.addColorStop(0.55, '#eee5d2');
      wellGrad.addColorStop(1, '#d2c4aa');
    } else {
      wellGrad.addColorStop(0, lightenHex(pigment.hex, 0.14));
      wellGrad.addColorStop(0.65, pigment.hex);
      wellGrad.addColorStop(1, darkenHex(pigment.hex, 0.28));
    }

    ctx.fillStyle = wellGrad;
    ctx.fillRect(CENTER - WELL_R, CENTER - WELL_R, WELL_R * 2, WELL_R * 2);

    // Expanding liquid dip ripples
    for (const r of dish.ripples) {
      ctx.strokeStyle = pigment.isNeft
        ? `rgba(120, 102, 78, ${r.alpha * 0.45})`
        : `rgba(255, 252, 245, ${r.alpha * 0.55})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Glossy overhead window specular highlight on wet pigment
    const sheen = ctx.createRadialGradient(
      CENTER - 15,
      CENTER - 16,
      2,
      CENTER - 12,
      CENTER - 13,
      26
    );
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.48)');
    sheen.addColorStop(0.55, 'rgba(255, 255, 255, 0.10)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.arc(CENTER - 10, CENTER - 11, 26, 0, Math.PI * 2);
    ctx.fill();

    // Inner meniscus ring shadow
    ctx.strokeStyle = 'rgba(24, 18, 12, 0.22)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, WELL_R - 0.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
  }
}

function hexWithAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

function lightenHex(hex: string, amt: number): string {
  const clean = hex.replace('#', '');
  const r = Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) + 255 * amt));
  const g = Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) + 255 * amt));
  const b = Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) + 255 * amt));
  return `rgb(${r}, ${g}, ${b})`;
}

function darkenHex(hex: string, amt: number): string {
  const clean = hex.replace('#', '');
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - amt)));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - amt)));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - amt)));
  return `rgb(${r}, ${g}, ${b})`;
}
