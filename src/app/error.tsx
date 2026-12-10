"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Home, RotateCcw } from "lucide-react";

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

export default function AppError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest = getErrorDigest(error);

  useEffect(() => {
    console.error("Unhandled route error:", error);
  }, [error]);

  return (
    <div className="min-h-dvh flex items-center justify-center bg-paper text-charcoal px-5 py-12">
      <div className="w-full max-w-md rounded-2xl bg-paper-card border border-paper-border px-6 py-8 text-center shadow-xs space-y-5">
        <div className="mx-auto w-11 h-11 rounded-full bg-sage-50 border border-sage-200 flex items-center justify-center text-sage-600 font-serif text-lg">
          S
        </div>

        <div className="space-y-1.5">
          <h1 className="font-serif text-2xl font-medium tracking-tight text-charcoal">
            Something interrupted this page
          </h1>
          <p className="text-sm leading-relaxed text-charcoal-muted">
            We couldn&apos;t load this view right now. This is usually temporary
            — you can try again or return home.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => retry()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium bg-sage-600 text-white dark:text-[#141413] hover:bg-sage-700 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Try Again
          </button>

          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium bg-paper-subtle text-charcoal border border-paper-border hover:bg-paper-border/40 transition-colors"
          >
            <Home className="w-4 h-4" />
            Back Home
          </Link>
        </div>

        {digest && (
          <p className="text-[11px] text-charcoal-muted/80 pt-1 font-mono">
            Reference: {digest}
          </p>
        )}
      </div>
    </div>
  );
}
