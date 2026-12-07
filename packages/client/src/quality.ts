export type Quality = 'low' | 'medium' | 'high' | 'ultra';
/** What the Graphics setting holds: a preset, `auto` (the perf governor picks one), or the player's own mix. */
export type GraphicsChoice = Quality | 'auto' | 'custom';
export type SculptDetail = 'low' | 'high';
export type QualityPreset = {
  /**
   * How big the scene is drawn, as a fraction of 1280x720. Above 1 the picture is drawn at up to the
   * screen's own size (see `outputScale` in the renderer), and anything past that is scaled down,
   * which smooths the edges.
   */
  renderScale: number;
  shadows: boolean;
  shadowMap: number;
  bloom: boolean;
  /** Mesh grid of the sculpted bodies (applies to bodies made from now on). */
  sculpt: SculptDetail;
};

export const QUALITY: Record<Quality, QualityPreset> = {
  low: { renderScale: 0.6, shadows: false, shadowMap: 512, bloom: false, sculpt: 'low' },
  medium: { renderScale: 0.85, shadows: true, shadowMap: 1024, bloom: true, sculpt: 'high' },
  high: { renderScale: 1.8, shadows: true, shadowMap: 2048, bloom: true, sculpt: 'high' },
  ultra: { renderScale: 2.25, shadows: true, shadowMap: 4096, bloom: true, sculpt: 'high' },
};
export const QUALITY_NAMES = Object.keys(QUALITY) as Quality[];

/** The choices in the settings lists for each individual option (Custom). */
export const RENDER_SCALES = [0.6, 0.75, 0.85, 1, 1.5, 1.8, 2.25] as const;
export const SHADOW_SIZES = [0, 1024, 2048, 4096] as const;

/** Snaps an arbitrary stored value to the nearest listed choice. */
const snap = (v: number, list: readonly number[]) =>
  list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));

/** A stored custom mix, made safe (unknown shapes fall back to `base`). */
export function cleanCustom(raw: unknown, base: QualityPreset = QUALITY.high): QualityPreset {
  if (!raw || typeof raw !== 'object') return { ...base };
  const r = raw as Partial<QualityPreset>;
  const shadowMap =
    typeof r.shadowMap === 'number' ? snap(r.shadowMap, SHADOW_SIZES.slice(1)) : base.shadowMap;
  return {
    renderScale: typeof r.renderScale === 'number' ? snap(r.renderScale, RENDER_SCALES) : base.renderScale,
    shadows: typeof r.shadows === 'boolean' ? r.shadows : base.shadows,
    shadowMap,
    bloom: typeof r.bloom === 'boolean' ? r.bloom : base.bloom,
    sculpt: r.sculpt === 'low' ? 'low' : r.sculpt === 'high' ? 'high' : base.sculpt,
  };
}

/** A short key for a preset's values, to tell whether it changed. */
export const presetKey = (p: QualityPreset) =>
  `${p.renderScale}|${p.shadows ? p.shadowMap : 0}|${p.bloom}|${p.sculpt}`;

/** The most the 3D scene is drawn past the canvas size, each way (the extra is scaled down: smooth edges). */
const SUPERSAMPLE = 1.5;

/**
 * How many canvas pixels each layout unit gets: 1 (720p), 1.5 (1080p) or 2 (1440p), from the size of
 * the screen in real pixels. Browser tests stay at 1 (`?out=1.5` asks for another), so their pictures
 * and timings do not depend on the machine's screen.
 */
export function outputScale(
  screenPx = typeof window === 'undefined'
    ? 720
    : Math.min(window.screen.width, window.screen.height) * (window.devicePixelRatio || 1),
  search = typeof location === 'undefined' ? '' : location.search,
): number {
  const params = new URLSearchParams(search);
  const asked = parseFloat(params.get('out') ?? '');
  if (asked === 1 || asked === 1.5 || asked === 2) return asked;
  if (params.get('test') === '1') return 1;
  return screenPx >= 1400 ? 2 : screenPx >= 1000 ? 1.5 : 1;
}

/**
 * The sizes one frame is drawn at, each as a multiple of 1280x720: `post`, the finished bodycam
 * picture (never more than the canvas holds, never less than 720p unless the preset asks), and
 * `scene`, the 3D picture under it.
 */
export function drawScales(renderScale: number, out: number): { post: number; scene: number } {
  return {
    post: Math.min(out, Math.max(1, renderScale)),
    scene: Math.min(renderScale, out * SUPERSAMPLE),
  };
}
