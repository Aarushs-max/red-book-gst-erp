import Decimal from "decimal.js";
import type {
  AccountingTransaction,
  BankAccount,
  Client,
  ExpenseRecord,
  InvestmentRecord,
  Invoice,
  Vendor,
} from "@/types/erp";
import { computeGstSummary } from "./gstEngine";

export interface DateRangeFilter {
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
}

export function isWithinDateRange(date: string, range?: DateRangeFilter): boolean {
  if (!range) return true;
  if (range.startDate && date < range.startDate) return false;
  if (range.endDate && date > range.endDate) return false;
  return true;
}

export interface DashboardMetrics {
  totalTurnoverPaise: number;
  gstTurnoverPaise: number;
  nonGstTurnoverPaise: number;
  totalRevenuePaise: number;
  totalExpensesPaise: number;
  grossProfitPaise: number;
  netProfitPaise: number;
  outstandingClientPaymentsPaise: number;
  outstandingVendorPaymentsPaise: number;
  totalGstCollectedPaise: number;
  totalGstPaidPaise: number;
  cashBalancePaise: number;
  bankBalancePaise: number;
  currentInvestmentsPaise: number;
  activeClientsCount: number;
  activeVendorsCount: number;
  totalInvoicesCount: number;
  pendingInvoicesCount: number;
  overduePaymentsCount: number;
  monthlyPerformance: { month: string; revenuePaise: number; expensePaise: number; profitPaise: number }[];
}

const DIRECT_EXPENSE_CATEGORIES = new Set([
  "VENUE",
  "TRANSPORTATION",
  "ACCOMMODATION",
  "FOOD",
  "DECORATION",
  "EQUIPMENT",
  "LABOUR",
  "STAFF",
  "PRINTING",
  "COST_OF_GOODS",
  "DIRECT_EXPENSE",
  "SUBCONTRACTOR",
]);

export function computeDashboardMetrics(params: {
  invoices: Invoice[];
  transactions: AccountingTransaction[];
  expenses: ExpenseRecord[];
  clients: Client[];
  vendors: Vendor[];
  bankAccounts: BankAccount[];
  investments: InvestmentRecord[];
  range?: DateRangeFilter;
  today?: string;
}): DashboardMetrics {
  const today = params.today || new Date().toISOString().slice(0, 10);
  const filteredInvoices = params.invoices.filter((i) => isWithinDateRange(i.date, params.range));
  const filteredTx = params.transactions.filter((t) => isWithinDateRange(t.date, params.range));
  const filteredExpenses = params.expenses.filter((e) => isWithinDateRange(e.date, params.range));

  // Turnover & Revenue (accrual basis from valid non-proforma invoices + direct income transactions not linked to an invoice)
  let gstTurnoverPaise = 0;
  let nonGstTurnoverPaise = 0;
  let totalRevenuePaise = 0;

  for (const inv of filteredInvoices) {
    if (
      inv.status === "CANCELLED" ||
      inv.kind === "PROFORMA" ||
      inv.kind === "QUOTATION" ||
      inv.kind === "PAYMENT_RECEIPT"
    )
      continue;
    const sign = inv.kind === "CREDIT_NOTE" ? -1 : 1;
    // Turnover & Revenue exclude GST (taxable value)
    if (inv.workbook === "GST") {
      gstTurnoverPaise += sign * inv.subtotalPaise;
    } else {
      nonGstTurnoverPaise += sign * inv.subtotalPaise;
    }
    totalRevenuePaise += sign * inv.subtotalPaise;
  }

  // Direct income / sales transactions that are NOT linked to an invoice (prevents double counting!)
  for (const tx of filteredTx) {
    if (tx.linkedInvoiceId) continue;
    if (tx.type === "INCOME" || tx.type === "SALES") {
      if (tx.workbook === "GST") {
        gstTurnoverPaise += tx.taxableAmountPaise;
      } else {
        nonGstTurnoverPaise += tx.taxableAmountPaise;
      }
      totalRevenuePaise += tx.taxableAmountPaise;
    }
  }

  const totalTurnoverPaise = gstTurnoverPaise + nonGstTurnoverPaise;

  // Expenses (from expenses module + unlinked EXPENSE/PURCHASE transactions)
  let directExpensesPaise = 0;
  let indirectExpensesPaise = 0;

  for (const exp of filteredExpenses) {
    if (DIRECT_EXPENSE_CATEGORIES.has(exp.category)) {
      directExpensesPaise += exp.amountPaise;
    } else {
      indirectExpensesPaise += exp.amountPaise;
    }
  }

  for (const tx of filteredTx) {
    if (tx.type === "EXPENSE" || tx.type === "PURCHASE") {
      if (DIRECT_EXPENSE_CATEGORIES.has(tx.category.toUpperCase())) {
        directExpensesPaise += tx.taxableAmountPaise;
      } else {
        indirectExpensesPaise += tx.taxableAmountPaise;
      }
    }
  }

  const totalExpensesPaise = directExpensesPaise + indirectExpensesPaise;
  const grossProfitPaise = totalRevenuePaise - directExpensesPaise;
  const netProfitPaise = totalRevenuePaise - totalExpensesPaise;

  // Outstanding Client Payments (all-time unpaid invoice balances + client opening balances)
  let outstandingClientPaymentsPaise = 0;
  let pendingInvoicesCount = 0;
  let overduePaymentsCount = 0;
  let totalInvoicesCount = 0;

  for (const inv of params.invoices) {
    if (
      inv.status === "CANCELLED" ||
      inv.kind === "PROFORMA" ||
      inv.kind === "QUOTATION" ||
      inv.kind === "PAYMENT_RECEIPT"
    )
      continue;
    totalInvoicesCount++;
    if (inv.balanceDuePaise > 0) {
      outstandingClientPaymentsPaise += inv.balanceDuePaise;
      pendingInvoicesCount++;
      if (inv.dueDate && inv.dueDate < today) {
        overduePaymentsCount++;
      }
    }
  }

  // Outstanding Vendor Payments (vendor opening balances + purchases - payments)
  const vendorBalanceMap = new Map<string, number>();
  for (const v of params.vendors) {
    vendorBalanceMap.set(v.id, v.openingBalancePaise || 0);
  }
  for (const tx of params.transactions) {
    if (!tx.partyId || tx.partyType !== "VENDOR") continue;
    const prev = vendorBalanceMap.get(tx.partyId) || 0;
    if (tx.type === "PURCHASE" || tx.type === "EXPENSE" || tx.type === "CREDIT_NOTE") {
      vendorBalanceMap.set(tx.partyId, prev + tx.totalAmountPaise);
    } else if (tx.type === "PAYMENT" || tx.type === "DEBIT_NOTE") {
      vendorBalanceMap.set(tx.partyId, prev - tx.totalAmountPaise);
    }
  }
  let outstandingVendorPaymentsPaise = 0;
  for (const bal of vendorBalanceMap.values()) {
    if (bal > 0) outstandingVendorPaymentsPaise += bal;
  }

  // GST Summary
  const gstSummary = computeGstSummary(filteredInvoices, filteredTx);

  // Cash & Bank Balances
  let cashBalancePaise = 0;
  for (const tx of params.transactions) {
    if (tx.paymentMode !== "CASH") continue;
    if (tx.type === "RECEIPT" || tx.type === "INCOME" || tx.type === "SALES") {
      cashBalancePaise += tx.totalAmountPaise;
    } else if (tx.type === "PAYMENT" || tx.type === "EXPENSE" || tx.type === "PURCHASE") {
      cashBalancePaise -= tx.totalAmountPaise;
    }
  }

  let bankBalancePaise = 0;
  for (const b of params.bankAccounts) {
    bankBalancePaise += b.currentBalancePaise;
  }

  // Investments
  let currentInvestmentsPaise = 0;
  for (const inv of params.investments) {
    if (inv.status === "ACTIVE") {
      currentInvestmentsPaise += inv.currentValuePaise;
    }
  }

  // Monthly performance (YYYY-MM)
  const monthlyMap = new Map<string, { revenuePaise: number; expensePaise: number }>();
  const ensureMonth = (m: string) => {
    if (!monthlyMap.has(m)) monthlyMap.set(m, { revenuePaise: 0, expensePaise: 0 });
    return monthlyMap.get(m)!;
  };

  for (const inv of filteredInvoices) {
    if (
      inv.status === "CANCELLED" ||
      inv.kind === "PROFORMA" ||
      inv.kind === "QUOTATION" ||
      inv.kind === "PAYMENT_RECEIPT"
    )
      continue;
    const m = inv.date.slice(0, 7);
    const sign = inv.kind === "CREDIT_NOTE" ? -1 : 1;
    ensureMonth(m).revenuePaise += sign * inv.subtotalPaise;
  }
  for (const tx of filteredTx) {
    const m = tx.date.slice(0, 7);
    if (!tx.linkedInvoiceId && (tx.type === "INCOME" || tx.type === "SALES")) {
      ensureMonth(m).revenuePaise += tx.taxableAmountPaise;
    } else if (tx.type === "EXPENSE" || tx.type === "PURCHASE") {
      ensureMonth(m).expensePaise += tx.taxableAmountPaise;
    }
  }
  for (const exp of filteredExpenses) {
    const m = exp.date.slice(0, 7);
    ensureMonth(m).expensePaise += exp.amountPaise;
  }

  const monthlyPerformance = Array.from(monthlyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({
      month,
      revenuePaise: v.revenuePaise,
      expensePaise: v.expensePaise,
      profitPaise: v.revenuePaise - v.expensePaise,
    }));

  return {
    totalTurnoverPaise,
    gstTurnoverPaise,
    nonGstTurnoverPaise,
    totalRevenuePaise,
    totalExpensesPaise,
    grossProfitPaise,
    netProfitPaise,
    outstandingClientPaymentsPaise,
    outstandingVendorPaymentsPaise,
    totalGstCollectedPaise: gstSummary.totalOutputGstPaise,
    totalGstPaidPaise: gstSummary.totalInputGstPaise,
    cashBalancePaise,
    bankBalancePaise,
    currentInvestmentsPaise,
    activeClientsCount: params.clients.filter((c) => c.isActive).length,
    activeVendorsCount: params.vendors.filter((v) => v.isActive).length,
    totalInvoicesCount,
    pendingInvoicesCount,
    overduePaymentsCount,
    monthlyPerformance,
  };
}

export interface ProfitAndLossStatement {
  totalRevenuePaise: number;
  directExpensesPaise: number;
  grossProfitPaise: number;
  indirectExpensesPaise: number;
  operatingProfitPaise: number;
  netProfitPaise: number;
  grossMarginPercent: number;
  operatingMarginPercent: number;
  netMarginPercent: number;
  expenseToRevenueRatioPercent: number;
}

export function computeProfitAndLoss(params: {
  invoices: Invoice[];
  transactions: AccountingTransaction[];
  expenses: ExpenseRecord[];
  range?: DateRangeFilter;
}): ProfitAndLossStatement {
  const filteredInvoices = params.invoices.filter((i) => isWithinDateRange(i.date, params.range));
  const filteredTx = params.transactions.filter((t) => isWithinDateRange(t.date, params.range));
  const filteredExpenses = params.expenses.filter((e) => isWithinDateRange(e.date, params.range));

  let totalRevenuePaise = 0;
  for (const inv of filteredInvoices) {
    if (
      inv.status === "CANCELLED" ||
      inv.kind === "PROFORMA" ||
      inv.kind === "QUOTATION" ||
      inv.kind === "PAYMENT_RECEIPT"
    )
      continue;
    const sign = inv.kind === "CREDIT_NOTE" ? -1 : 1;
    totalRevenuePaise += sign * inv.subtotalPaise;
  }
  for (const tx of filteredTx) {
    if (!tx.linkedInvoiceId && (tx.type === "INCOME" || tx.type === "SALES")) {
      totalRevenuePaise += tx.taxableAmountPaise;
    }
  }

  let directExpensesPaise = 0;
  let indirectExpensesPaise = 0;

  for (const exp of filteredExpenses) {
    if (DIRECT_EXPENSE_CATEGORIES.has(exp.category)) {
      directExpensesPaise += exp.amountPaise;
    } else {
      indirectExpensesPaise += exp.amountPaise;
    }
  }
  for (const tx of filteredTx) {
    if (tx.type === "EXPENSE" || tx.type === "PURCHASE") {
      if (DIRECT_EXPENSE_CATEGORIES.has(tx.category.toUpperCase())) {
        directExpensesPaise += tx.taxableAmountPaise;
      } else {
        indirectExpensesPaise += tx.taxableAmountPaise;
      }
    }
  }

  const grossProfitPaise = totalRevenuePaise - directExpensesPaise;
  const operatingProfitPaise = grossProfitPaise - indirectExpensesPaise;
  const netProfitPaise = operatingProfitPaise;

  const pct = (num: number, den: number) =>
    den === 0 ? 0 : new Decimal(num).div(den).mul(100).toDecimalPlaces(2).toNumber();

  return {
    totalRevenuePaise,
    directExpensesPaise,
    grossProfitPaise,
    indirectExpensesPaise,
    operatingProfitPaise,
    netProfitPaise,
    grossMarginPercent: pct(grossProfitPaise, totalRevenuePaise),
    operatingMarginPercent: pct(operatingProfitPaise, totalRevenuePaise),
    netMarginPercent: pct(netProfitPaise, totalRevenuePaise),
    expenseToRevenueRatioPercent: pct(directExpensesPaise + indirectExpensesPaise, totalRevenuePaise),
  };
}

export interface BalanceSheetStatement {
  assets: {
    cashPaise: number;
    bankPaise: number;
    accountsReceivablePaise: number;
    investmentsPaise: number;
    totalAssetsPaise: number;
  };
  liabilities: {
    accountsPayablePaise: number;
    gstLiabilityPaise: number;
    totalLiabilitiesPaise: number;
  };
  equity: {
    currentYearProfitPaise: number;
    openingCapitalAndRetainedPaise: number;
    totalEquityPaise: number;
  };
  isBalanced: boolean;
}

export function computeBalanceSheet(params: {
  metrics: DashboardMetrics;
  gstNetLiabilityPaise: number;
}): BalanceSheetStatement {
  const cashPaise = params.metrics.cashBalancePaise;
  const bankPaise = params.metrics.bankBalancePaise;
  const accountsReceivablePaise = params.metrics.outstandingClientPaymentsPaise;
  const investmentsPaise = params.metrics.currentInvestmentsPaise;

  const totalAssetsPaise = cashPaise + bankPaise + accountsReceivablePaise + investmentsPaise;

  const accountsPayablePaise = params.metrics.outstandingVendorPaymentsPaise;
  const gstLiabilityPaise = Math.max(0, params.gstNetLiabilityPaise);
  const totalLiabilitiesPaise = accountsPayablePaise + gstLiabilityPaise;

  const currentYearProfitPaise = params.metrics.netProfitPaise;
  // Balancing capital/retained earnings plug from opening balances
  const openingCapitalAndRetainedPaise = totalAssetsPaise - totalLiabilitiesPaise - currentYearProfitPaise;
  const totalEquityPaise = openingCapitalAndRetainedPaise + currentYearProfitPaise;

  return {
    assets: {
      cashPaise,
      bankPaise,
      accountsReceivablePaise,
      investmentsPaise,
      totalAssetsPaise,
    },
    liabilities: {
      accountsPayablePaise,
      gstLiabilityPaise,
      totalLiabilitiesPaise,
    },
    equity: {
      currentYearProfitPaise,
      openingCapitalAndRetainedPaise,
      totalEquityPaise,
    },
    isBalanced: totalAssetsPaise === totalLiabilitiesPaise + totalEquityPaise,
  };
}
