export { cn } from "cn";

/**
 * Strips trailing Kenyan phone numbers from M-Pesa counterparty strings,
 * then converts ALL CAPS names to Title Case.
 * e.g. "JANE MAYODI 0728176756" → "Jane Mayodi"
 *      "KPLC PREPAID"           → "Kplc Prepaid"
 *      "Safaricom Airtime"      → "Safaricom Airtime"  (no change)
 */
export function formatCounterparty(name: string): string {
  const stripped = name.replace(/\s+(?:\+?254|0)\d{9}$/, "").trim();
  // Only convert if the string is all-uppercase (ignoring spaces/digits)
  const letters = stripped.replace(/[^a-zA-Z]/g, "");
  if (letters.length > 0 && letters === letters.toUpperCase()) {
    return stripped.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return stripped;
}
