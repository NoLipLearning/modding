export type Quality = 'low' | 'medium' | 'high';
export type QualityPreset = { renderScale: number; shadows: boolean; shadowMap: number; bloom: boolean };

export const QUALITY: Record<Quality, QualityPreset> = {
  low: { renderScale: 0.6, shadows: false, shadowMap: 512, bloom: false },
  medium: { renderScale: 0.85, shadows: true, shadowMap: 1024, bloom: true },
  high: { renderScale: 1, shadows: true, shadowMap: 2048, bloom: true },
};
