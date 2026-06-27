import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Copy,
  Download,
  Gauge,
  Languages,
  Moon,
  Palette,
  RefreshCw,
  Share2,
  Shuffle,
  SlidersHorizontal,
  Sun,
  Terminal,
} from "lucide-react";
import {
  LiquidGlassButton,
  LiquidGlassCard,
  LiquidGlassCheckbox,
  LiquidGlassDropdownMenu,
  LiquidGlassIconButton,
  LiquidGlassInput,
  LiquidGlassSlider,
  liquidGlassPresets,
  type LiquidGlassBackgroundSource,
  type LiquidGlassSettings,
  type LiquidGlassVariant,
} from "./liquid-glass";
import "./liquid-glass/styles.css";
import {
  ASCII_BACKGROUNDS,
  ASCII_CHARSETS,
  ASCII_COLOURS,
  AsciiDonutEngine,
  type AsciiCharset,
  type AsciiColour,
  type AsciiDonutState,
  type AsciiEngine,
} from "./asciiDonutEngine";
import "./App.css";

const FALLBACK_BACKGROUND =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='2' height='2'%3E%3Crect width='2' height='2' fill='%230a0a0c'/%3E%3C/svg%3E";

type Language = "zh" | "en";
type ThemeMode = "dark" | "light";
type GlassControlKey =
  | "blur"
  | "refraction"
  | "chromaticAberration"
  | "distortion"
  | "edgeHighlight"
  | "specular"
  | "fresnel"
  | "radius";

type GlassControlValues = Pick<LiquidGlassSettings, GlassControlKey>;

interface GlassControlSpec {
  key: GlassControlKey;
  min: number;
  max: number;
  step: number;
  precision: number;
}

const GLASS_CONTROL_SPECS: GlassControlSpec[] = [
  { key: "blur", min: 0, max: 1.2, step: 0.01, precision: 2 },
  { key: "refraction", min: 0, max: 1.4, step: 0.01, precision: 2 },
  { key: "chromaticAberration", min: 0, max: 0.22, step: 0.001, precision: 3 },
  { key: "distortion", min: 0, max: 0.06, step: 0.001, precision: 3 },
  { key: "edgeHighlight", min: 0, max: 0.2, step: 0.01, precision: 2 },
  { key: "specular", min: 0, max: 0.24, step: 0.01, precision: 2 },
  { key: "fresnel", min: 0, max: 1.4, step: 0.01, precision: 2 },
  { key: "radius", min: 6, max: 36, step: 1, precision: 0 },
];

const UI_TEXT = {
  zh: {
    brandSubtitle: "一切皆字符",
    aria: {
      controls: "控制面板",
      display: "ASCII 艺术显示区",
      quick: "快速设置",
      language: "语言切换",
      theme: "明暗切换",
      shuffle: "随机种子",
      reset: "重置玻璃参数",
    },
    toolbar: {
      zh: "中",
      en: "EN",
      dark: "暗黑",
      day: "白天",
    },
    status: {
      ready: "matrix/photo ASCII 舞台已就绪",
      copied: (size: string) => `已复制 ${size}`,
      copiedFrame: "已复制当前画面",
      shared: "分享链接已复制",
      png: "PNG 已导出",
      txt: "TXT 已导出",
      ansi: "ANSI 已导出",
      shuffled: "种子已随机",
      seed: (value: number) => `种子 ${value}`,
      day: "已切换到白天模式",
      dark: "已切换到暗黑模式",
      reset: "玻璃参数已重置",
    },
    panels: {
      ascii: "ASCII 输出",
      glass: "Glass physics",
      material: "材质",
      export: "导出",
    },
    controls: {
      speed: "速度",
      cell: "单元",
      contrast: "对比度",
      engine: "引擎",
      charset: "字符集",
      colour: "颜色",
      stage: "舞台",
      variant: "Glass variant",
      scanlines: "CRT 扫描线",
      blackStage: "黑色舞台",
      blackStageDescription: "右侧仍然保持纯 ASCII 显示。",
      seed: "种子",
    },
    glassLabels: {
      blur: "Blur",
      refraction: "Refraction",
      chromaticAberration: "Chromatic",
      distortion: "Distortion",
      edgeHighlight: "Edge light",
      specular: "Specular",
      fresnel: "Fresnel",
      radius: "Radius",
    },
    options: {
      matrix: "字符雨显示场",
      donut: "旋转环面投影",
      photo: "高密度明暗字符",
      glyphLevels: (count: number) => `${count} 级字符`,
      gradient: "渐变墨色",
      paper: "纸面终端",
      single: "单色荧光",
      black: "CRT 黑场",
      creme: "柔和白天舞台",
      clear: "Clear",
      clearDescription: "透明、强折射的玻璃",
      frosted: "Frosted",
      frostedDescription: "柔和磨砂玻璃",
      dark: "Dark",
      darkDescription: "参考站默认暗色玻璃",
      prism: "Prism",
      prismDescription: "高色散棱镜边缘",
      dome: "Dome",
      domeDescription: "更深的凸镜形变",
    },
    exports: {
      copy: "复制",
      share: "分享",
    },
  },
  en: {
    brandSubtitle: "everything is characters",
    aria: {
      controls: "Controls",
      display: "ASCII art display",
      quick: "Quick settings",
      language: "Language switch",
      theme: "Theme switch",
      shuffle: "Shuffle seed",
      reset: "Reset glass settings",
    },
    toolbar: {
      zh: "中",
      en: "EN",
      dark: "Dark",
      day: "Day",
    },
    status: {
      ready: "matrix/photo ASCII stage ready",
      copied: (size: string) => `copied ${size}`,
      copiedFrame: "copied current frame",
      shared: "share link copied",
      png: "png exported",
      txt: "txt exported",
      ansi: "ansi exported",
      shuffled: "seed shuffled",
      seed: (value: number) => `seed ${value}`,
      day: "day mode enabled",
      dark: "dark mode enabled",
      reset: "glass settings reset",
    },
    panels: {
      ascii: "ASCII output",
      glass: "Glass physics",
      material: "Material",
      export: "Export",
    },
    controls: {
      speed: "Speed",
      cell: "Cell",
      contrast: "Contrast",
      engine: "Engine",
      charset: "Charset",
      colour: "Colour",
      stage: "Stage",
      variant: "Glass variant",
      scanlines: "CRT scanlines",
      blackStage: "Black stage",
      blackStageDescription: "The right side stays pure ASCII display.",
      seed: "Seed",
    },
    glassLabels: {
      blur: "Blur",
      refraction: "Refraction",
      chromaticAberration: "Chromatic",
      distortion: "Distortion",
      edgeHighlight: "Edge light",
      specular: "Specular",
      fresnel: "Fresnel",
      radius: "Radius",
    },
    options: {
      matrix: "Falling character field",
      donut: "Rotating torus projection",
      photo: "Dense tonal ramp",
      glyphLevels: (count: number) => `${count} glyph levels`,
      gradient: "Gradient ink",
      paper: "Paper terminal",
      single: "Single phosphor ink",
      black: "CRT void",
      creme: "Soft day stage",
      clear: "Clear",
      clearDescription: "Transparent refractive glass",
      frosted: "Frosted",
      frostedDescription: "Soft blurred material",
      dark: "Dark",
      darkDescription: "Reference-site default glass",
      prism: "Prism",
      prismDescription: "Chromatic prism edges",
      dome: "Dome",
      domeDescription: "Deeper convex distortion",
    },
    exports: {
      copy: "Copy",
      share: "Share",
    },
  },
} as const;

const initialAsciiState: AsciiDonutState = {
  engine: "matrix",
  charset: "photo",
  colour: "phosphor",
  bg: "black",
  speed: 1,
  cell: 22,
  contrast: 0.76,
  seed: 0,
};

function getInitialLanguage(): Language {
  const stored = window.localStorage.getItem("liquid-ascii-language");
  return stored === "en" || stored === "zh" ? stored : "zh";
}

function getInitialTheme(): ThemeMode {
  const stored = window.localStorage.getItem("liquid-ascii-theme");
  return stored === "light" || stored === "dark" ? stored : "light";
}

function pickGlassControls(variant: LiquidGlassVariant): GlassControlValues {
  const preset = liquidGlassPresets[variant];
  return {
    blur: preset.blur,
    refraction: preset.refraction,
    chromaticAberration: preset.chromaticAberration,
    distortion: preset.distortion,
    edgeHighlight: preset.edgeHighlight,
    specular: preset.specular,
    fresnel: preset.fresnel,
    radius: preset.radius,
  };
}

function formatControlValue(value: number, precision: number) {
  return precision === 0 ? String(Math.round(value)) : value.toFixed(precision);
}

interface SelectOption {
  id: string;
  label: string;
  description?: string;
}

function SelectControl({
  label,
  value,
  options,
  onValueChange,
  backgroundImage,
  variant,
  settings,
}: {
  label: ReactNode;
  value: string;
  options: SelectOption[];
  onValueChange: (value: string) => void;
  backgroundImage: LiquidGlassBackgroundSource;
  variant: LiquidGlassVariant;
  settings: Partial<LiquidGlassSettings>;
}) {
  return (
    <LiquidGlassDropdownMenu
      backgroundImage={backgroundImage}
      className="select-field"
      items={options}
      label={label}
      value={value}
      onValueChange={onValueChange}
      placeholder=""
      variant={variant}
      settings={settings}
      aria-label={typeof label === "string" ? label : "Liquid glass select"}
    />
  );
}

function LiquidActionButton({
  active = false,
  backgroundImage,
  children,
  className = "",
  label,
  onClick,
  settings,
  variant,
}: {
  active?: boolean;
  backgroundImage: LiquidGlassBackgroundSource;
  children: ReactNode;
  className?: string;
  label: string;
  onClick: () => void;
  settings: Partial<LiquidGlassSettings>;
  variant: LiquidGlassVariant;
}) {
  return (
    <LiquidGlassIconButton
      active={active}
      backgroundImage={backgroundImage}
      className={`liquid-action ${className}`}
      onActiveChange={onClick}
      shape="capsule"
      size="compact"
      variant={variant}
      settings={settings}
      aria-label={label}
    >
      {children}
    </LiquidGlassIconButton>
  );
}

function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<AsciiDonutEngine | null>(null);
  const [language, setLanguage] = useState<Language>(getInitialLanguage);
  const [themeMode, setThemeMode] = useState<ThemeMode>(getInitialTheme);
  const initialThemeRef = useRef(themeMode);
  const [asciiState, setAsciiState] = useState<AsciiDonutState>(initialAsciiState);
  const [backgroundSource, setBackgroundSource] = useState<LiquidGlassBackgroundSource>(FALLBACK_BACKGROUND);
  const [glassVariant, setGlassVariant] = useState<LiquidGlassVariant>(() => (getInitialTheme() === "light" ? "clear" : "dark"));
  const [glassControls, setGlassControls] = useState<GlassControlValues>(() => pickGlassControls(getInitialTheme() === "light" ? "clear" : "dark"));
  const [scanlines, setScanlines] = useState(true);
  const [seedDraft, setSeedDraft] = useState("0");
  const [status, setStatus] = useState<string>(() => UI_TEXT[getInitialLanguage()].status.ready);
  const t = UI_TEXT[language];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setAttribute("data-liquid-glass-background", "");
    const engine = new AsciiDonutEngine(canvas, {
      onStateChange: (state) => {
        setAsciiState(state);
        setSeedDraft(String(state.seed));
      },
    });
    engineRef.current = engine;
    setBackgroundSource(canvas);
    const hash = (window.location.hash || "").replace(/^#/, "");
    const hashParams = new URLSearchParams(hash);
    const initialEngineState: Partial<AsciiDonutState> = {};
    if (!hash) {
      Object.assign(initialEngineState, { engine: "matrix", charset: "photo", cell: 22, contrast: 0.76 });
    }
    if (initialThemeRef.current === "light") {
      if (!hashParams.has("bg")) initialEngineState.bg = "creme";
      if (!hashParams.has("k")) initialEngineState.colour = "paper";
    }
    if (Object.keys(initialEngineState).length) engine.setState(initialEngineState, false);
    engine.start();

    let resizeTimer = 0;
    const resize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        engine.resize();
        engine.start();
      }, 120);
    };
    window.addEventListener("resize", resize);
    return () => {
      window.clearTimeout(resizeTimer);
      window.removeEventListener("resize", resize);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    window.localStorage.setItem("liquid-ascii-language", language);
    setStatus(UI_TEXT[language].status.ready);
  }, [language]);

  useEffect(() => {
    window.localStorage.setItem("liquid-ascii-theme", themeMode);
    document.documentElement.dataset.liquidAsciiTheme = themeMode;
    document.documentElement.style.colorScheme = themeMode === "light" ? "light" : "dark";
  }, [themeMode]);

  const glassSettings = useMemo<Partial<LiquidGlassSettings>>(() => {
    const preset = liquidGlassPresets[glassVariant];
    return {
      ...preset,
      ...glassControls,
      brightness: themeMode === "light" ? Math.max(preset.brightness, 0.03) : preset.brightness,
      saturation: themeMode === "light" ? Math.min(preset.saturation, 0.02) : preset.saturation,
      darkTint: themeMode === "light" ? Math.min(preset.darkTint, 0.08) : preset.darkTint,
      tintStrength: themeMode === "light" ? Math.max(preset.tintStrength, 0.16) : preset.tintStrength,
      tintColor: themeMode === "light" ? [1.02, 1, 0.92] : preset.tintColor,
    };
  }, [glassControls, glassVariant, themeMode]);

  const controlGlassSettings = useMemo<Partial<LiquidGlassSettings>>(
    () => ({
      ...glassSettings,
      brightness: themeMode === "light" ? 0.02 : -0.12,
      darkTint: themeMode === "light" ? 0.08 : 0.5,
      opacity: themeMode === "light" ? 0.82 : 0.72,
      saturation: themeMode === "light" ? -0.03 : 0,
      tintStrength: themeMode === "light" ? 0.16 : 0.03,
    }),
    [glassSettings, themeMode],
  );

  const variantItems = useMemo(
    () =>
      (Object.keys(liquidGlassPresets) as LiquidGlassVariant[]).map((id) => ({
        id,
        label: t.options[id],
        description: t.options[`${id}Description` as const],
      })),
    [t],
  );

  const engineItems = useMemo<Array<{ id: AsciiEngine; label: string; description: string }>>(
    () => [
      { id: "matrix", label: "matrix", description: t.options.matrix },
      { id: "donut", label: "donut", description: t.options.donut },
    ],
    [t],
  );

  const charsetItems = useMemo(
    () =>
      (Object.keys(ASCII_CHARSETS) as AsciiCharset[]).map((id) => ({
        id,
        label: id,
        description: id === "photo" ? t.options.photo : t.options.glyphLevels(ASCII_CHARSETS[id].length),
      })),
    [t],
  );

  const colourItems = useMemo(
    () =>
      (Object.keys(ASCII_COLOURS) as AsciiColour[]).map((id) => ({
        id,
        label: id,
        description: ASCII_COLOURS[id].grad ? t.options.gradient : ASCII_COLOURS[id].paper ? t.options.paper : t.options.single,
      })),
    [t],
  );

  const backgroundItems = useMemo(
    () =>
      (Object.keys(ASCII_BACKGROUNDS) as Array<keyof typeof ASCII_BACKGROUNDS>).map((id) => ({
        id,
        label: id,
        description: id === "black" ? t.options.black : t.options.creme,
      })),
    [t],
  );

  const updateAscii = (partial: Partial<AsciiDonutState>) => {
    engineRef.current?.setState(partial);
  };

  const updateGlassControl = (key: GlassControlKey, value: number) => {
    setGlassControls((current) => ({ ...current, [key]: value }));
  };

  const selectGlassVariant = (variant: LiquidGlassVariant) => {
    setGlassVariant(variant);
    setGlassControls(pickGlassControls(variant));
  };

  const resetGlass = () => {
    setGlassControls(pickGlassControls(glassVariant));
    setStatus(t.status.reset);
  };

  const copyFrame = async () => {
    const size = await engineRef.current?.copyText();
    setStatus(size ? t.status.copied(size) : t.status.copiedFrame);
  };

  const copyShare = async () => {
    await engineRef.current?.copyShareLink();
    setStatus(t.status.shared);
  };

  const exportPng = async () => {
    await engineRef.current?.exportPng();
    setStatus(t.status.png);
  };

  const exportTxt = () => {
    engineRef.current?.exportTxt();
    setStatus(t.status.txt);
  };

  const exportAnsi = () => {
    engineRef.current?.exportAnsi();
    setStatus(t.status.ansi);
  };

  const shuffle = () => {
    engineRef.current?.shuffle();
    setStatus(t.status.shuffled);
  };

  const commitSeed = () => {
    const parsed = Number.parseInt(seedDraft, 10);
    if (Number.isFinite(parsed)) {
      updateAscii({ seed: parsed | 0 });
      setStatus(t.status.seed(parsed | 0));
    }
  };

  const toggleTheme = () => {
    const next = themeMode === "dark" ? "light" : "dark";
    setThemeMode(next);
    if (next === "light") {
      updateAscii({ bg: "creme", colour: "paper" });
      selectGlassVariant("clear");
      setStatus(t.status.day);
    } else {
      updateAscii({ bg: "black", colour: asciiState.colour === "paper" ? "phosphor" : asciiState.colour });
      selectGlassVariant("dark");
      setStatus(t.status.dark);
    }
  };

  return (
    <main className={`fusion-app theme-${themeMode} ${scanlines ? "has-scanlines" : ""}`}>
      <div className="quick-switches" aria-label={t.aria.quick}>
        <div className="language-switch" role="group" aria-label={t.aria.language}>
          <Languages aria-hidden="true" />
          <LiquidActionButton
            active={language === "zh"}
            backgroundImage={backgroundSource}
            className="quick-pill"
            label={t.toolbar.zh}
            onClick={() => setLanguage("zh")}
            variant={glassVariant}
            settings={controlGlassSettings}
          >
            <span>{t.toolbar.zh}</span>
          </LiquidActionButton>
          <LiquidActionButton
            active={language === "en"}
            backgroundImage={backgroundSource}
            className="quick-pill"
            label={t.toolbar.en}
            onClick={() => setLanguage("en")}
            variant={glassVariant}
            settings={controlGlassSettings}
          >
            <span>{t.toolbar.en}</span>
          </LiquidActionButton>
        </div>
        <LiquidActionButton
          active={themeMode === "light"}
          backgroundImage={backgroundSource}
          className="quick-pill mode-pill"
          label={t.aria.theme}
          onClick={toggleTheme}
          variant={glassVariant}
          settings={controlGlassSettings}
        >
          {themeMode === "light" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          <span>{themeMode === "light" ? t.toolbar.day : t.toolbar.dark}</span>
        </LiquidActionButton>
      </div>

      <aside className="control-rail" aria-label={t.aria.controls}>
        <header className="rail-header">
          <div className="brand-lockup">
            <span className="brand-mark">LG</span>
            <div>
              <h1>Liquid ASCII</h1>
              <p>{t.brandSubtitle}</p>
            </div>
          </div>
          <p className="rail-status">{status}</p>
        </header>

        <LiquidGlassCard className="glass-card rail-card" backgroundImage={backgroundSource} variant={glassVariant} settings={glassSettings}>
          <div className="panel-heading compact-heading">
            <div>
              <span className="eyebrow"><Palette /> {t.panels.glass}</span>
              <h2>{t.panels.material}</h2>
            </div>
            <LiquidActionButton
              backgroundImage={backgroundSource}
              className="panel-action"
              label={t.aria.reset}
              onClick={resetGlass}
              variant={glassVariant}
              settings={controlGlassSettings}
            >
              <RefreshCw />
            </LiquidActionButton>
          </div>

          <div className="rail-grid">
            <SelectControl
              backgroundImage={backgroundSource}
              value={glassVariant}
              label={t.controls.variant}
              options={variantItems}
              onValueChange={(value) => selectGlassVariant(value as LiquidGlassVariant)}
              variant={glassVariant}
              settings={controlGlassSettings}
            />
          </div>

          <div className="physics-stack">
            {GLASS_CONTROL_SPECS.map((spec) => (
              <label className="dense-slider" key={spec.key}>
                <span>
                  {t.glassLabels[spec.key]}
                  <strong>{formatControlValue(glassControls[spec.key], spec.precision)}</strong>
                </span>
                <LiquidGlassSlider
                  backgroundImage={backgroundSource}
                  value={glassControls[spec.key]}
                  min={spec.min}
                  max={spec.max}
                  step={spec.step}
                  variant={glassVariant}
                  settings={glassSettings}
                  compact
                  showIcons={false}
                  onValueChange={(value) => updateGlassControl(spec.key, value)}
                  aria-label={t.glassLabels[spec.key]}
                />
              </label>
            ))}
          </div>
        </LiquidGlassCard>

        <LiquidGlassCard className="ascii-card rail-card" backgroundImage={backgroundSource} variant={glassVariant} settings={glassSettings}>
          <div className="panel-heading compact-heading">
            <div>
              <span className="eyebrow"><Gauge /> {t.panels.ascii}</span>
              <h2>{asciiState.engine}</h2>
            </div>
            <LiquidActionButton
              backgroundImage={backgroundSource}
              className="panel-action"
              label={t.aria.shuffle}
              onClick={shuffle}
              variant={glassVariant}
              settings={controlGlassSettings}
            >
              <Shuffle />
            </LiquidActionButton>
          </div>

          <div className="physics-stack">
            <label className="dense-slider">
              <span>{t.controls.speed}<strong>{Math.round(asciiState.speed * 100)}</strong></span>
              <LiquidGlassSlider
                backgroundImage={backgroundSource}
                value={Math.round(asciiState.speed * 100)}
                min={0}
                max={200}
                variant={glassVariant}
                settings={glassSettings}
                compact
                showIcons={false}
                onValueChange={(value) => updateAscii({ speed: value / 100 })}
                aria-label={t.controls.speed}
              />
            </label>
            <label className="dense-slider">
              <span>{t.controls.cell}<strong>{asciiState.cell}px</strong></span>
              <LiquidGlassSlider
                backgroundImage={backgroundSource}
                value={asciiState.cell}
                min={5}
                max={22}
                variant={glassVariant}
                settings={glassSettings}
                compact
                showIcons={false}
                onValueChange={(value) => updateAscii({ cell: value })}
                aria-label={t.controls.cell}
              />
            </label>
            <label className="dense-slider">
              <span>{t.controls.contrast}<strong>{Math.round(asciiState.contrast * 100)}</strong></span>
              <LiquidGlassSlider
                backgroundImage={backgroundSource}
                value={Math.round(asciiState.contrast * 100)}
                min={40}
                max={220}
                variant={glassVariant}
                settings={glassSettings}
                compact
                showIcons={false}
                onValueChange={(value) => updateAscii({ contrast: value / 100 })}
                aria-label={t.controls.contrast}
              />
            </label>
          </div>

          <div className="rail-grid two-col">
            <SelectControl
              backgroundImage={backgroundSource}
              value={asciiState.engine}
              label={t.controls.engine}
              options={engineItems}
              onValueChange={(value) => updateAscii({ engine: value as AsciiEngine })}
              variant={glassVariant}
              settings={controlGlassSettings}
            />
            <SelectControl
              backgroundImage={backgroundSource}
              value={asciiState.charset}
              label={t.controls.charset}
              options={charsetItems}
              onValueChange={(value) => updateAscii({ charset: value as AsciiCharset })}
              variant={glassVariant}
              settings={controlGlassSettings}
            />
            <SelectControl
              backgroundImage={backgroundSource}
              value={asciiState.colour}
              label={t.controls.colour}
              options={colourItems}
              onValueChange={(value) => updateAscii({ colour: value as AsciiColour })}
              variant={glassVariant}
              settings={controlGlassSettings}
            />
            <SelectControl
              backgroundImage={backgroundSource}
              value={asciiState.bg}
              label={t.controls.stage}
              options={backgroundItems}
              onValueChange={(value) => updateAscii({ bg: value as AsciiDonutState["bg"] })}
              variant={glassVariant}
              settings={controlGlassSettings}
            />
          </div>

          <div className="toggle-grid compact-toggles">
            <LiquidGlassButton
              backgroundImage={backgroundSource}
              checked={scanlines}
              onCheckedChange={setScanlines}
              variant={glassVariant}
              settings={controlGlassSettings}
            >
              {t.controls.scanlines}
            </LiquidGlassButton>
            <LiquidGlassCheckbox
              backgroundImage={backgroundSource}
              checked={asciiState.bg === "black"}
              onCheckedChange={(checked) => updateAscii({ bg: checked ? "black" : "creme" })}
              label={t.controls.blackStage}
              description={t.controls.blackStageDescription}
              variant={glassVariant}
              settings={controlGlassSettings}
            />
            <LiquidGlassInput
              backgroundImage={backgroundSource}
              value={seedDraft}
              onChange={(event) => setSeedDraft(event.currentTarget.value)}
              onBlur={commitSeed}
              onKeyDown={(event) => {
                if (event.key === "Enter") commitSeed();
              }}
              inputMode="numeric"
              placeholder={t.controls.seed}
              aria-label={t.controls.seed}
              variant={glassVariant}
              settings={controlGlassSettings}
            />
          </div>
        </LiquidGlassCard>

        <LiquidGlassCard className="export-card rail-card" backgroundImage={backgroundSource} variant={glassVariant} settings={glassSettings}>
          <div className="section-title icon-title">
            <span><SlidersHorizontal /> {t.panels.export}</span>
          </div>
          <div className="export-actions">
            <LiquidActionButton backgroundImage={backgroundSource} className="export-liquid-action" label={t.exports.copy} onClick={copyFrame} variant={glassVariant} settings={controlGlassSettings}><Copy /> <span>{t.exports.copy}</span></LiquidActionButton>
            <LiquidActionButton backgroundImage={backgroundSource} className="export-liquid-action" label={t.exports.share} onClick={copyShare} variant={glassVariant} settings={controlGlassSettings}><Share2 /> <span>{t.exports.share}</span></LiquidActionButton>
            <LiquidActionButton backgroundImage={backgroundSource} className="export-liquid-action" label="TXT" onClick={exportTxt} variant={glassVariant} settings={controlGlassSettings}><Download /> <span>TXT</span></LiquidActionButton>
            <LiquidActionButton backgroundImage={backgroundSource} className="export-liquid-action" label="ANSI" onClick={exportAnsi} variant={glassVariant} settings={controlGlassSettings}><Terminal /> <span>ANSI</span></LiquidActionButton>
            <LiquidActionButton backgroundImage={backgroundSource} className="export-liquid-action" label="PNG" onClick={exportPng} variant={glassVariant} settings={controlGlassSettings}><Download /> <span>PNG</span></LiquidActionButton>
          </div>
        </LiquidGlassCard>
      </aside>

      <canvas ref={canvasRef} id="ascii-stage" aria-label={t.aria.display} />
      <div className="stage-vignette" aria-hidden="true" />
      {scanlines && <div className="scanlines" aria-hidden="true" />}
    </main>
  );
}

export default App;
