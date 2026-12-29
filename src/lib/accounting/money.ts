import Decimal from "decimal.js";

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

/**
 * Convert Rupees (number or string) to integer Paise safely without floating point drift.
 */
export function rupeesToPaise(rupees: number | string): number {
  if (rupees === "" || rupees === null || rupees === undefined) return 0;
  const d = new Decimal(rupees);
  return d.mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

/**
 * Convert integer Paise to Rupees as a number (for inputs/exports).
 */
export function paiseToRupees(paise: number): number {
  return new Decimal(paise || 0).div(100).toNumber();
}

/**
 * Format integer Paise in Indian Numbering System (₹ 12,34,567.89).
 */
export function formatINR(paise: number, showDecimals = true): string {
  const isNegative = paise < 0;
  const absRupees = new Decimal(Math.abs(paise || 0)).div(100).toNumber();
  const formatted = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(absRupees);
  return isNegative ? `-${formatted}` : formatted;
}

/**
 * Compute Indian Financial Year string (April to March) from YYYY-MM-DD.
 * Example: "2026-04-15" -> "2026-27", "2027-01-10" -> "2026-27"
 */
export function getIndianFinancialYear(dateStr: string): string {
  const [yStr, mStr] = dateStr.split("-");
  const year = parseInt(yStr, 10);
  const month = parseInt(mStr, 10);
  if (isNaN(year) || isNaN(month)) {
    const now = new Date();
    const curY = now.getFullYear();
    const curM = now.getMonth() + 1;
    const startY = curM >= 4 ? curY : curY - 1;
    return `${startY}-${String(startY + 1).slice(-2)}`;
  }
  const startYear = month >= 4 ? year : year - 1;
  return `${startYear}-${String(startYear + 1).slice(-2)}`;
}

export function getFinancialYearDateRange(fy: string): { start: string; end: string } {
  const startYear = parseInt(fy.split("-")[0], 10);
  return {
    start: `${startYear}-04-01`,
    end: `${startYear + 1}-03-31`,
  };
}
