import Link from "next/link";

/** Last-resort 404 for URLs that never reach the locale segment. */
export default function RootNotFound() {
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          display: "grid",
          minHeight: "100dvh",
          placeItems: "center",
          margin: 0,
          background: "#f8fafc",
          color: "#0f172a",
        }}
      >
        <main style={{ textAlign: "center", padding: 24 }}>
          <p style={{ fontSize: 40, fontWeight: 900, color: "#0f766e", margin: 0 }}>404</p>
          <h1 style={{ fontSize: 20, margin: "8px 0 16px" }}>Page not found</h1>
          <Link href="/en" style={{ color: "#0f766e", fontWeight: 600 }}>
            Back to Aristo Route
          </Link>
        </main>
      </body>
    </html>
  );
}
