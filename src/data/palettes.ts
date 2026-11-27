import type {ThemePresetId, TrackerPaletteId} from '../types/pixelbind';

export interface ThemePresetConfig {
  id: ThemePresetId;
  label: string;
  primary: string;
  primaryHover: string;
  primarySoft: string;
  accent: string;
}

export const THEME_PRESETS: ThemePresetConfig[] = [
  {id: 'ocean_blue', label: 'Bindexel Blue', primary: '#2563EB', primaryHover: '#1D4ED8', primarySoft: '#EFF6FF', accent: '#38BDF8'},
  {id: 'pink_rose', label: 'Pink Rose', primary: '#E11D48', primaryHover: '#BE123C', primarySoft: '#FFF1F2', accent: '#FB7185'},
  {id: 'crimson_red', label: 'Crimson Red', primary: '#DC2626', primaryHover: '#B91C1C', primarySoft: '#FEF2F2', accent: '#F87171'},
  {id: 'royal_purple', label: 'Royal Purple', primary: '#7C3AED', primaryHover: '#6D28D9', primarySoft: '#F5F3FF', accent: '#A78BFA'},
  {id: 'sunset_orange', label: 'Sunset Orange', primary: '#EA580C', primaryHover: '#C2410C', primarySoft: '#FFF7ED', accent: '#FB923C'},
  {id: 'emerald_green', label: 'Emerald Green', primary: '#059669', primaryHover: '#047857', primarySoft: '#ECFDF5', accent: '#34D399'},
  {id: 'warm_amber', label: 'Warm Amber', primary: '#D97706', primaryHover: '#B45309', primarySoft: '#FFFBEB', accent: '#FBBF24'},
  {id: 'dark_burgundy', label: 'Dark Burgundy', primary: '#9F1239', primaryHover: '#881337', primarySoft: '#FFE4E6', accent: '#E11D48'},
  {id: 'monochrome', label: 'Monochrome', primary: '#1E293B', primaryHover: '#0F172A', primarySoft: '#F1F5F9', accent: '#64748B'},
];

export interface TonePalette {
  mood: [string, string, string, string, string]; // level 1..5
  workout: Record<'rest' | 'light' | 'normal' | 'intense', string>;
  selfCare: Record<'skip' | 'normal' | 'hair' | 'everything', string>;
  anxiety: Record<'none' | 'low' | 'medium' | 'high', string>;
  savings: [string, string, string, string]; // low -> high nominal
  sleepBar: string;
  sleepBarAlt: string;
  stepBar: string;
  stepBarAlt: string;
  veggie: [string, string, string, string, string, string, string]; // 0..6+
}

export const TRACKER_PALETTES: Record<TrackerPaletteId, {label: string; colors: TonePalette}> = {
  default: {
    label: 'Bindexel Azure Tone-on-Tone',
    colors: {
      mood: ['#DBEAFE', '#93C5FD', '#60A5FA', '#2563EB', '#1E3A8A'],
      workout: {rest: '#D1FAE5', light: '#6EE7B7', normal: '#10B981', intense: '#065F46'},
      selfCare: {skip: '#E0F2FE', normal: '#7DD3FC', hair: '#0284C7', everything: '#075985'},
      anxiety: {none: '#FEF3C7', low: '#FCD34D', medium: '#F97316', high: '#B91C1C'},
      savings: ['#CCFBF1', '#5EEAD4', '#14B8A6', '#0F766E'],
      sleepBar: '#3B82F6',
      sleepBarAlt: '#1D4ED8',
      stepBar: '#0EA5E9',
      stepBarAlt: '#0369A1',
      veggie: ['#FDE047', '#FB923C', '#84CC16', '#38BDF8', '#2563EB', '#EF4444', '#15803D'],
    },
  },
  lavender: {
    label: 'Lavender Plum',
    colors: {
      mood: ['#F3E8FF', '#D8B4FE', '#C084FC', '#9333EA', '#6B21A8'],
      workout: {rest: '#EDE9FE', light: '#C4B5FD', normal: '#8B5CF6', intense: '#5B21B6'},
      selfCare: {skip: '#E0E7FF', normal: '#A5B4FC', hair: '#6366F1', everything: '#3730A3'},
      anxiety: {none: '#FAE8FF', low: '#F0ABFC', medium: '#D946EF', high: '#86198F'},
      savings: ['#F3E8FF', '#D8B4FE', '#A855F7', '#6B21A8'],
      sleepBar: '#A855F7',
      sleepBarAlt: '#7E22CE',
      stepBar: '#8B5CF6',
      stepBarAlt: '#5B21B6',
      veggie: ['#F3E8FF', '#E9D5FF', '#D8B4FE', '#C084FC', '#A855F7', '#9333EA', '#6B21A8'],
    },
  },
  matcha: {
    label: 'Matcha Botanical',
    colors: {
      mood: ['#ECFCCB', '#BEF264', '#84CC16', '#4D7C0F', '#365314'],
      workout: {rest: '#DCFCE7', light: '#86EFAC', normal: '#22C55E', intense: '#166534'},
      selfCare: {skip: '#D1FAE5', normal: '#6EE7B7', hair: '#10B981', everything: '#065F46'},
      anxiety: {none: '#FEF9C3', low: '#FDE047', medium: '#CA8A04', high: '#854D0E'},
      savings: ['#DCFCE7', '#86EFAC', '#16A34A', '#14532D'],
      sleepBar: '#65A30D',
      sleepBarAlt: '#3F6212',
      stepBar: '#16A34A',
      stepBarAlt: '#14532D',
      veggie: ['#FEF9C3', '#ECFCCB', '#BEF264', '#84CC16', '#4ADE80', '#16A34A', '#14532D'],
    },
  },
  caramel: {
    label: 'Warm Caramel',
    colors: {
      mood: ['#FEF3C7', '#FDE68A', '#F59E0B', '#B45309', '#78350F'],
      workout: {rest: '#FFEDD5', light: '#FDBA74', normal: '#F97316', intense: '#9A3412'},
      selfCare: {skip: '#FEF9C3', normal: '#FDE047', hair: '#CA8A04', everything: '#713F12'},
      anxiety: {none: '#FFEDD5', low: '#FB923C', medium: '#EA580C', high: '#9A3412'},
      savings: ['#FEF3C7', '#FCD34D', '#D97706', '#78350F'],
      sleepBar: '#EA580C',
      sleepBarAlt: '#9A3412',
      stepBar: '#D97706',
      stepBarAlt: '#78350F',
      veggie: ['#FEF3C7', '#FDE68A', '#FCD34D', '#FBBF24', '#F59E0B', '#D97706', '#92400E'],
    },
  },
  midnight: {
    label: 'Midnight Slate',
    colors: {
      mood: ['#E2E8F0', '#94A3B8', '#64748B', '#334155', '#0F172A'],
      workout: {rest: '#E0F2FE', light: '#7DD3FC', normal: '#0284C7', intense: '#0C4A6E'},
      selfCare: {skip: '#F1F5F9', normal: '#CBD5E1', hair: '#475569', everything: '#1E293B'},
      anxiety: {none: '#E2E8F0', low: '#94A3B8', medium: '#475569', high: '#0F172A'},
      savings: ['#E0F2FE', '#38BDF8', '#0284C7', '#075985'],
      sleepBar: '#3B82F6',
      sleepBarAlt: '#1D4ED8',
      stepBar: '#0EA5E9',
      stepBarAlt: '#0369A1',
      veggie: ['#F1F5F9', '#CBD5E1', '#94A3B8', '#64748B', '#475569', '#334155', '#0F172A'],
    },
  },
};

export function hexToSoft(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#EFF6FF';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const mix = (c: number) => Math.round(c * 0.1 + 255 * 0.9);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

export function hexToDarker(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#1D4ED8';
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * 0.82));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * 0.82));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * 0.82));
  return `rgb(${r}, ${g}, ${b})`;
}
