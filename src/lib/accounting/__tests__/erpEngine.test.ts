import { describe, expect, it } from "vitest";
import {
  calculateInvoiceLineItem,
  calculateInvoiceTotals,
  computeGstSummary,
  isInterStateSupply,
} from "@/lib/accounting/gstEngine";
import {
  computeBalanceSheet,
  computeDashboardMetrics,
  computeProfitAndLoss,
} from "@/lib/accounting/ledgerEngine";
import { getIndianFinancialYear, rupeesToPaise } from "@/lib/accounting/money";
import { extractStateCodeFromGstin, validateGstinFormat } from "@/lib/accounting/indianStates";
import {
  DEMO_BANK_ACCOUNTS,
  DEMO_CLIENTS,
  DEMO_EXPENSES,
  DEMO_INVESTMENTS,
  DEMO_INVOICES,
  DEMO_TRANSACTIONS,
  DEMO_VENDORS,
} from "@/lib/demo/demoSeed";

describe("Indian GST & Money Engine", () => {
  it("calculates intra-state 18% GST on ₹10,000 as CGST ₹900 + SGST ₹900 = ₹11,800", () => {
    const item = calculateInvoiceLineItem(
      {
        id: "1",
        description: "Consulting",
        hsnSac: "998314",
        quantity: 1,
        unit: "Service",
        ratePaise: rupeesToPaise(10000),
        gstRatePercent: 18,
        supplyMode: "REGULAR",
        isTaxInclusive: false,
      },
      { workbook: "GST", isInterState: false }
    );
    expect(item.taxableAmountPaise).toBe(1000000);
    expect(item.cgstPaise).toBe(90000);
    expect(item.sgstPaise).toBe(90000);
    expect(item.igstPaise).toBe(0);
    expect(item.totalPaise).toBe(1180000);
  });

  it("calculates inter-state 18% GST on ₹10,000 as IGST ₹1,800 = ₹11,800", () => {
    expect(isInterStateSupply("27", "29")).toBe(true);
    const item = calculateInvoiceLineItem(
      {
        id: "2",
        description: "Consulting",
        hsnSac: "998314",
        quantity: 1,
        unit: "Service",
        ratePaise: rupeesToPaise(10000),
        gstRatePercent: 18,
        supplyMode: "REGULAR",
        isTaxInclusive: false,
      },
      { workbook: "GST", isInterState: true }
    );
    expect(item.cgstPaise).toBe(0);
    expect(item.sgstPaise).toBe(0);
    expect(item.igstPaise).toBe(180000);
    expect(item.totalPaise).toBe(1180000);
  });

  it("handles GST-inclusive pricing accurately without floating-point drift", () => {
    const item = calculateInvoiceLineItem(
      {
        id: "3",
        description: "Inclusive Package",
        hsnSac: "998596",
        quantity: 1,
        unit: "Nos",
        ratePaise: rupeesToPaise(11800),
        gstRatePercent: 18,
        supplyMode: "REGULAR",
        isTaxInclusive: true,
      },
      { workbook: "GST", isInterState: false }
    );
    expect(item.taxableAmountPaise).toBe(1000000);
    expect(item.cgstPaise).toBe(90000);
    expect(item.sgstPaise).toBe(90000);
    expect(item.totalPaise).toBe(1180000);
  });

  it("forces 0% GST in NON_GST workbook or EXEMPT/ZERO_RATED modes", () => {
    const nonGst = calculateInvoiceLineItem(
      {
        id: "4",
        description: "Reimbursement",
        hsnSac: "",
        quantity: 2,
        unit: "Nos",
        ratePaise: 50000,
        gstRatePercent: 18,
        supplyMode: "REGULAR",
        isTaxInclusive: false,
      },
      { workbook: "NON_GST", isInterState: false }
    );
    expect(nonGst.cgstPaise + nonGst.sgstPaise + nonGst.igstPaise).toBe(0);
    expect(nonGst.totalPaise).toBe(100000);
  });

  it("computes Indian Financial Year (April to March) and validates GSTIN", () => {
    expect(getIndianFinancialYear("2026-04-01")).toBe("2026-27");
    expect(getIndianFinancialYear("2027-03-31")).toBe("2026-27");
    expect(getIndianFinancialYear("2026-03-31")).toBe("2025-26");
    expect(validateGstinFormat("27AABCR1234F1Z5")).toBe(true);
    expect(extractStateCodeFromGstin("29AABCT4455M1Z9")).toBe("29");
  });
});

describe("Ledger, P&L, and Balance Sheet Engine", () => {
  it("computes invoice totals, GST summary, P&L, and a balanced Balance Sheet", () => {
    const totals = calculateInvoiceTotals(DEMO_INVOICES[0].items, true);
    expect(totals.grandTotalPaise).toBe(29500000);

    const gst = computeGstSummary(DEMO_INVOICES, DEMO_TRANSACTIONS);
    // Output GST: 45,00,000 + 27,00,000 = 72,00,000; Input GST: 14,40,000
    expect(gst.totalOutputGstPaise).toBe(7200000);
    expect(gst.totalInputGstPaise).toBe(1440000);
    expect(gst.netGstLiabilityPaise).toBe(5760000);

    const metrics = computeDashboardMetrics({
      invoices: DEMO_INVOICES,
      transactions: DEMO_TRANSACTIONS,
      expenses: DEMO_EXPENSES,
      clients: DEMO_CLIENTS,
      vendors: DEMO_VENDORS,
      bankAccounts: DEMO_BANK_ACCOUNTS,
      investments: DEMO_INVESTMENTS,
      today: "2026-12-29",
    });
    expect(metrics.totalTurnoverPaise).toBe(40000000); // ₹4,00,000 taxable
    expect(metrics.outstandingClientPaymentsPaise).toBe(17700000);

    const pnl = computeProfitAndLoss({
      invoices: DEMO_INVOICES,
      transactions: DEMO_TRANSACTIONS,
      expenses: DEMO_EXPENSES,
    });
    expect(pnl.totalRevenuePaise).toBe(40000000);
    expect(pnl.netProfitPaise).toBe(40000000 - (8000000 + 1250000 + 4500000));

    const bs = computeBalanceSheet({
      metrics,
      gstNetLiabilityPaise: gst.netGstLiabilityPaise,
    });
    expect(bs.isBalanced).toBe(true);
    expect(bs.assets.totalAssetsPaise).toBe(
      bs.liabilities.totalLiabilitiesPaise + bs.equity.totalEquityPaise
    );
  });
});
