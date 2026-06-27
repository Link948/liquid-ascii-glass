export type AsciiCharset = "standard" | "blocks" | "dots" | "binary" | "donut" | "photo";
export type AsciiColour = "phosphor" | "amber" | "paper" | "spectrum" | "fire" | "ice" | "neon";
export type AsciiBackground = "black" | "creme";
export type AsciiEngine = "donut" | "matrix";

export interface AsciiDonutState {
  engine: AsciiEngine;
  charset: AsciiCharset;
  colour: AsciiColour;
  bg: AsciiBackground;
  speed: number;
  cell: number;
  contrast: number;
  seed: number;
}

export interface AsciiDonutEngineOptions {
  onStateChange?: (state: AsciiDonutState) => void;
}

interface ColourSpec {
  bg: string;
  ink: [number, number, number];
  paper?: boolean;
  grad?: boolean;
  stops?: [number, number, number][];
}

export const ASCII_CHARSETS: Record<AsciiCharset, string> = {
  standard: " .:-=+*#%@",
  blocks: " .:-=+*#",
  dots: " .,:;oO@",
  binary: " 01",
  donut: " .,-~:;=!*#$@",
  photo: " .'`^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
};

export const ASCII_COLOURS: Record<AsciiColour, ColourSpec> = {
  phosphor: { bg: "#05080a", ink: [57, 255, 122] },
  amber: { bg: "#0a0600", ink: [255, 176, 38] },
  paper: { bg: "#e4e6e0", ink: [18, 40, 24], paper: true },
  spectrum: {
    bg: "#05060a",
    ink: [120, 200, 255],
    grad: true,
    stops: [[60, 8, 90], [40, 60, 220], [20, 210, 200], [120, 230, 40], [255, 210, 20], [255, 70, 40]],
  },
  fire: {
    bg: "#05030a",
    ink: [255, 150, 40],
    grad: true,
    stops: [[6, 2, 8], [120, 12, 6], [210, 40, 6], [255, 120, 16], [255, 210, 70], [255, 255, 235]],
  },
  ice: {
    bg: "#03060c",
    ink: [120, 200, 255],
    grad: true,
    stops: [[2, 4, 12], [10, 30, 90], [20, 90, 200], [40, 170, 235], [150, 225, 250], [245, 252, 255]],
  },
  neon: {
    bg: "#06030a",
    ink: [230, 60, 210],
    grad: true,
    stops: [[10, 4, 14], [210, 30, 190], [150, 30, 210], [40, 140, 235], [40, 232, 228], [156, 247, 46]],
  },
};

export const ASCII_BACKGROUNDS: Record<AsciiBackground, { hex: string; rgb: string }> = {
  black: { hex: "#0a0a0c", rgb: "10,10,12" },
  creme: { hex: "#e8e8e2", rgb: "232,232,226" },
};

const DEFAULT_STATE: AsciiDonutState = {
  engine: "donut",
  charset: "donut",
  colour: "phosphor",
  bg: "black",
  speed: 1,
  cell: 12,
  contrast: 1,
  seed: 0,
};

const CHAR_ASPECT = 0.5;
const TAU = Math.PI * 2;
const ALPHA_STEPS = 6;
const MATRIX_GLYPHS = "0123456789<>=*+-/\\|:;ABCDEFGHKLMNPRSTUXYZabcdefghijklmnopqrstuvwxyz@#$%&";

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function clampInt(value: unknown, min: number, max: number) {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(min, Math.min(max, parsed));
}

function pad(value: number) {
  return value < 10 ? `0${value}` : String(value);
}

function stamp() {
  const date = new Date();
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function gradientLerp(stops: [number, number, number][], value: number) {
  const v = clamp(value, 0, 1);
  const span = stops.length - 1;
  const scaled = v * span;
  let index = Math.floor(scaled);
  if (index >= span) index = span - 1;
  const t = scaled - index;
  const a = stops[index];
  const b = stops[index + 1];
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ] as [number, number, number];
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function copyToClipboard(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textArea = document.createElement("textarea");
  textArea.value = text;
  textArea.setAttribute("readonly", "");
  textArea.style.position = "fixed";
  textArea.style.left = "-9999px";
  document.body.appendChild(textArea);
  textArea.select();
  document.execCommand("copy");
  document.body.removeChild(textArea);
}

export class AsciiDonutEngine {
  private ctx: CanvasRenderingContext2D;
  private stateValue: AsciiDonutState = { ...DEFAULT_STATE };
  private reduceMotion = false;
  private dpr = 1;
  private cw = 6;
  private ch = 12;
  private cols = 0;
  private rows = 0;
  private gridN = 0;
  private viewportWidth = 1;
  private viewportHeight = 1;
  private rectLeft = 0;
  private rectTop = 0;
  private lum = new Float32Array(0);
  private glyph = new Uint32Array(0);
  private zbuf = new Float32Array(0);
  private matrixHead = new Float32Array(0);
  private matrixSpeed = new Float32Array(0);
  private matrixLength = new Int16Array(0);
  private matrixGlyph = new Uint32Array(0);
  private matrixCols = 0;
  private rng = mulberry32(0);
  private atlas = document.createElement("canvas");
  private atlasCtx = this.atlas.getContext("2d");
  private atlasMap: Record<number, number> = {};
  private atlasDirty = true;
  private rafId = 0;
  private lastFrame = 0;
  private simT = 0;
  private hashTimer = 0;
  private pointer = { active: false, x: -1, y: -1, gx: -1, gy: -1 };
  private canvas: HTMLCanvasElement;
  private options: AsciiDonutEngineOptions;

  constructor(canvas: HTMLCanvasElement, options: AsciiDonutEngineOptions = {}) {
    this.canvas = canvas;
    this.options = options;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("ASCII donut requires a 2D canvas context.");
    this.ctx = ctx;
    this.reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.readHash();
    this.resize();
    this.applyStageVars();
    this.options.onStateChange?.(this.state);
    window.addEventListener("hashchange", this.handleHashChange);
    window.addEventListener("pointermove", this.handlePointer, { passive: true });
    window.addEventListener("pointerdown", this.handlePointer, { passive: true });
    window.addEventListener("pointerleave", this.handlePointerLeave);
  }

  get state() {
    return { ...this.stateValue };
  }

  get size() {
    return { cols: this.cols, rows: this.rows };
  }

  start() {
    this.stop();
    this.lastFrame = 0;
    if (this.reduceMotion) {
      this.renderStaticFrame();
      return;
    }
    this.rafId = window.requestAnimationFrame(this.loop);
  }

  stop() {
    if (this.rafId) window.cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  destroy() {
    this.stop();
    window.clearTimeout(this.hashTimer);
    window.removeEventListener("hashchange", this.handleHashChange);
    window.removeEventListener("pointermove", this.handlePointer);
    window.removeEventListener("pointerdown", this.handlePointer);
    window.removeEventListener("pointerleave", this.handlePointerLeave);
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    this.rectLeft = rect.left;
    this.rectTop = rect.top;
    this.viewportWidth = Math.max(1, rect.width || window.innerWidth);
    this.viewportHeight = Math.max(1, rect.height || window.innerHeight);
    this.canvas.width = Math.max(1, Math.floor(this.viewportWidth * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(this.viewportHeight * this.dpr));
    this.ch = this.stateValue.cell;
    this.cw = Math.max(2, Math.round(this.stateValue.cell * CHAR_ASPECT));
    this.cols = Math.max(1, Math.ceil(this.viewportWidth / this.cw));
    this.rows = Math.max(1, Math.ceil(this.viewportHeight / this.ch));
    this.gridN = this.cols * this.rows;
    this.lum = new Float32Array(this.gridN);
    this.glyph = new Uint32Array(this.gridN);
    this.zbuf = new Float32Array(this.gridN);
    this.resetMatrix();
    this.atlasDirty = true;
  }

  setState(partial: Partial<AsciiDonutState>, writeHash = true) {
    const previousCell = this.stateValue.cell;
    const previousCharset = this.stateValue.charset;
    const previousColour = this.stateValue.colour;
    this.stateValue = {
      ...this.stateValue,
      ...partial,
      engine: partial.engine ?? this.stateValue.engine,
      speed: clamp(partial.speed ?? this.stateValue.speed, 0, 2),
      cell: Math.round(clamp(partial.cell ?? this.stateValue.cell, 5, 22)),
      contrast: clamp(partial.contrast ?? this.stateValue.contrast, 0.4, 2.2),
      seed: (partial.seed ?? this.stateValue.seed) | 0,
    };
    if (this.stateValue.engine !== "matrix" && this.stateValue.engine !== "donut") this.stateValue.engine = "donut";
    if (!ASCII_CHARSETS[this.stateValue.charset]) this.stateValue.charset = "donut";
    if (!ASCII_COLOURS[this.stateValue.colour]) this.stateValue.colour = "phosphor";
    if (!ASCII_BACKGROUNDS[this.stateValue.bg]) this.stateValue.bg = "black";
    if (previousCell !== this.stateValue.cell) this.resize();
    if (previousCharset !== this.stateValue.charset || previousColour !== this.stateValue.colour || previousCell !== this.stateValue.cell) {
      this.atlasDirty = true;
    }
    this.applyStageVars();
    this.rng = mulberry32(this.stateValue.seed | 0);
    if (partial.seed !== undefined || partial.engine !== undefined) this.resetMatrix();
    this.options.onStateChange?.(this.state);
    if (writeHash) this.writeHash();
    if (this.reduceMotion) this.renderStaticFrame();
  }

  shuffle() {
    this.simT = 0;
    this.resetMatrix();
    this.setState({ seed: (Math.random() * 0x7fffffff) | 0 });
  }

  async copyText() {
    const text = this.gridToText();
    await copyToClipboard(text);
    return `${this.cols}x${this.rows}`;
  }

  async copyShareLink() {
    this.flushHash();
    await copyToClipboard(window.location.href);
  }

  exportTxt() {
    downloadBlob(new Blob([this.gridToText()], { type: "text/plain" }), this.fileName("txt"));
  }

  exportAnsi() {
    downloadBlob(new Blob([this.gridToAnsi()], { type: "text/plain" }), this.fileName("ans"));
  }

  async exportPng() {
    const blob = await new Promise<Blob | null>((resolve) => this.canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("PNG export failed.");
    downloadBlob(blob, this.fileName("png"));
  }

  private loop = (now: number) => {
    const dt = this.lastFrame ? Math.min(0.05, (now - this.lastFrame) / 1000) : 0.016;
    this.lastFrame = now;
    this.step(dt);
    this.rafId = window.requestAnimationFrame(this.loop);
  };

  private step(dt: number) {
    const tiltX = this.pointer.active ? clamp((this.pointer.x / this.viewportWidth) * 2 - 1, -1, 1) : 0;
    const tiltY = this.pointer.active ? clamp((this.pointer.y / this.viewportHeight) * 2 - 1, -1, 1) : 0;
    if (this.stateValue.engine === "matrix") this.renderMatrix(dt * this.stateValue.speed);
    else this.renderDonut(dt * this.stateValue.speed, tiltX, tiltY);
    this.paint();
  }

  private renderStaticFrame() {
    if (this.stateValue.engine === "matrix") {
      this.resetMatrix();
      this.renderMatrix(0.6);
    } else {
      this.simT = 1.2;
      this.renderDonut(0, 0, 0);
    }
    this.paint();
  }

  private resetMatrix() {
    this.rng = mulberry32(this.stateValue.seed | 0);
    this.matrixCols = this.cols;
    this.matrixHead = new Float32Array(this.cols);
    this.matrixSpeed = new Float32Array(this.cols);
    this.matrixLength = new Int16Array(this.cols);
    this.matrixGlyph = new Uint32Array(this.gridN);
    for (let index = 0; index < this.gridN; index += 1) this.matrixGlyph[index] = this.randomMatrixGlyph();
    for (let column = 0; column < this.cols; column += 1) this.seedMatrixColumn(column, true);
  }

  private seedMatrixColumn(column: number, stagger: boolean) {
    this.matrixHead[column] = stagger ? this.rng() * (this.rows + 12) - 6 : -this.rng() * 6;
    this.matrixSpeed[column] = 8 + this.rng() * 18;
    this.matrixLength[column] = 14 + Math.floor(this.rng() * 26);
  }

  private randomMatrixGlyph() {
    return MATRIX_GLYPHS.charCodeAt(Math.floor(this.rng() * MATRIX_GLYPHS.length));
  }

  private renderMatrix(dt: number) {
    this.lum.fill(0);
    this.glyph.fill(0);
    if (this.matrixCols !== this.cols || this.matrixGlyph.length !== this.gridN) this.resetMatrix();
    for (let column = 0; column < this.cols; column += 1) {
      this.matrixHead[column] += this.matrixSpeed[column] * dt;
      const head = this.matrixHead[column];
      const length = this.matrixLength[column];
      const pointerBoost = this.pointer.active ? Math.max(0, 1 - Math.abs(column - this.pointer.gx) / 7) * 0.45 : 0;
      for (let offset = 0; offset < length; offset += 1) {
        const row = Math.floor(head) - offset;
        if (row < 0 || row >= this.rows) continue;
        const index = row * this.cols + column;
        const value = offset === 0 ? 1 : Math.max(0, 1 - offset / length) * 0.86;
        const lit = Math.min(1, value + pointerBoost);
        if (lit <= this.lum[index]) continue;
        this.lum[index] = lit;
        if (offset === 0 || this.rng() < 0.014) this.matrixGlyph[index] = this.randomMatrixGlyph();
        this.glyph[index] = this.matrixGlyph[index];
      }
      if (head - length > this.rows) this.seedMatrixColumn(column, false);
    }
  }

  private renderDonut(dt: number, tiltX: number, tiltY: number) {
    this.simT += dt;
    this.lum.fill(0);
    this.glyph.fill(0);
    this.zbuf.fill(0);

    const r1 = 1.0;
    const r2 = 2.0;
    const k2 = 5.0;
    const seedPhase = (this.stateValue.seed | 0) * 0.123;
    const a = this.simT * 0.9 + tiltY * 2.4 + seedPhase;
    const b = this.simT * 0.45 + tiltX * 2.4 + seedPhase * 0.5;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    const cosB = Math.cos(b);
    const sinB = Math.sin(b);
    const halfC = this.cols / 2;
    const halfR = this.rows / 2;
    const aspect = CHAR_ASPECT;
    const k1 = Math.min(this.cols, this.rows / aspect) * k2 * 0.3 / (r1 + r2);

    for (let theta = 0; theta < TAU; theta += 0.07) {
      const ct = Math.cos(theta);
      const st = Math.sin(theta);
      for (let phi = 0; phi < TAU; phi += 0.02) {
        const cp = Math.cos(phi);
        const sp = Math.sin(phi);
        const circleX = r2 + r1 * ct;
        const circleY = r1 * st;
        const x = circleX * (cosB * cp + sinA * sinB * sp) - circleY * cosA * sinB;
        const y = circleX * (sinB * cp - sinA * cosB * sp) + circleY * cosA * cosB;
        const z = k2 + cosA * circleX * sp + circleY * sinA;
        const ooz = 1 / z;
        const xp = Math.floor(halfC + k1 * ooz * x);
        const yp = Math.floor(halfR - k1 * aspect * ooz * y);
        if (xp < 0 || xp >= this.cols || yp < 0 || yp >= this.rows) continue;
        const light = cp * ct * sinB - cosA * ct * sp - sinA * st + cosB * (cosA * st - ct * sinA * sp);
        if (light <= 0) continue;
        const index = yp * this.cols + xp;
        if (ooz > this.zbuf[index]) {
          this.zbuf[index] = ooz;
          this.lum[index] = clamp(light * 0.707, 0, 1);
        }
      }
    }
  }

  private paint() {
    const bg = ASCII_BACKGROUNDS[this.stateValue.bg] || ASCII_BACKGROUNDS.black;
    const colour = ASCII_COLOURS[this.stateValue.colour] || ASCII_COLOURS.phosphor;
    const ramp = this.rampString();
    const rampLength = ramp.length;
    const tileW = Math.max(1, Math.ceil(this.cw * this.dpr));
    const tileH = Math.max(1, Math.ceil(this.ch * this.dpr));

    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.fillStyle = bg.hex;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    if (colour.grad && colour.stops) {
      this.paintGradientGlyphs(ramp, rampLength, tileW, tileH, colour.stops);
      return;
    }

    if (this.atlasDirty) this.buildAtlas();
    let previousAlpha = -1;
    let index = 0;
    for (let y = 0; y < this.rows; y += 1) {
      const py = Math.round(y * tileH);
      for (let x = 0; x < this.cols; x += 1, index += 1) {
        const draw = this.cellGlyph(index, ramp, rampLength);
        if (!draw) continue;
        const alphaStep = clamp(Math.round(draw.value * ALPHA_STEPS), 1, ALPHA_STEPS);
        const alpha = alphaStep / ALPHA_STEPS;
        if (alpha !== previousAlpha) {
          this.ctx.globalAlpha = alpha;
          previousAlpha = alpha;
        }
        const tile = this.atlasMap[draw.codePoint];
        if (tile === undefined) continue;
        this.ctx.drawImage(this.atlas, tile * tileW, 0, tileW, tileH, Math.round(x * tileW), py, tileW, tileH);
      }
    }
    this.ctx.globalAlpha = 1;
  }

  private paintGradientGlyphs(ramp: string, rampLength: number, tileW: number, tileH: number, stops: [number, number, number][]) {
    this.ctx.textBaseline = "middle";
    this.ctx.textAlign = "center";
    this.ctx.font = `700 ${Math.round(this.ch * this.dpr * 0.96)}px ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace`;
    this.ctx.globalAlpha = 1;
    let previousFill = "";
    let index = 0;
    const halfW = tileW / 2;
    const halfH = tileH / 2 + tileH * 0.02;
    for (let y = 0; y < this.rows; y += 1) {
      const cy = y * tileH + halfH;
      for (let x = 0; x < this.cols; x += 1, index += 1) {
        const draw = this.cellGlyph(index, ramp, rampLength);
        if (!draw) continue;
        const rgb = gradientLerp(stops, draw.value);
        const fill = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
        if (fill !== previousFill) {
          this.ctx.fillStyle = fill;
          previousFill = fill;
        }
        this.ctx.fillText(String.fromCharCode(draw.codePoint), x * tileW + halfW, cy);
      }
    }
  }

  private cellGlyph(index: number, ramp: string, rampLength: number) {
    let value = this.lum[index];
    if (value <= 0.001) return null;
    if (this.stateValue.contrast !== 1) value = Math.pow(value, 1 / this.stateValue.contrast);
    if (value <= 0.004) return null;
    let codePoint = this.glyph[index];
    if (!codePoint) {
      let rampIndex = Math.floor(value * (rampLength - 1) + 0.5);
      rampIndex = clamp(rampIndex, 1, rampLength - 1);
      codePoint = ramp.charCodeAt(rampIndex);
    }
    if (codePoint === 32) return null;
    return { codePoint, value };
  }

  private buildAtlas() {
    if (!this.atlasCtx) return;
    const ramp = this.rampString();
    const colour = ASCII_COLOURS[this.stateValue.colour] || ASCII_COLOURS.phosphor;
    const codes: number[] = [];
    const seen = new Set<number>();
    for (let index = 0; index < ramp.length; index += 1) {
      const code = ramp.charCodeAt(index);
      if (code === 32 || seen.has(code)) continue;
      seen.add(code);
      codes.push(code);
    }
    if (this.stateValue.engine === "matrix") {
      for (let index = 0; index < MATRIX_GLYPHS.length; index += 1) {
        const code = MATRIX_GLYPHS.charCodeAt(index);
        if (code === 32 || seen.has(code)) continue;
        seen.add(code);
        codes.push(code);
      }
    }
    const tileW = Math.max(1, Math.ceil(this.cw * this.dpr));
    const tileH = Math.max(1, Math.ceil(this.ch * this.dpr));
    this.atlas.width = Math.max(1, tileW * codes.length);
    this.atlas.height = tileH;
    this.atlasMap = {};
    this.atlasCtx.setTransform(1, 0, 0, 1, 0, 0);
    this.atlasCtx.clearRect(0, 0, this.atlas.width, this.atlas.height);
    this.atlasCtx.font = `700 ${Math.round(this.ch * this.dpr * 0.96)}px ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace`;
    this.atlasCtx.textBaseline = "middle";
    this.atlasCtx.textAlign = "center";
    this.atlasCtx.fillStyle = `rgb(${colour.ink[0]},${colour.ink[1]},${colour.ink[2]})`;
    codes.forEach((code, index) => {
      this.atlasMap[code] = index;
      this.atlasCtx?.fillText(String.fromCharCode(code), index * tileW + tileW / 2, tileH / 2 + tileH * 0.02);
    });
    this.atlasDirty = false;
  }

  private gridToText() {
    const ramp = this.rampString();
    const out: string[] = [];
    for (let y = 0; y < this.rows; y += 1) {
      let line = "";
      for (let x = 0; x < this.cols; x += 1) {
        const index = y * this.cols + x;
        const cp = this.glyph[index];
        if (cp) {
          line += String.fromCharCode(cp);
          continue;
        }
        let rampIndex = Math.floor(clamp(this.lum[index], 0, 1) * ramp.length);
        rampIndex = clamp(rampIndex, 0, ramp.length - 1);
        line += ramp.charAt(rampIndex);
      }
      out.push(line.replace(/\s+$/, ""));
    }
    return out.join("\n");
  }

  private gridToAnsi() {
    const ramp = this.rampString();
    const colour = ASCII_COLOURS[this.stateValue.colour] || ASCII_COLOURS.phosphor;
    let out = "";
    for (let y = 0; y < this.rows; y += 1) {
      let line = "";
      for (let x = 0; x < this.cols; x += 1) {
        const index = y * this.cols + x;
        const value = clamp(this.lum[index], 0, 1);
        let rampIndex = Math.floor(value * ramp.length);
        rampIndex = clamp(rampIndex, 0, ramp.length - 1);
        const chr = ramp.charAt(rampIndex);
        const rgb = colour.grad && colour.stops
          ? gradientLerp(colour.stops, value)
          : colour.ink.map((component) => Math.round(component * (0.35 + 0.65 * value))) as [number, number, number];
        line += `\x1b[38;2;${rgb[0]};${rgb[1]};${rgb[2]}m${chr}`;
      }
      out += `${line}\x1b[0m\n`;
    }
    return `${out}\x1b[0m`;
  }

  private readHash() {
    const hash = (window.location.hash || "").replace(/^#/, "");
    const next = { ...DEFAULT_STATE };
    if (hash) {
      hash.split("&").forEach((part) => {
        const [key, raw] = part.split("=");
        const value = raw ?? "";
        if (key === "e" && (value === "donut" || value === "matrix")) next.engine = value;
        else if (key === "c" && value in ASCII_CHARSETS) next.charset = value as AsciiCharset;
        else if (key === "k" && value in ASCII_COLOURS) next.colour = value as AsciiColour;
        else if (key === "bg" && value in ASCII_BACKGROUNDS) next.bg = value as AsciiBackground;
        else if (key === "sp") {
          const parsed = clampInt(value, 0, 200);
          if (parsed !== null) next.speed = parsed / 100;
        } else if (key === "ce") {
          const parsed = clampInt(value, 5, 22);
          if (parsed !== null) next.cell = parsed;
        } else if (key === "ct") {
          const parsed = clampInt(value, 40, 220);
          if (parsed !== null) next.contrast = parsed / 100;
        } else if (key === "sd") {
          const parsed = Number.parseInt(value, 10);
          if (Number.isFinite(parsed)) next.seed = parsed | 0;
        }
      });
    }
    this.stateValue = next;
  }

  private buildHash() {
    const speed = Math.round(this.stateValue.speed * 100);
    const contrast = Math.round(this.stateValue.contrast * 100);
    const out = [];
    if (this.stateValue.engine !== DEFAULT_STATE.engine) out.push(`e=${this.stateValue.engine}`);
    out.push(`c=${this.stateValue.charset}`);
    if (this.stateValue.colour !== DEFAULT_STATE.colour) out.push(`k=${this.stateValue.colour}`);
    if (this.stateValue.bg !== DEFAULT_STATE.bg) out.push(`bg=${this.stateValue.bg}`);
    if (speed !== DEFAULT_STATE.speed * 100) out.push(`sp=${speed}`);
    if (this.stateValue.cell !== DEFAULT_STATE.cell) out.push(`ce=${this.stateValue.cell}`);
    if (contrast !== DEFAULT_STATE.contrast * 100) out.push(`ct=${contrast}`);
    if ((this.stateValue.seed | 0) !== DEFAULT_STATE.seed) out.push(`sd=${this.stateValue.seed | 0}`);
    return `#${out.join("&")}`;
  }

  private writeHash() {
    window.clearTimeout(this.hashTimer);
    this.hashTimer = window.setTimeout(() => this.flushHash(), 120);
  }

  private flushHash() {
    const hash = this.buildHash();
    if (window.location.hash !== hash) history.replaceState(null, "", hash);
  }

  private handleHashChange = () => {
    this.readHash();
    this.resize();
    this.atlasDirty = true;
    this.applyStageVars();
    this.options.onStateChange?.(this.state);
    this.start();
  };

  private handlePointer = (event: PointerEvent) => {
    const x = event.clientX - this.rectLeft;
    const y = event.clientY - this.rectTop;
    if (x < 0 || y < 0 || x >= this.viewportWidth || y >= this.viewportHeight) {
      this.pointer.active = false;
      return;
    }
    this.pointer.active = true;
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.gx = Math.floor(x / this.cw);
    this.pointer.gy = Math.floor(y / this.ch);
    if (this.reduceMotion) this.renderStaticFrame();
  };

  private handlePointerLeave = () => {
    this.pointer.active = false;
  };

  private applyStageVars() {
    const colour = ASCII_COLOURS[this.stateValue.colour] || ASCII_COLOURS.phosphor;
    const bg = ASCII_BACKGROUNDS[this.stateValue.bg] || ASCII_BACKGROUNDS.black;
    document.documentElement.style.setProperty("--ascii-ink", `rgb(${colour.ink[0]}, ${colour.ink[1]}, ${colour.ink[2]})`);
    document.documentElement.style.setProperty("--ascii-stage-bg", bg.hex);
    document.documentElement.style.setProperty("--ascii-stage-rgb", bg.rgb);
    document.documentElement.dataset.asciiPaper = colour.paper ? "true" : "false";
  }

  private rampString() {
    return ASCII_CHARSETS[this.stateValue.charset] || ASCII_CHARSETS.donut;
  }

  private fileName(extension: string) {
    return `liquid-ascii-donut-${this.stateValue.colour}-${stamp()}.${extension}`;
  }
}
