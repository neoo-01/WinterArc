/**
 * @file src/utils/themePalette.ts
 * Accent color, gradient preset, Naam Jap glow, and UI glow preset tables + contrast-safe color resolvers.
 *
 * Links:
 * - Imports: src/types.ts [dynamic]
 * - Imported by: src/AuthGateAndShell.tsx, src/components/CustomizeTab.tsx, src/components/ThemeOnboardingModal.tsx, src/context/GymDataContext.tsx, src/utils/themeBootstrap.ts
 * - Tests: src/utils/themePalette.test.ts
 * - Note: Feeds GymDataContext.applyThemeToDom, CustomizeTab, ThemeOnboardingModal, and AuthGateAndShell.
 * - CLEANUP (test-only, not called internally): VALID_GRADIENT_PRESETS, VALID_NAAM_JAP_GLOW_PRESETS, VALID_UI_GLOW_PRESETS
 */
import type { GradientPreset } from '../types';

export interface PaletteAccentOption {
  id: string;
  label: string;
  lightHex: string;
  darkHex: string;
  lightGradEnd: string;
  darkGradEnd: string;
  lightFg: string;
  darkFg: string;
  lightInk: string;
  darkInk: string;
  isLightTone: boolean;
}

export const PALETTE_ACCENTS: PaletteAccentOption[] = [
  {
    id: 'sky_mist',
    label: 'Sky Mist',
    lightHex: '#B8DCF5',
    darkHex: '#8CC0EA',
    lightGradEnd: '#D8EDFC',
    darkGradEnd: '#6EA8D9',
    lightFg: '#10263B',
    darkFg: '#0D1824',
    lightInk: '#255F90',
    darkInk: '#93C7F0',
    isLightTone: true,
  },
  {
    id: 'calm_blue',
    label: 'Calm Blue',
    lightHex: '#3E729E',
    darkHex: '#7DB2DF',
    lightGradEnd: '#5E92BD',
    darkGradEnd: '#5B92C2',
    lightFg: '#FFFFFF',
    darkFg: '#0D1824',
    lightInk: '#2D5E88',
    darkInk: '#8BC0EB',
    isLightTone: false,
  },
  {
    id: 'soft_sage',
    label: 'Soft Sage',
    lightHex: '#C6DFC0',
    darkHex: '#96BA8E',
    lightGradEnd: '#DFEFE0',
    darkGradEnd: '#789E70',
    lightFg: '#192B17',
    darkFg: '#101A0F',
    lightInk: '#3D6237',
    darkInk: '#A3C79B',
    isLightTone: true,
  },
  {
    id: 'light_linen',
    label: 'Light Linen',
    lightHex: '#E3DDD2',
    darkHex: '#B8B0A4',
    lightGradEnd: '#F2EEE6',
    darkGradEnd: '#989084',
    lightFg: '#221E18',
    darkFg: '#161411',
    lightInk: '#595045',
    darkInk: '#C8C0B4',
    isLightTone: true,
  },
  {
    id: 'olive',
    label: 'Muted Olive',
    lightHex: '#5A6E41',
    darkHex: '#8FA86C',
    lightGradEnd: '#748A58',
    darkGradEnd: '#708750',
    lightFg: '#FFFFFF',
    darkFg: '#12170D',
    lightInk: '#495C34',
    darkInk: '#9CB47A',
    isLightTone: false,
  },
  {
    id: 'espresso',
    label: 'Espresso',
    lightHex: '#5E4634',
    darkHex: '#B89A80',
    lightGradEnd: '#7D614B',
    darkGradEnd: '#967A61',
    lightFg: '#FFFFFF',
    darkFg: '#16120E',
    lightInk: '#523C2C',
    darkInk: '#C8AC94',
    isLightTone: false,
  },
];

export interface GradientPresetOption {
  id: GradientPreset;
  label: string;
  description: string;
  lightBg: string;
  darkBg: string;
  lightSurface: string;
  darkSurface: string;
  lightPreviewColor: string;
  darkPreviewColor: string;
  lightCanvasHex: string;
  darkCanvasHex: string;
  lightSurfaceHex: string;
  darkSurfaceHex: string;
  lightBorderHex: string;
  darkBorderHex: string;
  lightMutedHex: string;
  darkMutedHex: string;
  lightAccentGrad: string;
  darkAccentGrad: string;
}

export const GRADIENT_PRESETS: GradientPresetOption[] = [
  {
    id: 'flat',
    label: 'Flat Minimal',
    description: 'Clean solid canvas with quiet hairline borders.',
    lightBg: 'none',
    darkBg: 'none',
    lightSurface: 'none',
    darkSurface: 'none',
    lightPreviewColor: '#FAF8F5',
    darkPreviewColor: '#141210',
    lightCanvasHex: '#FAF8F5',
    darkCanvasHex: '#141210',
    lightSurfaceHex: '#FFFFFF',
    darkSurfaceHex: '#1D1A17',
    lightBorderHex: '#E7E1D9',
    darkBorderHex: '#2C2723',
    lightMutedHex: '#7A7168',
    darkMutedHex: '#9A9087',
    lightAccentGrad: 'none',
    darkAccentGrad: 'none',
  },
  {
    id: 'sky_white',
    label: 'Sky & White',
    description: 'Crisp white blending softly into light sky blue.',
    lightBg: 'linear-gradient(155deg, #FFFFFF 0%, #F1F8FE 48%, #DFEFFC 100%)',
    darkBg: 'linear-gradient(155deg, #11161D 0%, #16202C 55%, #1A2838 100%)',
    lightSurface: 'linear-gradient(145deg, #FFFFFF 0%, #F5FAFE 100%)',
    darkSurface: 'linear-gradient(145deg, #171E27 0%, #1C2633 100%)',
    lightPreviewColor: '#FFFFFF',
    darkPreviewColor: '#11161D',
    lightCanvasHex: '#F3F8FD',
    darkCanvasHex: '#11161D',
    lightSurfaceHex: '#FFFFFF',
    darkSurfaceHex: '#171E27',
    lightBorderHex: '#DAE6F2',
    darkBorderHex: '#263242',
    lightMutedHex: '#5D6E80',
    darkMutedHex: '#93A3B8',
    lightAccentGrad: 'linear-gradient(135deg, #B8DCF5 0%, #D8EDFC 100%)',
    darkAccentGrad: 'linear-gradient(135deg, #8CC0EA 0%, #6EA8D9 100%)',
  },
  {
    id: 'morning_mist',
    label: 'Morning Mist',
    description: 'Pure white fading into cool pastel ice blue.',
    lightBg: 'linear-gradient(160deg, #FFFFFF 0%, #F5F9FC 52%, #E7F1F9 100%)',
    darkBg: 'linear-gradient(160deg, #121519 0%, #181F27 100%)',
    lightSurface: 'linear-gradient(145deg, #FFFFFF 0%, #F7FAFD 100%)',
    darkSurface: 'linear-gradient(145deg, #191E24 0%, #1E252E 100%)',
    lightPreviewColor: '#FFFFFF',
    darkPreviewColor: '#121519',
    lightCanvasHex: '#F4F8FB',
    darkCanvasHex: '#121519',
    lightSurfaceHex: '#FFFFFF',
    darkSurfaceHex: '#191E24',
    lightBorderHex: '#DCE5EE',
    darkBorderHex: '#27303C',
    lightMutedHex: '#5F6E7D',
    darkMutedHex: '#92A0B0',
    lightAccentGrad: 'linear-gradient(135deg, #3E729E 0%, #7DB2DF 100%)',
    darkAccentGrad: 'linear-gradient(135deg, #7DB2DF 0%, #5B92C2 100%)',
  },
  {
    id: 'cloud_linen',
    label: 'Cloud Linen',
    description: 'Airy white softening into pale oat cream.',
    lightBg: 'linear-gradient(155deg, #FFFFFF 0%, #FAF8F4 52%, #F1ECE3 100%)',
    darkBg: 'linear-gradient(155deg, #141311 0%, #1C1A17 100%)',
    lightSurface: 'linear-gradient(145deg, #FFFFFF 0%, #FAF8F4 100%)',
    darkSurface: 'linear-gradient(145deg, #1D1B18 0%, #24211D 100%)',
    lightPreviewColor: '#FFFFFF',
    darkPreviewColor: '#141311',
    lightCanvasHex: '#F9F7F3',
    darkCanvasHex: '#141311',
    lightSurfaceHex: '#FFFFFF',
    darkSurfaceHex: '#1D1B18',
    lightBorderHex: '#E6E1D8',
    darkBorderHex: '#2E2A25',
    lightMutedHex: '#736B62',
    darkMutedHex: '#9B938A',
    lightAccentGrad: 'linear-gradient(135deg, #E3DDD2 0%, #F2EEE6 100%)',
    darkAccentGrad: 'linear-gradient(135deg, #B8B0A4 0%, #989084 100%)',
  },
  {
    id: 'mint_breeze',
    label: 'Mint Breeze',
    description: 'Bright white washed with light botanical sage.',
    lightBg: 'linear-gradient(155deg, #FFFFFF 0%, #F3F8F2 50%, #E5F0E3 100%)',
    darkBg: 'linear-gradient(155deg, #121612 0%, #172017 100%)',
    lightSurface: 'linear-gradient(145deg, #FFFFFF 0%, #F6FAF5 100%)',
    darkSurface: 'linear-gradient(145deg, #191F19 0%, #1E271E 100%)',
    lightPreviewColor: '#FFFFFF',
    darkPreviewColor: '#121612',
    lightCanvasHex: '#F3F8F2',
    darkCanvasHex: '#121612',
    lightSurfaceHex: '#FFFFFF',
    darkSurfaceHex: '#191F19',
    lightBorderHex: '#DAE5D8',
    darkBorderHex: '#273327',
    lightMutedHex: '#5E6E5D',
    darkMutedHex: '#92A391',
    lightAccentGrad: 'linear-gradient(135deg, #C6DFC0 0%, #DFEFE0 100%)',
    darkAccentGrad: 'linear-gradient(135deg, #96BA8E 0%, #789E70 100%)',
  },
  {
    id: 'warm_sand',
    label: 'Soft Sand',
    description: 'Gentle cream-to-linen blend across surfaces.',
    lightBg: 'linear-gradient(160deg, #FAF8F5 0%, #F2ECE2 100%)',
    darkBg: 'linear-gradient(160deg, #141210 0%, #1E1A16 100%)',
    lightSurface: 'linear-gradient(145deg, #FFFFFF 0%, #F8F4EE 100%)',
    darkSurface: 'linear-gradient(145deg, #1D1A17 0%, #231F1B 100%)',
    lightPreviewColor: '#FAF8F5',
    darkPreviewColor: '#141210',
    lightCanvasHex: '#FAF8F5',
    darkCanvasHex: '#141210',
    lightSurfaceHex: '#FFFFFF',
    darkSurfaceHex: '#1D1A17',
    lightBorderHex: '#E7E1D9',
    darkBorderHex: '#2C2723',
    lightMutedHex: '#7A7168',
    darkMutedHex: '#9A9087',
    lightAccentGrad: 'linear-gradient(135deg, #5E4634 0%, #7D614B 100%)',
    darkAccentGrad: 'linear-gradient(135deg, #B89A80 0%, #967A61 100%)',
  },
];

export const VALID_GRADIENT_PRESETS: GradientPreset[] = GRADIENT_PRESETS.map((g) => g.id);

export function resolveAccentPair(accentHex?: string): PaletteAccentOption {
  const needle = (accentHex || '').toLowerCase();
  return (
    PALETTE_ACCENTS.find(
      (a) =>
        a.lightHex.toLowerCase() === needle || a.darkHex.toLowerCase() === needle
    ) || PALETTE_ACCENTS[0]
  );
}

export function resolveGradientPreset(preset?: string): GradientPresetOption {
  if (preset === 'olive_earth') {
    return GRADIENT_PRESETS.find((g) => g.id === 'mint_breeze') || GRADIENT_PRESETS[0];
  }
  return GRADIENT_PRESETS.find((g) => g.id === preset) || GRADIENT_PRESETS[0];
}

export interface NaamJapGlowTokens {
  arcStart: string;
  arcMid: string;
  arcEnd: string;
  ink: string;
  haloStroke: string;
  trackStroke: string;
  pearlLit: string;
  pearlIdle: string;
  auraBg: string;
  auraGoalBg: string;
  flareBg: string;
  orbBg: string;
  orbBorder: string;
  orbHoverBorder: string;
  orbShadow: string;
  miniOrbBg: string;
  miniAuraBg: string;
  coreFlashBg: string;
  rippleBorder: string;
  sparkBg: string;
  emberBg: string;
  groundShadowBg: string;
  barFill: string;
  barSoft: string;
  selectedBorder: string;
  selectedBg: string;
  mantraText: string;
  mantraGlow: string;
  countText: string;
  subText: string;
}

export interface NaamJapGlowOption {
  id: import('../types').NaamJapGlowPreset;
  label: string;
  swatchCore: string;
  swatchRing: string;
  light: NaamJapGlowTokens;
  dark: NaamJapGlowTokens;
}

export const NAAM_JAP_GLOW_PRESETS: NaamJapGlowOption[] = [
  {
    id: 'diya_gold',
    label: 'Diya Gold',
    swatchCore: '#F6C979',
    swatchRing: '#D98426',
    light: {
      arcStart: '#F8D48B',
      arcMid: '#E3973B',
      arcEnd: '#C16A1D',
      ink: '#A95F1D',
      haloStroke: 'rgba(194, 118, 46, 0.58)',
      trackStroke: 'rgba(194, 118, 46, 0.18)',
      pearlLit: '#D98426',
      pearlIdle: 'rgba(194, 118, 46, 0.30)',
      auraBg: 'radial-gradient(circle at 50% 47%, rgba(224, 146, 58, 0.18) 0%, rgba(194, 118, 46, 0.05) 44%, transparent 70%)',
      auraGoalBg: 'radial-gradient(circle at 50% 47%, rgba(232, 168, 90, 0.28) 0%, rgba(194, 118, 46, 0.09) 42%, transparent 72%)',
      flareBg: 'radial-gradient(circle at 50% 47%, rgba(246, 201, 121, 0.36) 0%, rgba(217, 132, 38, 0.09) 38%, transparent 66%)',
      orbBg: 'radial-gradient(circle at 50% 34%, #FFFBF2 0%, #FAF0DE 58%, #F3DFBE 100%)',
      orbBorder: 'rgba(212, 141, 59, 0.45)',
      orbHoverBorder: 'rgba(194, 118, 46, 0.80)',
      orbShadow: '0 18px 46px -16px rgba(194, 118, 46, 0.42), inset 0 1px 18px rgba(255, 246, 220, 0.88)',
      miniOrbBg: 'radial-gradient(circle at 50% 32%, #FFFBF2 0%, #F6E6CA 100%)',
      miniAuraBg: 'radial-gradient(circle at 24% 62%, rgba(227, 154, 66, 0.14) 0%, transparent 64%)',
      coreFlashBg: 'radial-gradient(circle, rgba(255, 232, 173, 0.88) 0%, rgba(232, 168, 90, 0.28) 48%, transparent 72%)',
      rippleBorder: 'rgba(227, 154, 66, 0.78)',
      sparkBg: '#E8A045',
      emberBg: '#D98B32',
      groundShadowBg: 'rgba(194, 118, 46, 0.34)',
      barFill: '#B86A24',
      barSoft: 'rgba(194, 118, 46, 0.52)',
      selectedBorder: '#C2762E',
      selectedBg: 'rgba(194, 118, 46, 0.08)',
      mantraText: '#9A5316',
      mantraGlow: '0 0 18px rgba(232, 168, 90, 0.75), 0 0 6px rgba(255, 240, 198, 0.65)',
      countText: '#241A10',
      subText: '#7D654E',
    },
    dark: {
      arcStart: '#FCE2A6',
      arcMid: '#E8A348',
      arcEnd: '#C87324',
      ink: '#F0BC74',
      haloStroke: 'rgba(240, 188, 116, 0.56)',
      trackStroke: 'rgba(232, 168, 90, 0.16)',
      pearlLit: '#FAE0A8',
      pearlIdle: 'rgba(232, 168, 90, 0.26)',
      auraBg: 'radial-gradient(circle at 50% 47%, rgba(224, 146, 58, 0.19) 0%, rgba(194, 118, 46, 0.05) 44%, transparent 70%)',
      auraGoalBg: 'radial-gradient(circle at 50% 47%, rgba(240, 188, 116, 0.28) 0%, rgba(194, 118, 46, 0.09) 42%, transparent 72%)',
      flareBg: 'radial-gradient(circle at 50% 47%, rgba(246, 201, 121, 0.32) 0%, rgba(217, 132, 38, 0.08) 38%, transparent 66%)',
      orbBg: 'radial-gradient(circle at 50% 32%, #302418 0%, #201913 60%, #16120E 100%)',
      orbBorder: 'rgba(240, 188, 116, 0.42)',
      orbHoverBorder: 'rgba(246, 201, 121, 0.76)',
      orbShadow: '0 22px 54px -14px rgba(227, 154, 66, 0.34), inset 0 1px 24px rgba(246, 201, 121, 0.16)',
      miniOrbBg: 'radial-gradient(circle at 50% 32%, #302418 0%, #19140F 100%)',
      miniAuraBg: 'radial-gradient(circle at 24% 62%, rgba(227, 154, 66, 0.16) 0%, transparent 64%)',
      coreFlashBg: 'radial-gradient(circle, rgba(255, 232, 173, 0.72) 0%, rgba(232, 168, 90, 0.24) 48%, transparent 72%)',
      rippleBorder: 'rgba(246, 201, 121, 0.75)',
      sparkBg: '#FFF0C2',
      emberBg: '#F7CF86',
      groundShadowBg: 'rgba(232, 168, 90, 0.24)',
      barFill: '#E8A85A',
      barSoft: 'rgba(232, 168, 90, 0.54)',
      selectedBorder: '#E8A85A',
      selectedBg: 'rgba(232, 168, 90, 0.12)',
      mantraText: '#FCE2A6',
      mantraGlow: '0 0 18px rgba(232, 168, 90, 0.80), 0 0 6px rgba(255, 240, 198, 0.65)',
      countText: '#FFF8EB',
      subText: '#B8A590',
    },
  },
  {
    id: 'lotus_rose',
    label: 'Lotus Rose',
    swatchCore: '#FBC7D4',
    swatchRing: '#D9688E',
    light: {
      arcStart: '#FBC7D4',
      arcMid: '#E0759A',
      arcEnd: '#B5426B',
      ink: '#A43B61',
      haloStroke: 'rgba(181, 66, 107, 0.52)',
      trackStroke: 'rgba(181, 66, 107, 0.17)',
      pearlLit: '#D15B84',
      pearlIdle: 'rgba(181, 66, 107, 0.28)',
      auraBg: 'radial-gradient(circle at 50% 47%, rgba(224, 117, 154, 0.17) 0%, rgba(181, 66, 107, 0.04) 44%, transparent 70%)',
      auraGoalBg: 'radial-gradient(circle at 50% 47%, rgba(235, 138, 172, 0.26) 0%, rgba(181, 66, 107, 0.08) 42%, transparent 72%)',
      flareBg: 'radial-gradient(circle at 50% 47%, rgba(251, 199, 212, 0.42) 0%, rgba(224, 117, 154, 0.10) 38%, transparent 66%)',
      orbBg: 'radial-gradient(circle at 50% 34%, #FFF9FB 0%, #FCEBF1 58%, #F6D8E3 100%)',
      orbBorder: 'rgba(209, 91, 132, 0.42)',
      orbHoverBorder: 'rgba(181, 66, 107, 0.78)',
      orbShadow: '0 18px 46px -16px rgba(181, 66, 107, 0.36), inset 0 1px 18px rgba(255, 240, 246, 0.90)',
      miniOrbBg: 'radial-gradient(circle at 50% 32%, #FFF9FB 0%, #F7DCE6 100%)',
      miniAuraBg: 'radial-gradient(circle at 24% 62%, rgba(224, 117, 154, 0.14) 0%, transparent 64%)',
      coreFlashBg: 'radial-gradient(circle, rgba(255, 214, 227, 0.88) 0%, rgba(224, 117, 154, 0.26) 48%, transparent 72%)',
      rippleBorder: 'rgba(224, 117, 154, 0.76)',
      sparkBg: '#E3779C',
      emberBg: '#D46189',
      groundShadowBg: 'rgba(181, 66, 107, 0.30)',
      barFill: '#B5426B',
      barSoft: 'rgba(181, 66, 107, 0.50)',
      selectedBorder: '#C44D77',
      selectedBg: 'rgba(196, 77, 119, 0.08)',
      mantraText: '#963056',
      mantraGlow: '0 0 18px rgba(224, 117, 154, 0.75), 0 0 6px rgba(255, 224, 235, 0.65)',
      countText: '#26141C',
      subText: '#7D5C69',
    },
    dark: {
      arcStart: '#FFD5E1',
      arcMid: '#EA86A9',
      arcEnd: '#C2517A',
      ink: '#F6A8C3',
      haloStroke: 'rgba(246, 168, 195, 0.52)',
      trackStroke: 'rgba(234, 134, 169, 0.16)',
      pearlLit: '#FFD5E1',
      pearlIdle: 'rgba(234, 134, 169, 0.25)',
      auraBg: 'radial-gradient(circle at 50% 47%, rgba(234, 134, 169, 0.19) 0%, rgba(194, 81, 122, 0.05) 44%, transparent 70%)',
      auraGoalBg: 'radial-gradient(circle at 50% 47%, rgba(246, 168, 195, 0.28) 0%, rgba(194, 81, 122, 0.09) 42%, transparent 72%)',
      flareBg: 'radial-gradient(circle at 50% 47%, rgba(255, 213, 225, 0.32) 0%, rgba(234, 134, 169, 0.09) 38%, transparent 66%)',
      orbBg: 'radial-gradient(circle at 50% 32%, #311E27 0%, #21161C 60%, #161013 100%)',
      orbBorder: 'rgba(246, 168, 195, 0.40)',
      orbHoverBorder: 'rgba(255, 213, 225, 0.75)',
      orbShadow: '0 22px 54px -14px rgba(234, 134, 169, 0.34), inset 0 1px 24px rgba(255, 213, 225, 0.15)',
      miniOrbBg: 'radial-gradient(circle at 50% 32%, #311E27 0%, #191216 100%)',
      miniAuraBg: 'radial-gradient(circle at 24% 62%, rgba(234, 134, 169, 0.16) 0%, transparent 64%)',
      coreFlashBg: 'radial-gradient(circle, rgba(255, 213, 225, 0.72) 0%, rgba(234, 134, 169, 0.24) 48%, transparent 72%)',
      rippleBorder: 'rgba(246, 168, 195, 0.75)',
      sparkBg: '#FFE3EC',
      emberBg: '#F9B8CE',
      groundShadowBg: 'rgba(234, 134, 169, 0.24)',
      barFill: '#EA86A9',
      barSoft: 'rgba(234, 134, 169, 0.54)',
      selectedBorder: '#EA86A9',
      selectedBg: 'rgba(234, 134, 169, 0.12)',
      mantraText: '#FFD5E1',
      mantraGlow: '0 0 18px rgba(234, 134, 169, 0.80), 0 0 6px rgba(255, 224, 235, 0.65)',
      countText: '#FFF5F8',
      subText: '#BA9CA8',
    },
  },
  {
    id: 'celestial_blue',
    label: 'Celestial Blue',
    swatchCore: '#BFE2FF',
    swatchRing: '#4C95DB',
    light: {
      arcStart: '#BFE2FF',
      arcMid: '#559CE0',
      arcEnd: '#2765A8',
      ink: '#225A96',
      haloStroke: 'rgba(44, 108, 176, 0.52)',
      trackStroke: 'rgba(44, 108, 176, 0.17)',
      pearlLit: '#3D84CC',
      pearlIdle: 'rgba(44, 108, 176, 0.28)',
      auraBg: 'radial-gradient(circle at 50% 47%, rgba(85, 156, 224, 0.17) 0%, rgba(44, 108, 176, 0.04) 44%, transparent 70%)',
      auraGoalBg: 'radial-gradient(circle at 50% 47%, rgba(114, 179, 238, 0.26) 0%, rgba(44, 108, 176, 0.08) 42%, transparent 72%)',
      flareBg: 'radial-gradient(circle at 50% 47%, rgba(191, 226, 255, 0.42) 0%, rgba(85, 156, 224, 0.10) 38%, transparent 66%)',
      orbBg: 'radial-gradient(circle at 50% 34%, #F7FBFF 0%, #E9F3FC 58%, #D5E8FA 100%)',
      orbBorder: 'rgba(76, 149, 219, 0.44)',
      orbHoverBorder: 'rgba(44, 108, 176, 0.78)',
      orbShadow: '0 18px 46px -16px rgba(44, 108, 176, 0.36), inset 0 1px 18px rgba(240, 248, 255, 0.90)',
      miniOrbBg: 'radial-gradient(circle at 50% 32%, #F7FBFF 0%, #DCECF9 100%)',
      miniAuraBg: 'radial-gradient(circle at 24% 62%, rgba(85, 156, 224, 0.14) 0%, transparent 64%)',
      coreFlashBg: 'radial-gradient(circle, rgba(208, 235, 255, 0.90) 0%, rgba(85, 156, 224, 0.26) 48%, transparent 72%)',
      rippleBorder: 'rgba(85, 156, 224, 0.76)',
      sparkBg: '#5EA4E6',
      emberBg: '#468FD6',
      groundShadowBg: 'rgba(44, 108, 176, 0.30)',
      barFill: '#2C6CB0',
      barSoft: 'rgba(44, 108, 176, 0.50)',
      selectedBorder: '#3B7EC4',
      selectedBg: 'rgba(59, 126, 196, 0.08)',
      mantraText: '#1E528A',
      mantraGlow: '0 0 18px rgba(85, 156, 224, 0.72), 0 0 6px rgba(214, 236, 255, 0.65)',
      countText: '#121D2B',
      subText: '#586E85',
    },
    dark: {
      arcStart: '#D4ECFF',
      arcMid: '#73B5F0',
      arcEnd: '#3B7EC4',
      ink: '#97C9F7',
      haloStroke: 'rgba(151, 201, 247, 0.52)',
      trackStroke: 'rgba(115, 181, 240, 0.16)',
      pearlLit: '#D4ECFF',
      pearlIdle: 'rgba(115, 181, 240, 0.26)',
      auraBg: 'radial-gradient(circle at 50% 47%, rgba(115, 181, 240, 0.19) 0%, rgba(59, 126, 196, 0.05) 44%, transparent 70%)',
      auraGoalBg: 'radial-gradient(circle at 50% 47%, rgba(151, 201, 247, 0.28) 0%, rgba(59, 126, 196, 0.09) 42%, transparent 72%)',
      flareBg: 'radial-gradient(circle at 50% 47%, rgba(212, 236, 255, 0.32) 0%, rgba(115, 181, 240, 0.09) 38%, transparent 66%)',
      orbBg: 'radial-gradient(circle at 50% 32%, #192636 0%, #131C27 60%, #0E141C 100%)',
      orbBorder: 'rgba(151, 201, 247, 0.40)',
      orbHoverBorder: 'rgba(212, 236, 255, 0.74)',
      orbShadow: '0 22px 54px -14px rgba(115, 181, 240, 0.34), inset 0 1px 24px rgba(212, 236, 255, 0.15)',
      miniOrbBg: 'radial-gradient(circle at 50% 32%, #192636 0%, #101720 100%)',
      miniAuraBg: 'radial-gradient(circle at 24% 62%, rgba(115, 181, 240, 0.16) 0%, transparent 64%)',
      coreFlashBg: 'radial-gradient(circle, rgba(212, 236, 255, 0.72) 0%, rgba(115, 181, 240, 0.24) 48%, transparent 72%)',
      rippleBorder: 'rgba(151, 201, 247, 0.75)',
      sparkBg: '#E3F3FF',
      emberBg: '#A9D5FA',
      groundShadowBg: 'rgba(115, 181, 240, 0.24)',
      barFill: '#73B5F0',
      barSoft: 'rgba(115, 181, 240, 0.54)',
      selectedBorder: '#73B5F0',
      selectedBg: 'rgba(115, 181, 240, 0.12)',
      mantraText: '#D4ECFF',
      mantraGlow: '0 0 18px rgba(115, 181, 240, 0.80), 0 0 6px rgba(212, 236, 255, 0.65)',
      countText: '#F2F8FF',
      subText: '#93ABC2',
    },
  },
  {
    id: 'amethyst_aura',
    label: 'Amethyst Aura',
    swatchCore: '#DEC4FF',
    swatchRing: '#915ED6',
    light: {
      arcStart: '#DEC4FF',
      arcMid: '#9B6AE0',
      arcEnd: '#683CA8',
      ink: '#5E3599',
      haloStroke: 'rgba(104, 60, 168, 0.52)',
      trackStroke: 'rgba(104, 60, 168, 0.17)',
      pearlLit: '#8654CC',
      pearlIdle: 'rgba(104, 60, 168, 0.28)',
      auraBg: 'radial-gradient(circle at 50% 47%, rgba(155, 106, 224, 0.17) 0%, rgba(104, 60, 168, 0.04) 44%, transparent 70%)',
      auraGoalBg: 'radial-gradient(circle at 50% 47%, rgba(178, 134, 240, 0.26) 0%, rgba(104, 60, 168, 0.08) 42%, transparent 72%)',
      flareBg: 'radial-gradient(circle at 50% 47%, rgba(222, 196, 255, 0.42) 0%, rgba(155, 106, 224, 0.10) 38%, transparent 66%)',
      orbBg: 'radial-gradient(circle at 50% 34%, #FCF9FF 0%, #F3EBFC 58%, #E6D8FA 100%)',
      orbBorder: 'rgba(145, 94, 214, 0.42)',
      orbHoverBorder: 'rgba(104, 60, 168, 0.78)',
      orbShadow: '0 18px 46px -16px rgba(104, 60, 168, 0.36), inset 0 1px 18px rgba(247, 240, 255, 0.90)',
      miniOrbBg: 'radial-gradient(circle at 50% 32%, #FCF9FF 0%, #E9DCFA 100%)',
      miniAuraBg: 'radial-gradient(circle at 24% 62%, rgba(155, 106, 224, 0.14) 0%, transparent 64%)',
      coreFlashBg: 'radial-gradient(circle, rgba(234, 216, 255, 0.90) 0%, rgba(155, 106, 224, 0.26) 48%, transparent 72%)',
      rippleBorder: 'rgba(155, 106, 224, 0.76)',
      sparkBg: '#A475E6',
      emberBg: '#8E5CD6',
      groundShadowBg: 'rgba(104, 60, 168, 0.30)',
      barFill: '#6D40B0',
      barSoft: 'rgba(109, 64, 176, 0.50)',
      selectedBorder: '#7D4FC2',
      selectedBg: 'rgba(125, 79, 194, 0.08)',
      mantraText: '#552E8F',
      mantraGlow: '0 0 18px rgba(155, 106, 224, 0.72), 0 0 6px rgba(234, 216, 255, 0.65)',
      countText: '#1D1529',
      subText: '#6F6085',
    },
    dark: {
      arcStart: '#EBDAFF',
      arcMid: '#B58BF0',
      arcEnd: '#7E50C4',
      ink: '#CCA8FA',
      haloStroke: 'rgba(204, 168, 250, 0.52)',
      trackStroke: 'rgba(181, 139, 240, 0.16)',
      pearlLit: '#EBDAFF',
      pearlIdle: 'rgba(181, 139, 240, 0.26)',
      auraBg: 'radial-gradient(circle at 50% 47%, rgba(181, 139, 240, 0.19) 0%, rgba(126, 80, 196, 0.05) 44%, transparent 70%)',
      auraGoalBg: 'radial-gradient(circle at 50% 47%, rgba(204, 168, 250, 0.28) 0%, rgba(126, 80, 196, 0.09) 42%, transparent 72%)',
      flareBg: 'radial-gradient(circle at 50% 47%, rgba(235, 218, 255, 0.32) 0%, rgba(181, 139, 240, 0.09) 38%, transparent 66%)',
      orbBg: 'radial-gradient(circle at 50% 32%, #281E38 0%, #1C1626 60%, #130F1A 100%)',
      orbBorder: 'rgba(204, 168, 250, 0.40)',
      orbHoverBorder: 'rgba(235, 218, 255, 0.74)',
      orbShadow: '0 22px 54px -14px rgba(181, 139, 240, 0.34), inset 0 1px 24px rgba(235, 218, 255, 0.15)',
      miniOrbBg: 'radial-gradient(circle at 50% 32%, #281E38 0%, #15101E 100%)',
      miniAuraBg: 'radial-gradient(circle at 24% 62%, rgba(181, 139, 240, 0.16) 0%, transparent 64%)',
      coreFlashBg: 'radial-gradient(circle, rgba(235, 218, 255, 0.72) 0%, rgba(181, 139, 240, 0.24) 48%, transparent 72%)',
      rippleBorder: 'rgba(204, 168, 250, 0.75)',
      sparkBg: '#F4EBFF',
      emberBg: '#D4B6FA',
      groundShadowBg: 'rgba(181, 139, 240, 0.24)',
      barFill: '#B58BF0',
      barSoft: 'rgba(181, 139, 240, 0.54)',
      selectedBorder: '#B58BF0',
      selectedBg: 'rgba(181, 139, 240, 0.12)',
      mantraText: '#EBDAFF',
      mantraGlow: '0 0 18px rgba(181, 139, 240, 0.80), 0 0 6px rgba(235, 218, 255, 0.65)',
      countText: '#FAF5FF',
      subText: '#AC9BC2',
    },
  },
  {
    id: 'emerald_prana',
    label: 'Emerald Prana',
    swatchCore: '#B8F0D2',
    swatchRing: '#3DA673',
    light: {
      arcStart: '#B8F0D2',
      arcMid: '#48B07C',
      arcEnd: '#237A50',
      ink: '#1E6D47',
      haloStroke: 'rgba(35, 122, 80, 0.52)',
      trackStroke: 'rgba(35, 122, 80, 0.17)',
      pearlLit: '#349967',
      pearlIdle: 'rgba(35, 122, 80, 0.28)',
      auraBg: 'radial-gradient(circle at 50% 47%, rgba(72, 176, 124, 0.17) 0%, rgba(35, 122, 80, 0.04) 44%, transparent 70%)',
      auraGoalBg: 'radial-gradient(circle at 50% 47%, rgba(102, 199, 150, 0.26) 0%, rgba(35, 122, 80, 0.08) 42%, transparent 72%)',
      flareBg: 'radial-gradient(circle at 50% 47%, rgba(184, 240, 210, 0.42) 0%, rgba(72, 176, 124, 0.10) 38%, transparent 66%)',
      orbBg: 'radial-gradient(circle at 50% 34%, #F6FDF9 0%, #E7F7EE 58%, #D3EFE0 100%)',
      orbBorder: 'rgba(61, 166, 115, 0.42)',
      orbHoverBorder: 'rgba(35, 122, 80, 0.78)',
      orbShadow: '0 18px 46px -16px rgba(35, 122, 80, 0.36), inset 0 1px 18px rgba(238, 255, 246, 0.90)',
      miniOrbBg: 'radial-gradient(circle at 50% 32%, #F6FDF9 0%, #D9F2E4 100%)',
      miniAuraBg: 'radial-gradient(circle at 24% 62%, rgba(72, 176, 124, 0.14) 0%, transparent 64%)',
      coreFlashBg: 'radial-gradient(circle, rgba(206, 248, 224, 0.90) 0%, rgba(72, 176, 124, 0.26) 48%, transparent 72%)',
      rippleBorder: 'rgba(72, 176, 124, 0.76)',
      sparkBg: '#50BA85',
      emberBg: '#39A36E',
      groundShadowBg: 'rgba(35, 122, 80, 0.30)',
      barFill: '#288256',
      barSoft: 'rgba(40, 130, 86, 0.50)',
      selectedBorder: '#319464',
      selectedBg: 'rgba(49, 148, 100, 0.08)',
      mantraText: '#1A613F',
      mantraGlow: '0 0 18px rgba(72, 176, 124, 0.72), 0 0 6px rgba(206, 248, 224, 0.65)',
      countText: '#11241B',
      subText: '#547564',
    },
    dark: {
      arcStart: '#CEF7E0',
      arcMid: '#64C795',
      arcEnd: '#329162',
      ink: '#8ADBB1',
      haloStroke: 'rgba(138, 219, 177, 0.52)',
      trackStroke: 'rgba(100, 199, 149, 0.16)',
      pearlLit: '#CEF7E0',
      pearlIdle: 'rgba(100, 199, 149, 0.26)',
      auraBg: 'radial-gradient(circle at 50% 47%, rgba(100, 199, 149, 0.19) 0%, rgba(50, 145, 98, 0.05) 44%, transparent 70%)',
      auraGoalBg: 'radial-gradient(circle at 50% 47%, rgba(138, 219, 177, 0.28) 0%, rgba(50, 145, 98, 0.09) 42%, transparent 72%)',
      flareBg: 'radial-gradient(circle at 50% 47%, rgba(206, 247, 224, 0.32) 0%, rgba(100, 199, 149, 0.09) 38%, transparent 66%)',
      orbBg: 'radial-gradient(circle at 50% 32%, #182E23 0%, #12211A 60%, #0D1712 100%)',
      orbBorder: 'rgba(138, 219, 177, 0.40)',
      orbHoverBorder: 'rgba(206, 247, 224, 0.74)',
      orbShadow: '0 22px 54px -14px rgba(100, 199, 149, 0.34), inset 0 1px 24px rgba(206, 247, 224, 0.15)',
      miniOrbBg: 'radial-gradient(circle at 50% 32%, #182E23 0%, #0F1C16 100%)',
      miniAuraBg: 'radial-gradient(circle at 24% 62%, rgba(100, 199, 149, 0.16) 0%, transparent 64%)',
      coreFlashBg: 'radial-gradient(circle, rgba(206, 247, 224, 0.72) 0%, rgba(100, 199, 149, 0.24) 48%, transparent 72%)',
      rippleBorder: 'rgba(138, 219, 177, 0.75)',
      sparkBg: '#E3FCF0',
      emberBg: '#9EE4BF',
      groundShadowBg: 'rgba(100, 199, 149, 0.24)',
      barFill: '#64C795',
      barSoft: 'rgba(100, 199, 149, 0.54)',
      selectedBorder: '#64C795',
      selectedBg: 'rgba(100, 199, 149, 0.12)',
      mantraText: '#CEF7E0',
      mantraGlow: '0 0 18px rgba(100, 199, 149, 0.80), 0 0 6px rgba(206, 247, 224, 0.65)',
      countText: '#F2FFF8',
      subText: '#91B8A4',
    },
  },
  {
    id: 'moonlight_pearl',
    label: 'Moonlight Pearl',
    swatchCore: '#F4F7FC',
    swatchRing: '#8EA2BC',
    light: {
      arcStart: '#CBD8E8',
      arcMid: '#7D92AD',
      arcEnd: '#4B5E78',
      ink: '#43556E',
      haloStroke: 'rgba(75, 94, 120, 0.46)',
      trackStroke: 'rgba(75, 94, 120, 0.16)',
      pearlLit: '#607694',
      pearlIdle: 'rgba(75, 94, 120, 0.26)',
      auraBg: 'radial-gradient(circle at 50% 47%, rgba(125, 146, 173, 0.16) 0%, rgba(75, 94, 120, 0.04) 44%, transparent 70%)',
      auraGoalBg: 'radial-gradient(circle at 50% 47%, rgba(148, 168, 194, 0.24) 0%, rgba(75, 94, 120, 0.07) 42%, transparent 72%)',
      flareBg: 'radial-gradient(circle at 50% 47%, rgba(214, 226, 242, 0.48) 0%, rgba(125, 146, 173, 0.10) 38%, transparent 66%)',
      orbBg: 'radial-gradient(circle at 50% 34%, #FFFFFF 0%, #F2F5FA 58%, #E2E9F2 100%)',
      orbBorder: 'rgba(125, 146, 173, 0.44)',
      orbHoverBorder: 'rgba(75, 94, 120, 0.78)',
      orbShadow: '0 18px 46px -16px rgba(75, 94, 120, 0.34), inset 0 1px 18px rgba(255, 255, 255, 0.96)',
      miniOrbBg: 'radial-gradient(circle at 50% 32%, #FFFFFF 0%, #E6ECF4 100%)',
      miniAuraBg: 'radial-gradient(circle at 24% 62%, rgba(125, 146, 173, 0.14) 0%, transparent 64%)',
      coreFlashBg: 'radial-gradient(circle, rgba(255, 255, 255, 0.92) 0%, rgba(158, 178, 204, 0.28) 48%, transparent 72%)',
      rippleBorder: 'rgba(125, 146, 173, 0.75)',
      sparkBg: '#8399B5',
      emberBg: '#6F85A3',
      groundShadowBg: 'rgba(75, 94, 120, 0.26)',
      barFill: '#556985',
      barSoft: 'rgba(85, 105, 133, 0.48)',
      selectedBorder: '#647996',
      selectedBg: 'rgba(100, 121, 150, 0.08)',
      mantraText: '#394A61',
      mantraGlow: '0 0 18px rgba(125, 146, 173, 0.70), 0 0 6px rgba(235, 242, 252, 0.75)',
      countText: '#161C24',
      subText: '#627082',
    },
    dark: {
      arcStart: '#FFFFFF',
      arcMid: '#D4DFEE',
      arcEnd: '#8DA0B8',
      ink: '#E2EBF6',
      haloStroke: 'rgba(226, 235, 246, 0.48)',
      trackStroke: 'rgba(212, 223, 238, 0.15)',
      pearlLit: '#FFFFFF',
      pearlIdle: 'rgba(212, 223, 238, 0.24)',
      auraBg: 'radial-gradient(circle at 50% 47%, rgba(212, 223, 238, 0.16) 0%, rgba(141, 160, 184, 0.04) 44%, transparent 70%)',
      auraGoalBg: 'radial-gradient(circle at 50% 47%, rgba(232, 240, 250, 0.24) 0%, rgba(141, 160, 184, 0.08) 42%, transparent 72%)',
      flareBg: 'radial-gradient(circle at 50% 47%, rgba(255, 255, 255, 0.30) 0%, rgba(212, 223, 238, 0.08) 38%, transparent 66%)',
      orbBg: 'radial-gradient(circle at 50% 32%, #292E36 0%, #1C2026 60%, #13161B 100%)',
      orbBorder: 'rgba(226, 235, 246, 0.38)',
      orbHoverBorder: 'rgba(255, 255, 255, 0.72)',
      orbShadow: '0 22px 54px -14px rgba(212, 223, 238, 0.28), inset 0 1px 24px rgba(255, 255, 255, 0.16)',
      miniOrbBg: 'radial-gradient(circle at 50% 32%, #292E36 0%, #16191F 100%)',
      miniAuraBg: 'radial-gradient(circle at 24% 62%, rgba(212, 223, 238, 0.14) 0%, transparent 64%)',
      coreFlashBg: 'radial-gradient(circle, rgba(255, 255, 255, 0.72) 0%, rgba(212, 223, 238, 0.24) 48%, transparent 72%)',
      rippleBorder: 'rgba(226, 235, 246, 0.72)',
      sparkBg: '#FFFFFF',
      emberBg: '#E4ECF7',
      groundShadowBg: 'rgba(212, 223, 238, 0.22)',
      barFill: '#CFDCEB',
      barSoft: 'rgba(207, 220, 235, 0.50)',
      selectedBorder: '#CFDCEB',
      selectedBg: 'rgba(207, 220, 235, 0.11)',
      mantraText: '#F4F8FD',
      mantraGlow: '0 0 18px rgba(226, 235, 246, 0.80), 0 0 6px rgba(255, 255, 255, 0.75)',
      countText: '#FFFFFF',
      subText: '#A4B0C0',
    },
  },
];

export const VALID_NAAM_JAP_GLOW_PRESETS = NAAM_JAP_GLOW_PRESETS.map((g) => g.id);

export function resolveNaamJapGlow(preset?: string): NaamJapGlowOption {
  return NAAM_JAP_GLOW_PRESETS.find((g) => g.id === preset) || NAAM_JAP_GLOW_PRESETS[0];
}

export interface UiGlowOption {
  id: import('../types').UiGlowPreset;
  label: string;
  swatchHex: string;
  lightHex: string;
  darkHex: string;
}

export const UI_GLOW_PRESETS: UiGlowOption[] = [
  {
    id: 'theme',
    label: 'Match theme',
    swatchHex: '#7DB8EA',
    lightHex: '',
    darkHex: '',
  },
  {
    id: 'sky',
    label: 'Electric Sky',
    swatchHex: '#5BB5FF',
    lightHex: '#2576C9',
    darkHex: '#6EC2FF',
  },
  {
    id: 'gold',
    label: 'Warm Gold',
    swatchHex: '#F2B65C',
    lightHex: '#C27418',
    darkHex: '#F4BA63',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    swatchHex: '#52D196',
    lightHex: '#1F8556',
    darkHex: '#62DDA3',
  },
  {
    id: 'rose',
    label: 'Rose Glow',
    swatchHex: '#F085AC',
    lightHex: '#BA3F6D',
    darkHex: '#F492B6',
  },
  {
    id: 'violet',
    label: 'Amethyst',
    swatchHex: '#B685F7',
    lightHex: '#6E42BE',
    darkHex: '#C196FF',
  },
  {
    id: 'pearl',
    label: 'Pure Pearl',
    swatchHex: '#DDE7F5',
    lightHex: '#4E627C',
    darkHex: '#E5EEF9',
  },
  {
    id: 'off',
    label: 'Off',
    swatchHex: 'transparent',
    lightHex: 'transparent',
    darkHex: 'transparent',
  },
];

export const VALID_UI_GLOW_PRESETS = UI_GLOW_PRESETS.map((g) => g.id);

export function resolveUiGlow(preset?: string): UiGlowOption {
  return UI_GLOW_PRESETS.find((g) => g.id === preset) || UI_GLOW_PRESETS[0];
}

export function resolveUiGlowColor(
  preset: string | undefined,
  isDark: boolean,
  accentInk: string
): { color: string; enabled: boolean } {
  const opt = resolveUiGlow(preset);
  if (opt.id === 'off') {
    return { color: accentInk, enabled: false };
  }
  if (opt.id === 'theme') {
    return { color: accentInk, enabled: true };
  }
  return { color: isDark ? opt.darkHex : opt.lightHex, enabled: true };
}

