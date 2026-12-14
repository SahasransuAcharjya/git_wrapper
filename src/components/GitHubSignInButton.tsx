import Link from "next/link";
import { auth, signIn, signOut } from "@/auth";

interface GitHubSignInButtonProps {
  currentUsername?: string;
  redirectTo?: string;
}

export async function GitHubSignInButton({
  currentUsername,
  redirectTo = "/",
}: GitHubSignInButtonProps) {
  const session = await auth();

  if (!session) {
    return (
      <form
        action={async () => {
          "use server";
          await signIn("github", { redirectTo });
        }}
      >
        <button
          type="submit"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            padding: "10px 18px",
            borderRadius: "999px",
            border: "1px solid #00f0ff",
            backgroundColor: "rgba(0, 240, 255, 0.14)",
            color: "#00f0ff",
            fontWeight: 600,
            fontSize: "0.9rem",
            cursor: "pointer",
            boxShadow: "0 0 16px rgba(0, 240, 255, 0.18)",
          }}
        >
          Sign in with GitHub for Private Stats
        </button>
      </form>
    );
  }

  const signedInUsername = session.username;
  const viewingOwn =
    signedInUsername &&
    currentUsername &&
    signedInUsername.toLowerCase() === currentUsername.toLowerCase();

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "12px",
      }}
    >
      <span
        style={{
          fontSize: "0.86rem",
          color: "#94a3b8",
        }}
      >
        Signed in as{" "}
        <strong style={{ color: "#00f0ff" }}>
          @{signedInUsername || session.user?.name || "github-user"}
        </strong>
      </span>

      {signedInUsername && !viewingOwn ? (
        <Link
          href={`/${encodeURIComponent(signedInUsername)}`}
          style={{
            display: "inline-flex",
            alignItems: "center",
            padding: "7px 14px",
            borderRadius: "999px",
            border: "1px solid rgba(0, 240, 255, 0.45)",
            backgroundColor: "rgba(0, 240, 255, 0.12)",
            color: "#00f0ff",
            textDecoration: "none",
            fontSize: "0.84rem",
            fontWeight: 600,
          }}
        >
          My Private Wrapped
        </Link>
      ) : null}

      <form
        action={async () => {
          "use server";
          await signOut({ redirectTo });
        }}
      >
        <button
          type="submit"
          style={{
            padding: "7px 14px",
            borderRadius: "999px",
            border: "1px solid rgba(148, 163, 184, 0.35)",
            backgroundColor: "rgba(15, 23, 42, 0.85)",
            color: "#cbd5e1",
            fontSize: "0.84rem",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Sign out
        </button>
      </form>
    </div>
  );
}
