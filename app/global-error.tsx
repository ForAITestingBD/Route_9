"use client";

/** Replaces the root layout when it crashes. Keep it dependency-free. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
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
        <main style={{ textAlign: "center", padding: 24, maxWidth: 420 }}>
          <h1 style={{ fontSize: 20, margin: "0 0 8px" }}>Something went wrong</h1>
          <p style={{ color: "#64748b", fontSize: 14, margin: "0 0 16px" }}>
            Please try again. If the problem continues, contact the transport office.
          </p>
          {error.digest ? (
            <p style={{ color: "#94a3b8", fontSize: 12, margin: "0 0 16px" }}>{error.digest}</p>
          ) : null}
          <button
            type="button"
            onClick={reset}
            style={{
              minHeight: 48,
              borderRadius: 8,
              border: 0,
              background: "#0f766e",
              color: "#f0fdfa",
              padding: "0 20px",
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
