import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, ViewChild
} from '@angular/core';

const STORAGE_KEY = 'roulette.options';
// Clave anterior: se lee una vez para no perder las opciones guardadas
const LEGACY_STORAGE_KEY = 'ruleta.opciones';
const MAX_OPTIONS = 24;
const MAX_LABEL = 28;

/** "pizza con piña" -> "Pizza con piña": solo la primera letra, porque no siempre son nombres */
const capitalizeFirst = (text: string): string =>
  text.charAt(0).toLocaleUpperCase('es') + text.slice(1);

/** Colores de la paleta, en orden, con el color de texto que contrasta con cada uno */
const SEGMENT_COLORS: Array<{ fill: string; text: string }> = [
  { fill: '#0b5c5c', text: '#fffaaa' }, // teal
  { fill: '#f8b26a', text: '#1c1230' }, // peach
  { fill: '#8a2c4a', text: '#fffaaa' }, // wine
  { fill: '#e15b64', text: '#1c1230' }, // coral
  { fill: '#fffdf0', text: '#1c1230' }  // cream
];

@Component({
  selector: 'app-roulette',
  templateUrl: './roulette.component.html',
  styleUrls: ['./roulette.component.css'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager
})
export class RouletteComponent implements AfterViewInit, OnDestroy {
  @ViewChild('wheel') wheelRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('newOptionInput') newOptionRef?: ElementRef<HTMLInputElement>;

  options: string[] = this.loadOptions();
  newOption = '';
  inputError = '';

  rotation = 0;          // grados acumulados (siempre crece, para que gire hacia adelante)
  spinning = false;
  spinMs = 5200;
  winner: string | null = null;
  removeWinner = false;

  private spinTimer?: ReturnType<typeof setTimeout>;
  private resizeObserver?: ResizeObserver;
  private readonly reducedMotion =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  readonly maxOptions = MAX_OPTIONS;
  readonly maxLabel = MAX_LABEL;

  ngAfterViewInit(): void {
    this.draw();
    // Redibuja con la resolución correcta si cambia el tamaño (girar el teléfono, etc.)
    const canvas = this.wheelRef?.nativeElement;
    if (canvas && typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.draw());
      this.resizeObserver.observe(canvas);
    }
  }

  ngOnDestroy(): void {
    clearTimeout(this.spinTimer);
    this.resizeObserver?.disconnect();
  }

  get canSpin(): boolean {
    return !this.spinning && this.options.length >= 2;
  }

  // =========================
  // OPCIONES
  // =========================
  addOption(): void {
    const label = capitalizeFirst(this.newOption.trim().replace(/\s+/g, ' '));
    if (!label) {
      return;
    }
    if (this.options.length >= MAX_OPTIONS) {
      this.inputError = `Máximo ${MAX_OPTIONS} opciones.`;
      return;
    }
    if (this.options.some(o => o.toLowerCase() === label.toLowerCase())) {
      this.inputError = 'Esa opción ya está en la ruleta.';
      return;
    }
    this.options = [...this.options, label.slice(0, MAX_LABEL)];
    this.newOption = '';
    this.inputError = '';
    this.afterOptionsChange();
    this.newOptionRef?.nativeElement.focus();
  }

  removeOption(index: number): void {
    if (this.spinning) {
      return;
    }
    this.options = this.options.filter((_, i) => i !== index);
    this.afterOptionsChange();
  }

  clearOptions(): void {
    if (this.spinning) {
      return;
    }
    this.options = [];
    this.afterOptionsChange();
  }

  onInputChange(): void {
    this.inputError = '';
  }

  segmentColor(index: number): string {
    return this.colorFor(index, this.options.length).fill;
  }

  // =========================
  // GIRO
  // =========================
  spin(): void {
    if (!this.canSpin) {
      return;
    }
    const count = this.options.length;
    const seg = 360 / count;
    const winnerIndex = Math.floor(Math.random() * count);

    // Ángulo del centro del segmento ganador (medido desde arriba, en sentido horario),
    // con un poco de variación para que no caiga siempre en el centro exacto.
    const jitter = (Math.random() - 0.5) * seg * 0.7;
    const target = winnerIndex * seg + seg / 2 + jitter;

    // Con la rueda rotada R grados, bajo el puntero queda el ángulo (360 - R).
    const current = ((this.rotation % 360) + 360) % 360;
    const delta = ((360 - target) - current + 720) % 360;
    const turns = this.reducedMotion ? 1 : 6 + Math.floor(Math.random() * 3);

    this.spinMs = this.reducedMotion ? 600 : 4800 + Math.floor(Math.random() * 900);
    this.winner = null;
    this.spinning = true;
    this.rotation += turns * 360 + delta;

    clearTimeout(this.spinTimer);
    this.spinTimer = setTimeout(() => this.finishSpin(winnerIndex), this.spinMs + 50);
  }

  dismissWinner(): void {
    this.winner = null;
  }

  private finishSpin(winnerIndex: number): void {
    this.spinning = false;
    this.winner = this.options[winnerIndex];
  }

  /** "Quitar al ganador" se aplica al cerrar el resultado, para que se vea dónde cayó */
  acceptWinner(): void {
    if (this.removeWinner && this.winner) {
      const name = this.winner;
      this.options = this.options.filter(o => o !== name);
      this.afterOptionsChange();
    }
    this.winner = null;
  }

  // =========================
  // DIBUJO
  // =========================
  private afterOptionsChange(): void {
    this.saveOptions();
    this.draw();
  }

  private colorFor(index: number, count: number): { fill: string; text: string } {
    // Si el último color coincide con el primero, los dos segmentos vecinos se verían pegados
    let i = index % SEGMENT_COLORS.length;
    if (index === count - 1 && count > 1 && i === 0) {
      i = 1;
    }
    return SEGMENT_COLORS[i];
  }

  private draw(): void {
    const canvas = this.wheelRef?.nativeElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) {
      return;
    }
    const cssSize = canvas.clientWidth || 360;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const px = Math.round(cssSize * dpr);
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width = px;
      canvas.height = px;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssSize, cssSize);

    const c = cssSize / 2;
    const r = c - 3;
    const count = this.options.length;
    const ink = '#1c1230';

    if (count === 0) {
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.fillStyle = '#fffdf0';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = ink;
      ctx.stroke();
      return;
    }

    const seg = (Math.PI * 2) / count;
    const start = -Math.PI / 2; // el segmento 0 empieza arriba, justo bajo el puntero
    const fontSize = Math.max(11, Math.min(22, cssSize / (count > 12 ? 26 : 19)));

    for (let i = 0; i < count; i++) {
      const a0 = start + i * seg;
      const a1 = a0 + seg;
      const { fill, text } = this.colorFor(i, count);

      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.arc(c, c, r, a0, a1);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = ink;
      ctx.stroke();

      // Texto a lo largo del radio, pegado al borde exterior
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate(a0 + seg / 2);
      ctx.fillStyle = text;
      ctx.font = `600 ${fontSize}px Outfit, system-ui, sans-serif`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const maxWidth = r * 0.68;
      ctx.fillText(this.fitText(ctx, this.options[i], maxWidth), r - 14, 0);
      ctx.restore();
    }

    // Aro exterior
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = ink;
    ctx.stroke();
  }

  private fitText(ctx: CanvasRenderingContext2D, label: string, maxWidth: number): string {
    if (ctx.measureText(label).width <= maxWidth) {
      return label;
    }
    let s = label;
    while (s.length > 1 && ctx.measureText(s + '…').width > maxWidth) {
      s = s.slice(0, -1);
    }
    return s.trimEnd() + '…';
  }

  // =========================
  // PERSISTENCIA LOCAL
  // =========================
  private loadOptions(): string[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed) && parsed.every(o => typeof o === 'string')) {
        return parsed.slice(0, MAX_OPTIONS);
      }
    } catch {
      // localStorage bloqueado o JSON inválido: empezamos vacía
    }
    return [];
  }

  private saveOptions(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.options));
    } catch {
      // Sin persistencia, la ruleta sigue funcionando
    }
  }
}
