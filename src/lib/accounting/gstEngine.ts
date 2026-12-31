import Decimal from "decimal.js";
import type { GstSupplyMode, Invoice, InvoiceLineItem, AccountingTransaction, WorkbookType } from "@/types/erp";

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

export interface LineItemInput {
  id: string;
  description: string;
  hsnSac: string;
  quantity: number;
  unit: string;
  ratePaise: number;
  gstRatePercent: number;
  supplyMode: GstSupplyMode;
  isTaxInclusive: boolean;
  isPaSystem?: boolean;
}

/**
 * Determine whether IGST applies (inter-state) or CGST + SGST (intra-state).
 */
export function isInterStateSupply(
  companyStateCode: string,
  placeOfSupplyStateCode: string
): boolean {
  const c = (companyStateCode || "").trim().padStart(2, "0");
  const p = (placeOfSupplyStateCode || "").trim().padStart(2, "0");
  if (!c || !p) return false;
  return c !== p;
}

/**
 * Decimal-safe Indian GST calculation for a single invoice line item.
 * All monetary amounts are returned in integer Paise.
 */
export function calculateInvoiceLineItem(
  input: LineItemInput,
  options: { workbook: WorkbookType; isInterState: boolean }
): InvoiceLineItem {
  const qty = new Decimal(input.quantity || 0);
  const rate = new Decimal(input.ratePaise || 0);
  const grossLine = qty.mul(rate);

  const effectiveRate =
    options.workbook === "NON_GST" || input.supplyMode !== "REGULAR"
      ? new Decimal(0)
      : new Decimal(input.gstRatePercent || 0);

  let taxableDecimal: Decimal;
  let totalTaxDecimal: Decimal;

  if (effectiveRate.isZero()) {
    taxableDecimal = grossLine;
    totalTaxDecimal = new Decimal(0);
  } else if (input.isTaxInclusive) {
    // taxable = gross / (1 + rate/100)
    const divisor = new Decimal(1).plus(effectiveRate.div(100));
    taxableDecimal = grossLine.div(divisor);
    totalTaxDecimal = grossLine.minus(taxableDecimal);
  } else {
    taxableDecimal = grossLine;
    totalTaxDecimal = taxableDecimal.mul(effectiveRate).div(100);
  }

  const taxableAmountPaise = taxableDecimal.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
  const totalTaxPaise = totalTaxDecimal.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();

  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;

  if (totalTaxPaise > 0) {
    if (options.isInterState) {
      igstPaise = totalTaxPaise;
    } else {
      // Split equally into CGST and SGST; if odd paisa, CGST gets floor and SGST gets remainder (or vice versa)
      cgstPaise = Math.floor(totalTaxPaise / 2);
      sgstPaise = totalTaxPaise - cgstPaise;
    }
  }

  const totalPaise = taxableAmountPaise + cgstPaise + sgstPaise + igstPaise;

  return {
    id: input.id,
    description: input.description,
    hsnSac: input.hsnSac,
    quantity: input.quantity,
    unit: input.unit,
    ratePaise: input.ratePaise,
    gstRatePercent: effectiveRate.toNumber(),
    supplyMode: input.supplyMode,
    isTaxInclusive: input.isTaxInclusive,
    taxableAmountPaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    totalPaise,
    isPaSystem: input.isPaSystem,
  };
}

export interface InvoiceTotalsResult {
  subtotalPaise: number;
  cgstTotalPaise: number;
  sgstTotalPaise: number;
  igstTotalPaise: number;
  totalTaxPaise: number;
  roundOffPaise: number;
  grandTotalPaise: number;
}

export function calculateInvoiceTotals(
  items: InvoiceLineItem[],
  roundToNearestRupee = false
): InvoiceTotalsResult {
  let subtotalPaise = 0;
  let cgstTotalPaise = 0;
  let sgstTotalPaise = 0;
  let igstTotalPaise = 0;

  for (const item of items) {
    subtotalPaise += item.taxableAmountPaise;
    cgstTotalPaise += item.cgstPaise;
    sgstTotalPaise += item.sgstPaise;
    igstTotalPaise += item.igstPaise;
  }

  const totalTaxPaise = cgstTotalPaise + sgstTotalPaise + igstTotalPaise;
  const rawTotal = subtotalPaise + totalTaxPaise;

  let roundOffPaise = 0;
  let grandTotalPaise = rawTotal;

  if (roundToNearestRupee) {
    const roundedRupees = Math.round(rawTotal / 100) * 100;
    roundOffPaise = roundedRupees - rawTotal;
    grandTotalPaise = roundedRupees;
  }

  return {
    subtotalPaise,
    cgstTotalPaise,
    sgstTotalPaise,
    igstTotalPaise,
    totalTaxPaise,
    roundOffPaise,
    grandTotalPaise,
  };
}

export interface GstSummaryReport {
  outputCgstPaise: number;
  outputSgstPaise: number;
  outputIgstPaise: number;
  totalOutputGstPaise: number;
  inputCgstPaise: number;
  inputSgstPaise: number;
  inputIgstPaise: number;
  totalInputGstPaise: number;
  netGstLiabilityPaise: number;
  taxableSalesPaise: number;
  taxablePurchasesPaise: number;
}

/**
 * Compute Output GST (from GST Invoices excluding Proforma/Cancelled),
 * Input GST (from GST Purchase/Expense transactions), and Net GST Liability.
 */
export function computeGstSummary(
  invoices: Invoice[],
  transactions: AccountingTransaction[]
): GstSummaryReport {
  let outputCgstPaise = 0;
  let outputSgstPaise = 0;
  let outputIgstPaise = 0;
  let taxableSalesPaise = 0;

  for (const inv of invoices) {
    if (
      inv.workbook !== "GST" ||
      inv.status === "CANCELLED" ||
      inv.kind === "PROFORMA" ||
      inv.kind === "QUOTATION" ||
      inv.kind === "PAYMENT_RECEIPT"
    ) {
      continue;
    }
    const sign = inv.kind === "CREDIT_NOTE" ? -1 : 1;
    taxableSalesPaise += sign * inv.subtotalPaise;
    outputCgstPaise += sign * inv.cgstTotalPaise;
    outputSgstPaise += sign * inv.sgstTotalPaise;
    outputIgstPaise += sign * inv.igstTotalPaise;
  }

  let inputCgstPaise = 0;
  let inputSgstPaise = 0;
  let inputIgstPaise = 0;
  let taxablePurchasesPaise = 0;

  for (const tx of transactions) {
    if (tx.workbook !== "GST" || !tx.isGstApplicable) continue;
    if (tx.isInputGst || tx.type === "PURCHASE" || tx.type === "EXPENSE") {
      taxablePurchasesPaise += tx.taxableAmountPaise;
      inputCgstPaise += tx.cgstPaise;
      inputSgstPaise += tx.sgstPaise;
      inputIgstPaise += tx.igstPaise;
    }
  }

  const totalOutputGstPaise = outputCgstPaise + outputSgstPaise + outputIgstPaise;
  const totalInputGstPaise = inputCgstPaise + inputSgstPaise + inputIgstPaise;
  const netGstLiabilityPaise = totalOutputGstPaise - totalInputGstPaise;

  return {
    outputCgstPaise,
    outputSgstPaise,
    outputIgstPaise,
    totalOutputGstPaise,
    inputCgstPaise,
    inputSgstPaise,
    inputIgstPaise,
    totalInputGstPaise,
    netGstLiabilityPaise,
    taxableSalesPaise,
    taxablePurchasesPaise,
  };
}
