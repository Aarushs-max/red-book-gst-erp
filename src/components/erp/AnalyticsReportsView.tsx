"use client";

import React, { useMemo } from "react";
import { Sparkles } from "lucide-react";
import { useErp } from "@/context/ErpContext";
import { computeGstSummary } from "@/lib/accounting/gstEngine";
import {
  computeBalanceSheet,
  computeDashboardMetrics,
  computeProfitAndLoss,
} from "@/lib/accounting/ledgerEngine";
import { formatINR } from "@/lib/accounting/money";

export function AnalyticsReportsView() {
  const { invoices, transactions, expenses, clients, vendors, bankAccounts, investments } = useErp();

  const gstSummary = useMemo(() => computeGstSummary(invoices, transactions), [invoices, transactions]);
  const pnl = useMemo(
    () => computeProfitAndLoss({ invoices, transactions, expenses }),
    [invoices, transactions, expenses]
  );
  const metrics = useMemo(
    () =>
      computeDashboardMetrics({
        invoices,
        transactions,
        expenses,
        clients,
        vendors,
        bankAccounts,
        investments,
      }),
    [invoices, transactions, expenses, clients, vendors, bankAccounts, investments]
  );
  const balanceSheet = useMemo(
    () =>
      computeBalanceSheet({
        metrics,
        gstNetLiabilityPaise: gstSummary.netGstLiabilityPaise,
      }),
    [metrics, gstSummary.netGstLiabilityPaise]
  );

  // Read-only AI Business Insights computed from actual records
  const insights = useMemo(() => {
    const list: string[] = [];
    if (metrics.overduePaymentsCount > 0) {
      list.push(
        `${metrics.overduePaymentsCount} invoice(s) are overdue totaling ${formatINR(
          metrics.outstandingClientPaymentsPaise
        )} in receivables.`
      );
    }
    if (pnl.expenseToRevenueRatioPercent > 75) {
      list.push(
        `Expense-to-revenue ratio is ${pnl.expenseToRevenueRatioPercent}% — review operating overheads.`
      );
    }
    if (gstSummary.netGstLiabilityPaise > 0) {
      list.push(
        `Estimated Net GST Payable is ${formatINR(gstSummary.netGstLiabilityPaise)} (Output minus Input ITC).`
      );
    }
    if (list.length === 0) {
      list.push("Financial health looks steady. No overdue alerts or expense anomalies detected.");
    }
    return list;
  }, [metrics, pnl, gstSummary]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Financial Analytics & GST Reports</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Profit & Loss, Profitability Ratios, Double-Entry Balance Sheet, and GST Reconciliation Summary
        </p>
      </div>

      {/* AI Insights Banner (Read-Only) */}
      <div className="bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900 rounded-xl p-4 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold text-indigo-800 dark:text-indigo-300">
          <Sparkles className="w-4 h-4" /> Automated Financial Insights (Read-Only — Never Modifies Records)
        </div>
        <ul className="list-disc pl-5 text-xs text-indigo-900 dark:text-indigo-200 space-y-1">
          {insights.map((msg, idx) => (
            <li key={idx}>{msg}</li>
          ))}
        </ul>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* GST Summary Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
          <h3 className="text-sm font-bold">GST Return Preparation Summary</h3>
          <div className="space-y-2 font-mono">
            <div className="flex justify-between">
              <span className="text-slate-500">Taxable Sales (Output):</span>
              <span>{formatINR(gstSummary.taxableSalesPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Output CGST + SGST + IGST:</span>
              <span className="font-bold text-violet-600">{formatINR(gstSummary.totalOutputGstPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Input Tax Credit (ITC):</span>
              <span className="font-bold text-emerald-600">- {formatINR(gstSummary.totalInputGstPaise)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-sm font-bold">
              <span>Net GST Liability:</span>
              <span>{formatINR(gstSummary.netGstLiabilityPaise)}</span>
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            Note: Export structured GST reports for reconciliation before filing on the official GST portal.
          </p>
        </div>

        {/* Profit & Loss Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
          <h3 className="text-sm font-bold">Profit & Loss & Profitability Ratios</h3>
          <div className="space-y-2 font-mono">
            <div className="flex justify-between">
              <span className="text-slate-500">Total Revenue (Excl. GST):</span>
              <span>{formatINR(pnl.totalRevenuePaise)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Direct Expenses:</span>
              <span>- {formatINR(pnl.directExpensesPaise)}</span>
            </div>
            <div className="flex justify-between font-semibold">
              <span>Gross Profit ({pnl.grossMarginPercent}%):</span>
              <span>{formatINR(pnl.grossProfitPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Indirect / Operating Expenses:</span>
              <span>- {formatINR(pnl.indirectExpensesPaise)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-sm font-bold">
              <span>Net Profit ({pnl.netMarginPercent}%):</span>
              <span className={pnl.netProfitPaise >= 0 ? "text-emerald-600" : "text-rose-600"}>
                {formatINR(pnl.netProfitPaise)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Balance Sheet */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">Balance Sheet (Double-Entry)</h3>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
              balanceSheet.isBalanced
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                : "bg-rose-100 text-rose-700"
            }`}
          >
            {balanceSheet.isBalanced ? "BALANCED (Assets = Liabilities + Equity)" : "UNBALANCED"}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 font-mono">
          <div className="space-y-2">
            <div className="font-sans font-bold text-slate-500 uppercase text-[11px]">Assets</div>
            <div className="flex justify-between">
              <span>Cash in Hand:</span>
              <span>{formatINR(balanceSheet.assets.cashPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span>Bank Balances:</span>
              <span>{formatINR(balanceSheet.assets.bankPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span>Accounts Receivable:</span>
              <span>{formatINR(balanceSheet.assets.accountsReceivablePaise)}</span>
            </div>
            <div className="flex justify-between">
              <span>Company Investments:</span>
              <span>{formatINR(balanceSheet.assets.investmentsPaise)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 font-bold text-sm">
              <span>Total Assets:</span>
              <span>{formatINR(balanceSheet.assets.totalAssetsPaise)}</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-sans font-bold text-slate-500 uppercase text-[11px]">Liabilities & Equity</div>
            <div className="flex justify-between">
              <span>Accounts Payable:</span>
              <span>{formatINR(balanceSheet.liabilities.accountsPayablePaise)}</span>
            </div>
            <div className="flex justify-between">
              <span>GST Liability Payable:</span>
              <span>{formatINR(balanceSheet.liabilities.gstLiabilityPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span>Opening Capital & Retained Earnings:</span>
              <span>{formatINR(balanceSheet.equity.openingCapitalAndRetainedPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span>Current-Year Profit:</span>
              <span>{formatINR(balanceSheet.equity.currentYearProfitPaise)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 font-bold text-sm">
              <span>Total Liabilities + Equity:</span>
              <span>
                {formatINR(balanceSheet.liabilities.totalLiabilitiesPaise + balanceSheet.equity.totalEquityPaise)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
