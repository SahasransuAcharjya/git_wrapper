import Link from "next/link";
import { UsernameSearchForm } from "@/components/UsernameSearchForm";

export default function NotFoundPage() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        backgroundImage:
          "radial-gradient(circle at 20% 20%, rgba(0, 240, 255, 0.14), transparent 45%), radial-gradient(circle at 80% 80%, rgba(0, 120, 255, 0.08), transparent 45%)",
      }}
    >
      <section
        style={{
          width: "100%",
          maxWidth: "580px",
          background: "linear-gradient(160deg, #0e1420, #070a10)",
          border: "1px solid rgba(0, 240, 255, 0.4)",
          borderRadius: "20px",
          padding: "36px",
          boxShadow:
            "0 0 36px rgba(0, 240, 255, 0.16), 0 18px 48px rgba(0, 0, 0, 0.65)",
        }}
      >
        <p
          style={{
            margin: "0 0 8px 0",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontSize: "0.82rem",
            fontWeight: 700,
            letterSpacing: "0.18em",
            textTransform: "uppercase",
            color: "#00f0ff",
          }}
        >
          404 // User Not Found
        </p>
        <h1 style={{ margin: "0 0 12px 0", fontSize: "2rem", color: "#f8fafc" }}>
          Ghost in the Grid
        </h1>
        <p style={{ margin: "0 0 22px 0", color: "#94a3b8", lineHeight: 1.6 }}>
          We couldn&apos;t find that GitHub username or route. Check the spelling
          or search another developer below.
        </p>

        <div style={{ marginBottom: "8px", fontSize: "0.8rem", fontWeight: 700, color: "#cbd5e1", letterSpacing: "0.08em", textTransform: "uppercase" }}>
          Search Another Username
        </div>
        <UsernameSearchForm
          placeholder="Search another GitHub username..."
          buttonLabel="Search Another Username"
        />

        <div style={{ display: "flex", gap: "16px", alignItems: "center", flexWrap: "wrap" }}>
          <Link
            href="/"
            style={{
              color: "#00f0ff",
              textDecoration: "none",
              fontWeight: 600,
              fontSize: "0.92rem",
            }}
          >
            ← Back to Home
          </Link>
          <Link
            href="/compare"
            style={{
              color: "#94a3b8",
              textDecoration: "none",
              fontWeight: 600,
              fontSize: "0.92rem",
            }}
          >
            Compare Developers
          </Link>
        </div>
      </section>
    </main>
  );
}
