export function formatRelativeAgo(
  iso: string,
  nowMs: number = Date.now()
): string {
  const parsed = new Date(iso).getTime();
  if (!Number.isFinite(parsed)) return "";
  const diffMin = Math.floor((nowMs - parsed) / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}
