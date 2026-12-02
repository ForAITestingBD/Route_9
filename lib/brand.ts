/**
 * Brand configuration. Keep every product name/colour here so a rename is a one-file change.
 *
 * TODO(APL): replace the placeholder palette and text wordmark with official Aristopharma
 * brand assets. Do not invent a logo.
 */
export const brand = {
  name: process.env.NEXT_PUBLIC_APP_NAME || "Aristo Route",
  nameBn: "অ্যারিস্টো পথিক",
  shortName: "Route",
  tagline: "Your ride, on track.",
  taglineBn: "আপনার যাত্রা, সঠিক পথে।",
  company: "Aristopharma Ltd.",
  companyBn: "অ্যারিস্টোফার্মা লিমিটেড",
  /** Placeholder token — replace with official colours. */
  palette: {
    primary: "#0f766e",
    accent: "#f59e0b",
  },
  /** Drop an official SVG/PNG here later. `null` renders the text wordmark. */
  logo: null as string | null,
} as const;
