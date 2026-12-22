import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const SIZE_ORDER_MAP: Record<string, number> = {
  xxs: 10,
  '2xs': 10,
  xs: 20,
  'extra small': 20,
  'xs-s': 25,
  s: 30,
  small: 30,
  's-m': 35,
  'small-medium': 35,
  m: 40,
  medium: 40,
  'm-l': 45,
  'medium-large': 45,
  l: 50,
  large: 50,
  'l-xl': 55,
  'large-xl': 55,
  'large - xl': 55,
  xl: 60,
  'extra large': 60,
  'xl-2xl': 65,
  '2xl': 70,
  xxl: 70,
  '2xl-3xl': 75,
  '3xl': 80,
  xxxl: 80,
  '4xl': 90,
  xxxxl: 90,
  '5xl': 100,
};

export function getMerchandiseSizeRank(rawSize?: string | null): number {
  const s = String(rawSize || '').trim().toLowerCase();
  if (!s || s === '—' || s === '-') return -1;
  const normalized = s.replace(/\s+/g, ' ').replace(/\s*-\s*/g, '-');
  if (SIZE_ORDER_MAP[normalized] !== undefined) return SIZE_ORDER_MAP[normalized];
  if (SIZE_ORDER_MAP[s] !== undefined) return SIZE_ORDER_MAP[s];

  const numMatch = s.match(/^(?:#|no\.?\s*)?(\d+(?:\.\d+)?)$/);
  if (numMatch) {
    return 1000 + parseFloat(numMatch[1]);
  }
  return 2000;
}

export function compareMerchandiseSizes(a?: string | null, b?: string | null): number {
  const rankA = getMerchandiseSizeRank(a);
  const rankB = getMerchandiseSizeRank(b);
  if (rankA !== rankB) return rankA - rankB;
  return String(a || '').localeCompare(String(b || ''), undefined, { numeric: true, sensitivity: 'base' });
}
