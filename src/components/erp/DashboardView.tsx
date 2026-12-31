"use client";

import React, { useMemo, useState } from "react";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Landmark,
  FileText,
  Users,
  Building2,
  AlertCircle,
  PiggyBank,
  Receipt,
  BellRing,
  ArrowRight,
  Volume2,
} from "lucide-react";
import { useErp } from "@/context/ErpContext";
import { computeDashboardMetrics, type DateRangeFilter } from "@/lib/accounting/ledgerEngine";
import { formatINR, getFinancialYearDateRange, paiseToRupees } from "@/lib/accounting/money";

type PeriodPreset = "DAILY" | "WEEKLY" | "MONTHLY" | "FY" | "CUSTOM";

export function DashboardView({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const { invoices, transactions, expenses, clients, vendors, bankAccounts, investments, reminders, activeFy } =
    useErp();
  const [preset, setPreset] = useState<PeriodPreset>("FY");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);

  const today = new Date().toISOString().slice(0, 10);

  const range: DateRangeFilter | undefined = useMemo(() => {
    const now = new Date();
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    if (preset === "DAILY") {
      const t = iso(now);
      return { startDate: t, endDate: t };
    }
    if (preset === "WEEKLY") {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      return { startDate: iso(start), endDate: iso(now) };
    }
    if (preset === "MONTHLY") {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return { startDate: iso(start), endDate: iso(now) };
    }
    if (preset === "FY") {
      const fy = getFinancialYearDateRange(activeFy);
      return { startDate: fy.start, endDate: fy.end };
    }
    if (preset === "CUSTOM") {
      return {
        startDate: customStart || undefined,
        endDate: customEnd || undefined,
      };
    }
    return undefined;
  }, [preset, customStart, customEnd, activeFy]);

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
        range,
        today,
      }),
    [invoices, transactions, expenses, clients, vendors, bankAccounts, investments, range, today]
  );

  // Unpaid invoices with reminderDate or overdue dueDate (auto-clears when balanceDuePaise === 0)
  const collectionReminders = useMemo(() => {
    return invoices
      .filter((inv) => inv.status !== "CANCELLED" && inv.kind !== "PROFORMA" && inv.balanceDuePaise > 0)
      .filter((inv) => Boolean(inv.reminderDate) || (inv.dueDate && inv.dueDate <= today))
      .sort((a, b) => (a.reminderDate || a.dueDate).localeCompare(b.reminderDate || b.dueDate));
  }, [invoices, today]);

  // PA System Asset Revenue (Period & Full Financial Year)
  const paSystemStats = useMemo(() => {
    const fyRange = getFinancialYearDateRange(activeFy);
    let periodTaxablePaise = 0;
    let periodWithGstPaise = 0;
    let fyTaxablePaise = 0;
    let fyCollectedPaise = 0;
    let fyBillCount = 0;

    for (const inv of invoices) {
      if (inv.status === "CANCELLED" || inv.kind === "PROFORMA" || inv.kind === "PAYMENT_RECEIPT") continue;
      const sign = inv.kind === "CREDIT_NOTE" ? -1 : 1;
      const paItems = inv.items.filter(
        (it) => it.isPaSystem || it.description.toLowerCase().includes("pa system")
      );
      const isWholePa = Boolean(inv.isPaSystem);
      if (!isWholePa && paItems.length === 0) continue;

      const taxable = isWholePa
        ? inv.subtotalPaise
        : paItems.reduce((a, b) => a + b.taxableAmountPaise, 0);
      const totalWithGst = isWholePa
        ? inv.grandTotalPaise
        : paItems.reduce((a, b) => a + b.totalPaise, 0);

      const inPeriod =
        (!range?.startDate || inv.date >= range.startDate) &&
        (!range?.endDate || inv.date <= range.endDate);
      if (inPeriod) {
        periodTaxablePaise += sign * taxable;
        periodWithGstPaise += sign * totalWithGst;
      }

      if (inv.date >= fyRange.start && inv.date <= fyRange.end) {
        fyBillCount++;
        fyTaxablePaise += sign * taxable;
        if (inv.grandTotalPaise > 0) {
          const ratio = totalWithGst / inv.grandTotalPaise;
          fyCollectedPaise += Math.round(inv.paidAmountPaise * ratio);
        }
      }
    }
    return { periodTaxablePaise, periodWithGstPaise, fyTaxablePaise, fyCollectedPaise, fyBillCount };
  }, [invoices, range, activeFy]);
  const pendingGeneralReminders = useMemo(
    () => reminders.filter((r) => r.status === "PENDING").sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [reminders]
  );

  // Total TDS across active invoices in range
  const totalTdsPaise = useMemo(() => {
    return invoices
      .filter((inv) => inv.status !== "CANCELLED" && inv.kind !== "PROFORMA" && inv.kind !== "QUOTATION")
      .filter((inv) => (!range?.startDate || inv.date >= range.startDate) && (!range?.endDate || inv.date <= range.endDate))
      .reduce((acc, inv) => acc + (inv.internalTdsPaise || 0), 0);
  }, [invoices, range]);

  const kpiCards = [
    {
      label: "Total Turnover",
      value: formatINR(metrics.totalTurnoverPaise),
      sub: `GST: ${formatINR(metrics.gstTurnoverPaise, false)} | Non-GST: ${formatINR(metrics.nonGstTurnoverPaise, false)}`,
      icon: TrendingUp,
      color: "text-blue-600 dark:text-blue-400",
    },
    {
      label: "Total Revenue",
      value: formatINR(metrics.totalRevenuePaise),
      sub: "Accrual revenue (excl. GST)",
      icon: Receipt,
      color: "text-indigo-600 dark:text-indigo-400",
    },
    {
      label: "Total Expenses",
      value: formatINR(metrics.totalExpensesPaise),
      sub: "Direct + Operating expenses",
      icon: TrendingDown,
      color: "text-rose-600 dark:text-rose-400",
    },
    {
      label: "Gross Profit",
      value: formatINR(metrics.grossProfitPaise),
      sub: "Revenue minus direct costs",
      icon: TrendingUp,
      color: "text-emerald-600 dark:text-emerald-400",
    },
    {
      label: "Net Profit",
      value: formatINR(metrics.netProfitPaise),
      sub: "Bottom-line profit for period",
      icon: TrendingUp,
      color: metrics.netProfitPaise >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600",
    },
    {
      label: "Client Receivables",
      value: formatINR(metrics.outstandingClientPaymentsPaise),
      sub: `${metrics.pendingInvoicesCount} pending | ${metrics.overduePaymentsCount} overdue`,
      icon: AlertCircle,
      color: "text-amber-600 dark:text-amber-400",
    },
    {
      label: "Vendor Payables",
      value: formatINR(metrics.outstandingVendorPaymentsPaise),
      sub: "Remaining vendor payments",
      icon: Building2,
      color: "text-orange-600 dark:text-orange-400",
    },
    {
      label: "GST Collected (Output)",
      value: formatINR(metrics.totalGstCollectedPaise),
      sub: `GST Paid (Input): ${formatINR(metrics.totalGstPaidPaise)}`,
      icon: FileText,
      color: "text-violet-600 dark:text-violet-400",
    },
    {
      label: "Total TDS (Private)",
      value: formatINR(totalTdsPaise),
      sub: "TDS deducted across bills in period",
      icon: Receipt,
      color: "text-amber-700 dark:text-amber-400",
    },
    {
      label: "Cash Balance",
      value: formatINR(metrics.cashBalancePaise),
      sub: "Cash book net balance",
      icon: Wallet,
      color: "text-teal-600 dark:text-teal-400",
    },
    {
      label: "Bank Balance",
      value: formatINR(metrics.bankBalancePaise),
      sub: `${bankAccounts.length} linked bank account(s)`,
      icon: Landmark,
      color: "text-sky-600 dark:text-sky-400",
    },
    {
      label: "Current Investments",
      value: formatINR(metrics.currentInvestmentsPaise),
      sub: `${investments.filter((i) => i.status === "ACTIVE").length} active investment(s)`,
      icon: PiggyBank,
      color: "text-emerald-600 dark:text-emerald-400",
    },
    {
      label: "Active Parties & Invoices",
      value: `${metrics.activeClientsCount} Clients / ${metrics.activeVendorsCount} Vendors`,
      sub: `${metrics.totalInvoicesCount} total invoices generated`,
      icon: Users,
      color: "text-slate-700 dark:text-slate-300",
    },
  ];

  // Chart calculations
  const chartData = metrics.monthlyPerformance;
  const maxVal = Math.max(10000, ...chartData.map((m) => Math.max(m.revenuePaise, m.expensePaise)));
  const svgW = 680;
  const svgH = 220;
  const padL = 54;
  const padR = 20;
  const padT = 18;
  const padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const getX = (idx: number) =>
    chartData.length <= 1 ? padL + plotW / 2 : padL + (idx / (chartData.length - 1)) * plotW;
  const getY = (val: number) => padT + plotH - Math.max(0, Math.min(1, val / maxVal)) * plotH;

  const revPoints = chartData.map((d, i) => `${getX(i)},${getY(d.revenuePaise)}`).join(" ");
  const expPoints = chartData.map((d, i) => `${getX(i)},${getY(d.expensePaise)}`).join(" ");
  const revArea =
    chartData.length > 0
      ? `${padL},${padT + plotH} ${revPoints} ${getX(chartData.length - 1)},${padT + plotH}`
      : "";

  return (
    <div className="space-y-6">
      {/* Header & Period Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Executive Business Dashboard</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Live figures computed directly from Cloud Firestore records • FY {activeFy}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(["DAILY", "WEEKLY", "MONTHLY", "FY", "CUSTOM"] as PeriodPreset[]).map((p) => (
            <button
              key={p}
              onClick={() => setPreset(p)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                preset === p
                  ? "bg-blue-700 text-white"
                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              {p === "FY" ? `FY ${activeFy}` : p.charAt(0) + p.slice(1).toLowerCase()}
            </button>
          ))}
          {preset === "CUSTOM" && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          )}
        </div>
      </div>

      {/* Payment Collection Reminders Alert Banner */}
      {(collectionReminders.length > 0 || pendingGeneralReminders.length > 0) && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
              <BellRing className="w-4 h-4" />
              Payment Collection & Due Reminders ({collectionReminders.length + pendingGeneralReminders.length})
            </div>
            <button
              onClick={() => onNavigate("invoices")}
              className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1 hover:underline cursor-pointer"
            >
              Collect Payments <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
            {collectionReminders.slice(0, 4).map((inv) => {
              const remDate = inv.reminderDate || inv.dueDate;
              const isPast = remDate <= today;
              return (
                <div
                  key={inv.id}
                  className="bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-900/60 rounded-lg px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">
                      Collect {formatINR(inv.balanceDuePaise)} from {inv.clientName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {inv.invoiceNumber} • Reminder: {remDate}{" "}
                      {isPast && <span className="text-rose-600 font-bold">(Action Due)</span>}
                    </div>
                  </div>
                  <button
                    onClick={() => onNavigate("invoices")}
                    className="px-2.5 py-1 rounded-md bg-amber-600 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                  >
                    Collect
                  </button>
                </div>
              );
            })}
            {pendingGeneralReminders.slice(0, 2).map((r) => (
              <div
                key={r.id}
                className="bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-900/60 rounded-lg px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold truncate">{r.title}</div>
                  <div className="text-[11px] text-slate-500">Due: {r.dueDate}</div>
                </div>
                <button
                  onClick={() => onNavigate("investments")}
                  className="px-2.5 py-1 rounded-md bg-slate-800 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                >
                  View
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick Actions */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => onNavigate("invoices")}
          className="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
        >
          + Create Invoice
        </button>
        <button
          onClick={() => onNavigate("workbooks")}
          className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
        >
          + Record Transaction
        </button>
        <button
          onClick={() => onNavigate("clients")}
          className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
        >
          + Add Client / Vendor
        </button>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</span>
                <Icon className={`w-4 h-4 ${card.color}`} />
              </div>
              <div className="mt-2 text-lg font-bold text-slate-900 dark:text-white truncate">{card.value}</div>
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">{card.sub}</div>
            </div>
          );
        })}
      </div>

      {/* PA System Asset Collection & Annual Business */}
      <div className="bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/60 rounded-xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
              <Volume2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                PA System Asset Collection & Annual Business
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Tracks revenue generated by your PA System across bills (FY {activeFy})
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
            {paSystemStats.fyBillCount} PA System Bill(s) in FY {activeFy}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
            <div className="text-slate-500">Selected Period (Taxable)</div>
            <div className="text-base font-bold font-mono mt-1 text-indigo-700 dark:text-indigo-300">
              {formatINR(paSystemStats.periodTaxablePaise)}
            </div>
            <div className="text-[11px] text-slate-400">
              Incl. GST: {formatINR(paSystemStats.periodWithGstPaise, false)}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
            <div className="text-slate-500">Full Year Business (FY {activeFy})</div>
            <div className="text-base font-bold font-mono mt-1 text-slate-900 dark:text-white">
              {formatINR(paSystemStats.fyTaxablePaise)}
            </div>
            <div className="text-[11px] text-slate-400">Annual PA System revenue</div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60">
            <div className="text-slate-500">PA System Collected (FY {activeFy})</div>
            <div className="text-base font-bold font-mono mt-1 text-emerald-600">
              {formatINR(paSystemStats.fyCollectedPaise)}
            </div>
            <div className="text-[11px] text-slate-400">Payments received on PA bills</div>
          </div>
        </div>
      </div>

      {/* Revenue & Expense Trend Graph */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Revenue Growth & Monthly Business Performance
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Visual trend of Revenue vs Expenses (hover any point for exact figures)
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-1.5 rounded-full bg-blue-600 inline-block" /> Revenue
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-1.5 rounded-full bg-rose-500 inline-block" /> Expenses
            </span>
          </div>
        </div>

        {chartData.length === 0 ? (
          <p className="text-xs text-slate-400 py-10 text-center">
            No transactions or invoices recorded in this date range yet.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="w-full overflow-x-auto">
              <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full min-w-[460px] h-56 select-none">
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563eb" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#2563eb" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {/* Horizontal Gridlines */}
                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                  const y = padT + plotH * (1 - t);
                  const labelVal = Math.round((paiseToRupees(maxVal) * t) / 1000);
                  return (
                    <g key={t}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={svgW - padR}
                        y2={y}
                        stroke="currentColor"
                        className="text-slate-200 dark:text-slate-800"
                        strokeDasharray="3 3"
                      />
                      <text
                        x={padL - 8}
                        y={y + 3}
                        textAnchor="end"
                        className="fill-slate-400 text-[10px] font-mono"
                      >
                        ₹{labelVal}k
                      </text>
                    </g>
                  );
                })}

                {/* Revenue Area & Line */}
                {chartData.length > 1 && <polygon points={revArea} fill="url(#revGrad)" />}
                {chartData.length > 1 && (
                  <polyline fill="none" stroke="#2563eb" strokeWidth="2.5" points={revPoints} />
                )}
                {chartData.length > 1 && (
                  <polyline fill="none" stroke="#f43f5e" strokeWidth="2" strokeDasharray="4 2" points={expPoints} />
                )}

                {/* Data Points & X-Axis Labels */}
                {chartData.map((d, idx) => {
                  const x = getX(idx);
                  const yRev = getY(d.revenuePaise);
                  const yExp = getY(d.expensePaise);
                  const active = hoveredMonthIdx === idx;
                  return (
                    <g
                      key={d.month}
                      onMouseEnter={() => setHoveredMonthIdx(idx)}
                      onMouseLeave={() => setHoveredMonthIdx(null)}
                      className="cursor-pointer"
                    >
                      <rect x={x - 20} y={padT} width={40} height={plotH} fill="transparent" />
                      <circle cx={x} cy={yRev} r={active ? 6 : 4} fill="#2563eb" stroke="#fff" strokeWidth="1.5" />
                      <circle cx={x} cy={yExp} r={active ? 5 : 3.5} fill="#f43f5e" stroke="#fff" strokeWidth="1.5" />
                      <text
                        x={x}
                        y={svgH - 8}
                        textAnchor="middle"
                        className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                      >
                        {d.month}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Active Hover Summary Strip */}
            {hoveredMonthIdx !== null && chartData[hoveredMonthIdx] && (
              <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono font-bold">{chartData[hoveredMonthIdx].month}</span>
                <span className="text-blue-600 font-semibold">
                  Revenue: {formatINR(chartData[hoveredMonthIdx].revenuePaise)}
                </span>
                <span className="text-rose-600 font-semibold">
                  Expenses: {formatINR(chartData[hoveredMonthIdx].expensePaise)}
                </span>
                <span
                  className={
                    chartData[hoveredMonthIdx].profitPaise >= 0
                      ? "text-emerald-600 font-bold"
                      : "text-rose-600 font-bold"
                  }
                >
                  Net Profit: {formatINR(chartData[hoveredMonthIdx].profitPaise)}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
