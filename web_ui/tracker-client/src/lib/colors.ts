import { NO_CATEGORY } from './aggregate';

export interface CategoryColor {
  /** Dot, checkbox and bar color. */
  main: string;
  /** Tag background. */
  soft: string;
  /** Tag text on a light background. */
  text: string;
}

const PALETTE: CategoryColor[] = [
  { main: '#1D9E75', soft: 'rgba(29,158,117,.16)', text: '#0F6E56' },
  { main: '#7F77DD', soft: 'rgba(127,119,221,.18)', text: '#534AB7' },
  { main: '#D85A30', soft: 'rgba(216,90,48,.16)', text: '#993C1D' },
  { main: '#BA7517', soft: 'rgba(186,117,23,.18)', text: '#854F0B' },
  { main: '#2E86C1', soft: 'rgba(46,134,193,.16)', text: '#1B5E8C' },
  { main: '#C2457A', soft: 'rgba(194,69,122,.16)', text: '#8E2A56' },
  { main: '#5B8C2A', soft: 'rgba(91,140,42,.18)', text: '#3E6419' },
  { main: '#8C6D5A', soft: 'rgba(140,109,90,.18)', text: '#5E4637' },
];

export const NO_CATEGORY_COLOR: CategoryColor = { main: '#888780', soft: 'rgba(136,135,128,.18)', text: '#5F5E5A' };

/**
 * Colors keyed by category id. Ids are sorted, so a category keeps its color whatever
 * period is shown.
 */
export function categoryColors(categoryIds: number[]): Map<string, CategoryColor> {
  const colors = new Map<string, CategoryColor>([[NO_CATEGORY, NO_CATEGORY_COLOR]]);
  [...categoryIds].sort((a, b) => a - b)
    .forEach((id, i) => colors.set(String(id), PALETTE[i % PALETTE.length]));
  return colors;
}

export function colorOf(colors: Map<string, CategoryColor>, key: string): CategoryColor {
  return colors.get(key) ?? NO_CATEGORY_COLOR;
}
