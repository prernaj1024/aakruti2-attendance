/**
 * AAKRUTI design tokens — the single source of truth for the brand.
 *
 * Plain values only (no CSS, no React) so both the web app (Tailwind) and the
 * future native app (React Native) read the same numbers. Components must use
 * the semantic names below, never raw hex values.
 */

/** Raw brand palette. Only `semantic` below should reference these. */
export const palette = {
  ivory: {
    50: "#FFFDF8",
    100: "#FAF6EE",
    200: "#F6F0E4",
    300: "#F1EADC",
    400: "#EDE4D3",
    500: "#E3D8C4",
    600: "#D9CCB6",
  },
  brown: {
    400: "#6B5B4B",
    500: "#4F4033",
    600: "#4A2F17",
    700: "#3A2C1F",
    800: "#2B1D12",
    900: "#17110B",
  },
  gold: {
    100: "#F6EBD2",
    200: "#F3D88F",
    300: "#E2B54A",
    400: "#C99A2E",
    600: "#7A5810",
    700: "#5C420B",
  },
  green: { 50: "#E6F4EC", 500: "#1E7A4C", 700: "#17633D" },
  amber: { 50: "#FDF1DC", 200: "#F3DDB5", 500: "#C2710C", 700: "#8A4B05" },
  red: { 50: "#FDECEA", 500: "#B42318", 700: "#A11F15" },
  blue: { 50: "#E7F0FB", 500: "#1D5FA8", 700: "#17508F" },
  purple: { 50: "#EFEAFB", 500: "#5B3CB5", 700: "#4B2FA0" },
  white: "#FFFFFF",
} as const;

/** Meaning-based colours. Use these in components. */
export const semantic = {
  background: palette.ivory[100],
  surface: palette.white,
  surfaceMuted: palette.ivory[200],
  surfaceSunken: palette.ivory[300],
  border: palette.ivory[400],
  borderStrong: palette.ivory[500],

  text: palette.brown[800],
  textMuted: palette.brown[400],
  textSubtle: palette.brown[500],
  textInverse: palette.ivory[100],

  primary: palette.gold[400],
  primaryHover: palette.gold[300],
  primaryText: palette.brown[800],
  primarySoft: palette.gold[100],

  inverse: palette.brown[800],
  inverseHover: palette.brown[700],

  link: palette.gold[600],
  linkHover: palette.gold[700],
  focusRing: palette.gold[400],

  /** Status pairs: `fg` passes 4.5:1 on `bg`. Always shown with a text label. */
  status: {
    success: { fg: palette.green[700], bg: palette.green[50], solid: palette.green[500] },
    warning: { fg: palette.amber[700], bg: palette.amber[50], solid: palette.amber[500] },
    danger: { fg: palette.red[700], bg: palette.red[50], solid: palette.red[500] },
    info: { fg: palette.blue[700], bg: palette.blue[50], solid: palette.blue[500] },
    night: { fg: palette.purple[700], bg: palette.purple[50], solid: palette.purple[500] },
    neutral: { fg: palette.brown[500], bg: palette.ivory[300], solid: palette.brown[400] },
  },

  /**
   * Attendance calendar: one clearly different hue per kind of day, so no two
   * look alike (each is also labelled in the key). `fg` passes 4.5:1 on `bg`.
   */
  day: {
    present: { fg: "#14532D", bg: "#BBF7D0" },
    late: { fg: "#713F12", bg: "#FDE047" },
    halfDay: { fg: "#7C2D12", bg: "#FDBA74" },
    absent: { fg: "#FFFFFF", bg: "#DC2626" },
    leave: { fg: "#1E3A8A", bg: "#93C5FD" },
    leaveUnpaid: { fg: "#831843", bg: "#F9A8D4" },
    holiday: { fg: "#FFFFFF", bg: "#7C3AED" },
    off: { fg: "#57534E", bg: "#E7E5E4" },
    sundayWork: { fg: "#134E4A", bg: "#5EEAD4" },
  },
} as const;

export type StatusTone = keyof typeof semantic.status;

export const typography = {
  fontFamily: {
    /** English UI text. */
    en: "Plus Jakarta Sans",
    /** Hindi UI text (Devanagari). */
    hi: "Noto Sans Devanagari",
  },
  /** [size px, line-height px] — one scale for both languages. */
  size: {
    xs: [12, 16],
    sm: [13, 18],
    base: [15, 22],
    md: [17, 24],
    lg: [20, 28],
    xl: [24, 32],
    "2xl": [30, 38],
    "3xl": [44, 52],
  },
  weight: { regular: 400, medium: 500, semibold: 600, bold: 700, extrabold: 800 },
} as const;

/** 4 px base spacing scale (px). */
export const spacing = {
  0: 0,
  0.5: 2,
  1: 4,
  1.5: 6,
  2: 8,
  2.5: 10,
  3: 12,
  3.5: 14,
  4: 16,
  5: 20,
  6: 24,
  7: 28,
  8: 32,
  10: 40,
  12: 48,
  14: 56,
  16: 64,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  "2xl": 28,
  full: 9999,
} as const;

export const shadow = {
  sm: "0 1px 2px rgba(43,29,18,0.05)",
  md: "0 1px 2px rgba(43,29,18,0.04), 0 8px 24px rgba(43,29,18,0.06)",
  lg: "0 20px 60px rgba(43,29,18,0.18)",
} as const;

/** Minimum touch target (px) for anything tappable. */
export const touchTarget = 44;

export const breakpoints = {
  sm: 480,
  md: 768,
  lg: 1024,
  xl: 1280,
} as const;

export const motion = {
  duration: { fast: 120, base: 200, slow: 320 },
  easing: { standard: "cubic-bezier(0.2, 0, 0, 1)" },
} as const;

export const tokens = {
  palette,
  semantic,
  typography,
  spacing,
  radius,
  shadow,
  touchTarget,
  breakpoints,
  motion,
} as const;

export type Tokens = typeof tokens;
