"use client";

import { useState } from "react";
import { getInitials } from "@/components/ui/Navbar";

export interface AvatarProps {
  name: string;
  avatarUrl?: string | null;
  sizePx?: number;
  editorial?: boolean;
  className?: string;
}

/**
 * Shared circular avatar with warm sage initials fallback (including on broken images).
 */
export default function Avatar({
  name,
  avatarUrl,
  sizePx,
  editorial = false,
  className = "",
}: AvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(avatarUrl && failedUrl !== avatarUrl);

  return (
    <div
      style={sizePx ? { width: sizePx, height: sizePx } : undefined}
      className={`rounded-full overflow-hidden bg-[#DDE6E1] text-[#4A6B5D] flex items-center justify-center font-semibold shrink-0 select-none ${
        editorial ? "font-editorial" : ""
      } ${className}`.trim()}
    >
      {showImage && avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarUrl}
          alt={name}
          onError={() => setFailedUrl(avatarUrl)}
          className="w-full h-full object-cover"
        />
      ) : (
        getInitials(name)
      )}
    </div>
  );
}
