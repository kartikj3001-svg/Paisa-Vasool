const inrFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats integer paise as an Indian Rupee string (e.g. 125050 -> "₹1,250.50").
 * Always formats the absolute value; callers render sign/direction via labels.
 */
export function formatPaise(paise: number): string {
  const rupees = Math.abs(paise) / 100;
  return `₹${inrFormatter.format(rupees)}`;
}

/**
 * Parses a rupee string (up to 2 decimal places) into integer paise.
 * Returns null if invalid or <= 0.
 */
export function parseRupeesToPaise(raw: string): number | null {
  const trimmed = raw.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const [whole, frac = ""] = trimmed.split(".");
  const paise = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  if (!Number.isSafeInteger(paise) || paise <= 0) {
    return null;
  }
  return paise;
}

/**
 * Splits totalPaise equally among memberIds.
 * Any remainder paise are given (+1 each) to the first members in order so the sum matches totalPaise.
 */
export function splitEquallyPaise(
  totalPaise: number,
  memberIds: string[],
): Record<string, number> {
  if (memberIds.length === 0) {
    return {};
  }
  const count = memberIds.length;
  const base = Math.floor(totalPaise / count);
  const remainder = totalPaise % count;
  const shares: Record<string, number> = {};

  memberIds.forEach((id, index) => {
    shares[id] = base + (index < remainder ? 1 : 0);
  });

  return shares;
}
