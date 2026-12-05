/** "ELECTIVE_5" → "Elective 5", "OPEN_ELECTIVE" → "Open Elective". */
export function groupLabel(group: string): string {
  return group
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((w) => (/^\d+$/.test(w) ? w : w[0].toUpperCase() + w.slice(1).toLowerCase()))
    .join(' ');
}
