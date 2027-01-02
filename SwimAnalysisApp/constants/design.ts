/**
 * Shared design tokens for app screens. Accents work on both the light and
 * dark backgrounds from `theme.ts`, so screens can use them without checking
 * the color scheme. The summary card keeps its own fixed palette because it
 * is exported as an image.
 */

export const Palette = {
  primary: '#1976D2',
  primarySoft: 'rgba(25, 118, 210, 0.12)',
  surface: 'rgba(25, 118, 210, 0.08)',
  success: '#10B981',
  warning: '#F59E0B',
  danger: '#EF4444',
  onWarning: '#111',
  muted: 'rgba(127, 127, 127, 0.9)',
  divider: 'rgba(127, 127, 127, 0.2)',
  track: 'rgba(120, 120, 120, 0.15)',
  successSoft: 'rgba(16, 185, 129, 0.08)',
  successBorder: 'rgba(16, 185, 129, 0.25)',
};

/** One color per stroke type, shared by charts and breakdown bars. */
export const StrokeColors: Record<string, string> = {
  Freestyle: Palette.primary,
  Backstroke: Palette.success,
  Breaststroke: Palette.warning,
  Butterfly: Palette.danger,
  'Front Crawl': '#6366F1',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
};

export const Radius = {
  sm: 10,
  md: 16,
};
