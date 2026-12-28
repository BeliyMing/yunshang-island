// 通过 URL 参数 `?style=s1|s2|s3` 启用候选画风（仅用于风格预览，不带参数时保持现有外观）。
export type StyleId = 's1' | 's2' | 's3';

export interface TileTheme {
  base: string;
  patchHi: string;
  patchA: string;
  patchB: string;
  speckA: string;
  speckB: string;
  bevelLight: string;
  bevelMid: string;
  bevelDark: string;
  bevelDeep: string;
  seam: string | null;
  grassDark: string;
  grassMid: string;
  grassHi: string;
  flowerA: string;
  flowerB: string;
  flowerC: string;
  flowerCore: string;
  pebble: string;
  pebbleHi: string;
  pebbleLo: string;
  shadow: string;
  dirt: string;
  dirtLo: string;
  dirtHi: string;
}

export interface RimTheme {
  topHi: string;
  topLip: string;
  grassHang: string;
  soil: string;
  soilHi: string;
  soilLo: string;
  rock: string;
  deep: string;
  sideLight: string;
  sideDark: string;
  outline: string | null;
}

export interface SkyOverride {
  top: string;
  mid: string;
  bottom: string;
  cloud: string;
  cloudHi: string;
  cloudShade: string;
  farRock: string;
  farRockDark: string;
  farGrass: string;
  farGrassLight: string;
  water: string;
  bird: string;
}

export interface GradeTheme {
  r: number;
  g: number;
  b: number;
  addR: number;
  addG: number;
  addB: number;
  contrast: number;
}

export interface StyleTheme {
  id: StyleId;
  name: string;
  tagline: string;
  tile: TileTheme;
  rim: RimTheme;
  daySky: Partial<SkyOverride>;
  grade: GradeTheme | null;
  outline: { color: string; px: number } | null;
  /** 精灵内体积光：上/左提亮、下/右压暗的强度 */
  rimLight: number;
  innerShade: number;
}

export const STYLE_THEMES: Record<StyleId, StyleTheme> = {
  s1: {
    id: 's1',
    name: '晴空方块 · 立体像素 2.5D',
    tagline: '方块草格有厚度：亮面/暗面/接缝清晰的立体像素块，硬朗投影，清爽明亮。',
    tile: {
      base: '#7ac95b',
      patchHi: '#97e075',
      patchA: '#86d464',
      patchB: '#6db851',
      speckA: '#93db6e',
      speckB: '#63ac4a',
      bevelLight: 'rgba(255,255,255,0.34)',
      bevelMid: 'rgba(255,255,255,0.14)',
      bevelDark: 'rgba(16,54,34,0.30)',
      bevelDeep: 'rgba(12,40,28,0.46)',
      seam: null,
      grassDark: '#3f8a34',
      grassMid: '#5fb048',
      grassHi: '#b8f08c',
      flowerA: '#ffffff',
      flowerB: '#ffd0e4',
      flowerC: '#ffe27a',
      flowerCore: '#ffb347',
      pebble: '#9aa8b8',
      pebbleHi: '#e4edf6',
      pebbleLo: '#5f6f86',
      shadow: 'rgba(18,52,36,0.38)',
      dirt: '#a9825a',
      dirtLo: '#7c5a3c',
      dirtHi: '#c9a578',
    },
    rim: {
      topHi: '#c6f59c',
      topLip: '#9be074',
      grassHang: '#4f9a3d',
      soil: '#9a6a44',
      soilHi: '#c08a5c',
      soilLo: '#6e4a34',
      rock: '#5f4438',
      deep: '#3a2c36',
      sideLight: '#8bd568',
      sideDark: '#3c6c34',
      outline: null,
    },
    daySky: {
      top: '#2b7fd2',
      mid: '#7fcbf0',
      bottom: '#ffe6b4',
    },
    grade: null,
    outline: null,
    rimLight: 0.26,
    innerShade: 0.3,
  },
  s2: {
    id: 's2',
    name: '暖风绘本 · 柔光圆角',
    tagline: '手绘感柔光像素：没有生硬格子，圆润海岛边缘、暖阳草地与成片花草，柔和明快。',
    tile: {
      base: '#97d067',
      patchHi: '#b8e67f',
      patchA: '#a8dd70',
      patchB: '#84c25c',
      speckA: '#c2ec8a',
      speckB: '#7dbb57',
      bevelLight: 'rgba(255,250,210,0.16)',
      bevelMid: 'rgba(255,250,210,0.06)',
      bevelDark: 'rgba(70,86,34,0.10)',
      bevelDeep: 'rgba(60,80,30,0.16)',
      seam: null,
      grassDark: '#5d9a3e',
      grassMid: '#7fb84e',
      grassHi: '#d8f29a',
      flowerA: '#fff4c2',
      flowerB: '#ffb7d0',
      flowerC: '#ffd76e',
      flowerCore: '#ff9a4a',
      pebble: '#c9c2b0',
      pebbleHi: '#f5efdd',
      pebbleLo: '#8f8874',
      shadow: 'rgba(80,76,30,0.24)',
      dirt: '#c69a63',
      dirtLo: '#96703f',
      dirtHi: '#e6c48c',
    },
    rim: {
      topHi: '#e4f7a8',
      topLip: '#c2e88a',
      grassHang: '#6ba848',
      soil: '#b07a48',
      soilHi: '#d09a62',
      soilLo: '#855a34',
      rock: '#7a5a44',
      deep: '#44506a',
      sideLight: '#c2e88a',
      sideDark: '#5b8f40',
      outline: null,
    },
    daySky: {
      top: '#3f8ad6',
      mid: '#9bd6f2',
      bottom: '#ffedc6',
      cloud: '#fffaf0',
      cloudHi: '#ffffff',
      cloudShade: '#f2ddc2',
      farRock: '#9aa8c8',
      farRockDark: '#8290b6',
      farGrass: '#a9d886',
      farGrassLight: '#cdeaa0',
      water: '#d8f0ff',
      bird: '#4a5f80',
    },
    grade: { r: 1.05, g: 1.02, b: 0.93, addR: 4, addG: 3, addB: -2, contrast: 0.96 },
    outline: null,
    rimLight: 0.12,
    innerShade: 0.14,
  },
  s3: {
    id: 's3',
    name: '暮金墨线 · 复古高对比像素',
    tagline: '墨线勾边、暖金暮光与深青草地的高对比复古像素；轮廓硬朗、氛围感强。',
    tile: {
      base: '#62ad6b',
      patchHi: '#7fca76',
      patchA: '#6ebc70',
      patchB: '#559e64',
      speckA: '#8bd687',
      speckB: '#468a58',
      bevelLight: 'rgba(255,232,150,0.30)',
      bevelMid: 'rgba(255,232,150,0.10)',
      bevelDark: 'rgba(14,20,40,0.45)',
      bevelDeep: 'rgba(10,14,30,0.62)',
      seam: 'rgba(21,26,48,0.88)',
      grassDark: '#2f6b46',
      grassMid: '#4b9460',
      grassHi: '#a6df8f',
      flowerA: '#fff2b0',
      flowerB: '#ff9ec4',
      flowerC: '#ffc94a',
      flowerCore: '#ff7a3a',
      pebble: '#8f9ab0',
      pebbleHi: '#e8e2c8',
      pebbleLo: '#4a5470',
      shadow: 'rgba(10,16,32,0.5)',
      dirt: '#8f6a4a',
      dirtLo: '#5f4433',
      dirtHi: '#c9a060',
    },
    rim: {
      topHi: '#ffe0a0',
      topLip: '#a6df8f',
      grassHang: '#3f7d4a',
      soil: '#7a4f3a',
      soilHi: '#a8744a',
      soilLo: '#4a3028',
      rock: '#3a2c3c',
      deep: '#161d36',
      sideLight: '#8fd48a',
      sideDark: '#22324a',
      outline: '#151a30',
    },
    daySky: {
      top: '#3160ad',
      mid: '#8fb0da',
      bottom: '#ffcf85',
      cloud: '#fff0d2',
      cloudHi: '#fff7e4',
      cloudShade: '#e6a878',
      farRock: '#8a7aa8',
      farRockDark: '#6c5e8e',
      farGrass: '#b0b47c',
      farGrassLight: '#d6d08a',
      water: '#ffe2b0',
      bird: '#2c2a4e',
    },
    grade: { r: 1.07, g: 1.0, b: 0.86, addR: 4, addG: 0, addB: -3, contrast: 1.14 },
    outline: { color: '#171c36', px: 2 },
    rimLight: 0.3,
    innerShade: 0.36,
  },
};

export function getRequestedStyle(): StyleId | null {
  try {
    const q = new URLSearchParams(window.location.search).get('style');
    if (q === 's1' || q === 's2' || q === 's3') return q;
  } catch {
    // ignore (non-browser env)
  }
  return null;
}

export function activeTheme(): StyleTheme | null {
  const id = getRequestedStyle();
  return id ? STYLE_THEMES[id] : null;
}
