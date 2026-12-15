export function userInitials(name: string) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(([initial]) => initial)
    .join("")
    .toUpperCase();

  return initials || "?";
}
