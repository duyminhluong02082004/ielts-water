/**
 * The IELTS Water palette, mirrored from apps/web/src/app/globals.css so the
 * app and the website read as one product: teal accent (the web CTA), deep
 * navy text, very light cyan surfaces.
 */
export const colors = {
  brand: "#0891b2",
  brandStrong: "#0e7490",
  brandInk: "#155e75",
  brandSoft: "#ecfeff",
  brandSoftBorder: "#bae6fd",
  text: "#0f172a",
  textMuted: "#475569",
  textFaint: "#64748b",
  surface: "#ffffff",
  surfaceMuted: "#f8fafc",
  tint: "#f5fdff",
  border: "#e2e8f0",
  borderCyan: "#d6f0fb",
  fire: "#f97316",
  fireSoft: "#fff7ed",
  danger: "#be123c",
  dangerSoft: "#fff1f2",
  success: "#047857",
  successSoft: "#ecfdf5",
  navy: "#1f2a5c",
} as const;

export const radius = { sm: 8, md: 14, lg: 20, pill: 999 } as const;

export const space = { xs: 6, sm: 10, md: 16, lg: 22, xl: 30 } as const;

export const type = {
  title: { fontSize: 26, fontWeight: "800" as const, color: colors.text, letterSpacing: -0.4 },
  heading: { fontSize: 18, fontWeight: "700" as const, color: colors.text },
  body: { fontSize: 15, lineHeight: 22, color: colors.textMuted },
  small: { fontSize: 13, lineHeight: 18, color: colors.textFaint },
  eyebrow: { fontSize: 11, fontWeight: "800" as const, letterSpacing: 1.6, color: colors.brandStrong, textTransform: "uppercase" as const },
};

export const shadow = {
  card: { shadowColor: "#0f172a", shadowOpacity: 0.06, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
};

/** Visible content height of the bottom tab bar (the system safe-area inset is added on top). */
export const TAB_BAR_CONTENT_HEIGHT = 64;
