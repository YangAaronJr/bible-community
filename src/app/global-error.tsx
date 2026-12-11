"use client";

import { useEffect } from "react";

const GLOBAL_ERROR_THEME_SCRIPT = `
(function() {
  try {
    var pref = localStorage.getItem('theme_preference') || 'system';
    var isDark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', isDark);
  } catch (e) {}
})();
`;

const GLOBAL_ERROR_STYLES = `
:root {
  --ge-paper: #FAF9F6;
  --ge-card: #FFFFFF;
  --ge-subtle: #F4F1EA;
  --ge-border: #E6E1D6;
  --ge-ink: #1F2937;
  --ge-muted: #6B7280;
  --ge-sage: #4A6B5D;
  --ge-sage-hover: #3D5A4E;
  --ge-sage-soft: #EBF1EE;
  --ge-sage-border: #CFE0D6;
  --ge-sage-ink: #FFFFFF;
}
.dark {
  --ge-paper: #141413;
  --ge-card: #1E1E1C;
  --ge-subtle: #252522;
  --ge-border: #2E2E2B;
  --ge-ink: #F3F2EE;
  --ge-muted: #A3A19A;
  --ge-sage: #7C9A82;
  --ge-sage-hover: #63826A;
  --ge-sage-soft: #212B25;
  --ge-sage-border: #324439;
  --ge-sage-ink: #141413;
  color-scheme: dark;
}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  min-height: 100%;
  background-color: var(--ge-paper);
  color: var(--ge-ink);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  -webkit-font-smoothing: antialiased;
}
.ge-shell {
  min-height: 100dvh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px 20px;
}
.ge-card {
  width: 100%;
  max-width: 448px;
  border-radius: 16px;
  background-color: var(--ge-card);
  border: 1px solid var(--ge-border);
  padding: 32px 24px;
  text-align: center;
}
.ge-mark {
  width: 44px;
  height: 44px;
  margin: 0 auto 20px;
  border-radius: 9999px;
  background-color: var(--ge-sage-soft);
  border: 1px solid var(--ge-sage-border);
  color: var(--ge-sage);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: Georgia, "Times New Roman", serif;
  font-size: 18px;
}
.ge-title {
  margin: 0 0 8px;
  font-family: Georgia, "Times New Roman", serif;
  font-size: 24px;
  font-weight: 500;
  letter-spacing: -0.01em;
  color: var(--ge-ink);
}
.ge-copy {
  margin: 0 0 24px;
  font-size: 14px;
  line-height: 1.6;
  color: var(--ge-muted);
}
.ge-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 10px;
}
.ge-btn-primary {
  appearance: none;
  border: none;
  border-radius: 9999px;
  background-color: var(--ge-sage);
  color: var(--ge-sage-ink);
  padding: 10px 20px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}
.ge-btn-primary:hover { background-color: var(--ge-sage-hover); }
.ge-btn-secondary {
  display: inline-block;
  text-decoration: none;
  border-radius: 9999px;
  background-color: var(--ge-subtle);
  color: var(--ge-ink);
  border: 1px solid var(--ge-border);
  padding: 9px 20px;
  font-size: 14px;
  font-weight: 500;
}
.ge-digest {
  margin: 20px 0 0;
  font-size: 11px;
  color: var(--ge-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
`;

function getErrorDigest(error: unknown): string | null {
  if (
    error &&
    typeof error === "object" &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string"
  ) {
    return (error as { digest: string }).digest;
  }
  return null;
}

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest = getErrorDigest(error);

  useEffect(() => {
    console.error("Unhandled global error:", error);
  }, [error]);

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <title>Something went wrong | Selah</title>
        <script
          dangerouslySetInnerHTML={{ __html: GLOBAL_ERROR_THEME_SCRIPT }}
        />
        <style dangerouslySetInnerHTML={{ __html: GLOBAL_ERROR_STYLES }} />
      </head>
      <body>
        <main className="ge-shell">
          <div className="ge-card">
            <div className="ge-mark" aria-hidden="true">
              S
            </div>
            <h1 className="ge-title">Selah ran into an unexpected pause</h1>
            <p className="ge-copy">
              Something went wrong while rendering the app. You can try loading
              again or return to the home screen.
            </p>
            <div className="ge-actions">
              <button
                type="button"
                className="ge-btn-primary"
                onClick={() => retry()}
              >
                Try Again
              </button>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- root fallback renders outside the Next.js layout/router tree */}
              <a href="/" className="ge-btn-secondary">
                Back Home
              </a>
            </div>
            {digest && <p className="ge-digest">Reference: {digest}</p>}
          </div>
        </main>
      </body>
    </html>
  );
}
