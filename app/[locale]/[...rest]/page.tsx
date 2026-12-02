import { notFound } from "next/navigation";

/**
 * Unmatched paths under a locale must enter the `[locale]` segment so the localized
 * `not-found.tsx` renders inside the normal locale layout. Without this catch-all, Next.js
 * serves the root `app/not-found.tsx` document inside the locale layout, which nests
 * `<html>`/`<body>` and causes a hydration mismatch.
 */
export default function LocaleCatchAllPage(): never {
  notFound();
}
