import Link from "next/link";
import { BookOpen, Compass, Home } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-dvh flex items-center justify-center bg-paper text-charcoal px-5 py-12">
      <div className="w-full max-w-md rounded-2xl bg-paper-card border border-paper-border px-6 py-8 text-center shadow-xs space-y-5">
        <div className="mx-auto w-11 h-11 rounded-full bg-sage-50 border border-sage-200 flex items-center justify-center text-sage-600">
          <Compass className="w-5 h-5" />
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium uppercase tracking-widest text-sage-600">
            Page Not Found
          </p>
          <h1 className="font-serif text-2xl font-medium tracking-tight text-charcoal">
            We couldn&apos;t find this path
          </h1>
          <p className="text-sm leading-relaxed text-charcoal-muted">
            The link may have moved, expired, or been mistyped. You can head
            back home or open the Bible reader.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium bg-sage-600 text-white dark:text-[#141413] hover:bg-sage-700 transition-colors"
          >
            <Home className="w-4 h-4" />
            Back Home
          </Link>

          <Link
            href="/reader"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium bg-paper-subtle text-charcoal border border-paper-border hover:bg-paper-border/40 transition-colors"
          >
            <BookOpen className="w-4 h-4" />
            Open Reader
          </Link>
        </div>
      </div>
    </div>
  );
}
