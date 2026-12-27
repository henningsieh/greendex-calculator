export function invitationStatus(item: {
  enabled: boolean;
  consumedAt: unknown;
  expired: boolean;
}) {
  if (!item.enabled) return "closed";
  if (item.consumedAt) return "used";
  return item.expired ? "expired" : "open";
}
