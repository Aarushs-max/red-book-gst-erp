"use client";

import React, { useMemo, useState } from "react";
import { Download, Plus, Search, Trash2 } from "lucide-react";
import { useErp } from "@/context/ErpContext";
import { formatINR, getIndianFinancialYear, paiseToRupees, rupeesToPaise } from "@/lib/accounting/money";
import { exportTransactionsToExcel } from "@/lib/export/excelExport";
import type { AccountingTransaction, PaymentMode, TransactionType, WorkbookType } from "@/types/erp";

const TX_TYPES: TransactionType[] = [
  "INCOME",
  "EXPENSE",
  "SALES",
  "PURCHASE",
  "RECEIPT",
  "PAYMENT",
  "JOURNAL",
  "DEBIT_NOTE",
  "CREDIT_NOTE",
  "TRANSFER",
];

const PAYMENT_MODES: PaymentMode[] = ["BANK", "CASH", "UPI", "NEFT_RTGS", "CHEQUE", "CARD", "OTHER"];

export function WorkbooksView() {
  const {
    transactions,
    clients,
    vendors,
    bankAccounts,
    saveRecord,
    removeRecord,
    allocateNumber,
    canWriteFinancials,
    isAdmin,
    user,
  } = useErp();

  const [workbook, setWorkbook] = useState<WorkbookType>("GST");
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [showForm, setShowForm] = useState(false);

  // Form state
  const [type, setType] = useState<TransactionType>("EXPENSE");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [partyType, setPartyType] = useState<"CLIENT" | "VENDOR" | "INTERNAL">("VENDOR");
  const [partyId, setPartyId] = useState("");
  const [partyName, setPartyName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("OPERATING");
  const [taxableRupees, setTaxableRupees] = useState("");
  const [gstRate, setGstRate] = useState(18);
  const [isInterState, setIsInterState] = useState(false);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("BANK");
  const [bankAccountId, setBankAccountId] = useState(bankAccounts[0]?.id || "");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return transactions
      .filter((t) => t.workbook === workbook)
      .filter((t) => (typeFilter === "ALL" ? true : t.type === typeFilter))
      .filter((t) => {
        if (!searchTerm.trim()) return true;
        const q = searchTerm.toLowerCase();
        return (
          t.transactionNumber.toLowerCase().includes(q) ||
          t.partyName.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.referenceNumber.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, workbook, typeFilter, searchTerm]);

  const handlePartySelect = (id: string) => {
    setPartyId(id);
    if (partyType === "CLIENT") {
      const c = clients.find((x) => x.id === id);
      if (c) setPartyName(c.companyName);
    } else if (partyType === "VENDOR") {
      const v = vendors.find((x) => x.id === id);
      if (v) setPartyName(v.vendorName);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const taxablePaise = rupeesToPaise(taxableRupees);
    if (taxablePaise <= 0) {
      setFormError("Amount must be greater than zero.");
      return;
    }
    if (!partyName.trim()) {
      setFormError("Party name is required.");
      return;
    }

    // Duplicate check on referenceNumber + date + amount
    if (referenceNumber.trim()) {
      const dup = transactions.find(
        (t) =>
          t.workbook === workbook &&
          t.referenceNumber.trim().toLowerCase() === referenceNumber.trim().toLowerCase() &&
          t.date === date &&
          t.taxableAmountPaise === taxablePaise
      );
      if (dup) {
        setFormError(`Duplicate entry detected: ${dup.transactionNumber} has the same reference, date, and amount.`);
        return;
      }
    }

    setSaving(true);
    try {
      const effectiveGst = workbook === "GST" ? gstRate : 0;
      const totalTaxPaise = Math.round((taxablePaise * effectiveGst) / 100);
      const cgstPaise = isInterState ? 0 : Math.floor(totalTaxPaise / 2);
      const sgstPaise = isInterState ? 0 : totalTaxPaise - cgstPaise;
      const igstPaise = isInterState ? totalTaxPaise : 0;
      const totalAmountPaise = taxablePaise + totalTaxPaise;

      const txNumber = await allocateNumber(`tx_${workbook}`, workbook === "GST" ? "TXG-" : "TXN-");
      const now = new Date().toISOString();
      const record: AccountingTransaction = {
        id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        transactionNumber: txNumber,
        workbook,
        type,
        date,
        financialYear: getIndianFinancialYear(date),
        partyId: partyId || undefined,
        partyType,
        partyName: partyName.trim(),
        description: description.trim() || `${type} entry`,
        category: category.trim().toUpperCase(),
        amountPaise: taxablePaise,
        taxableAmountPaise: taxablePaise,
        gstRatePercent: effectiveGst,
        cgstPaise,
        sgstPaise,
        igstPaise,
        totalAmountPaise,
        paymentMode,
        bankAccountId: paymentMode === "BANK" ? bankAccountId || undefined : undefined,
        referenceNumber: referenceNumber.trim() || txNumber,
        isGstApplicable: workbook === "GST" && effectiveGst > 0,
        isInputGst: workbook === "GST" && (type === "PURCHASE" || type === "EXPENSE"),
        reconciled: false,
        createdBy: user?.uid || "sandbox",
        createdAt: now,
        updatedAt: now,
      };

      await saveRecord("transactions", record, true, `Recorded ${workbook} ${type} ${txNumber}`);
      setShowForm(false);
      setTaxableRupees("");
      setDescription("");
      setReferenceNumber("");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save transaction.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Accounting Workbooks</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Strictly separated GST & Non-GST ledgers with audit trail and duplicate protection
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => exportTransactionsToExcel(filtered, `RedBook_${workbook}_Workbook.xlsx`)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export Excel
          </button>
          {canWriteFinancials && (
            <button
              onClick={() => setShowForm(!showForm)}
              className="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> New {workbook === "GST" ? "GST" : "Non-GST"} Entry
            </button>
          )}
        </div>
      </div>

      {/* Workbook Switcher */}
      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(["GST", "NON_GST"] as WorkbookType[]).map((wb) => (
          <button
            key={wb}
            onClick={() => setWorkbook(wb)}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              workbook === wb
                ? wb === "GST"
                  ? "bg-blue-700 text-white"
                  : "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900"
                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            {wb === "GST" ? "WORKBOOK A: GST ACCOUNTING" : "WORKBOOK B: NON-GST ACCOUNTING"}
          </button>
        ))}
      </div>

      {/* Add Transaction Form */}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">New {workbook} Accounting Entry</h3>
            <button type="button" onClick={() => setShowForm(false)} className="text-xs text-slate-400">
              Cancel
            </button>
          </div>
          {formError && (
            <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 text-xs">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block mb-1 font-medium">Entry Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as TransactionType)}
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              >
                {TX_TYPES.map((t) => (
                  <option key={t} value={t} className="dark:bg-slate-900">
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block mb-1 font-medium">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div>
              <label className="block mb-1 font-medium">Party Category</label>
              <select
                value={partyType}
                onChange={(e) => {
                  setPartyType(e.target.value as "CLIENT" | "VENDOR" | "INTERNAL");
                  setPartyId("");
                }}
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              >
                <option value="VENDOR" className="dark:bg-slate-900">Vendor</option>
                <option value="CLIENT" className="dark:bg-slate-900">Client</option>
                <option value="INTERNAL" className="dark:bg-slate-900">Internal / Cash</option>
              </select>
            </div>
            <div>
              <label className="block mb-1 font-medium">Select Saved Party</label>
              <select
                value={partyId}
                onChange={(e) => handlePartySelect(e.target.value)}
                disabled={partyType === "INTERNAL"}
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              >
                <option value="" className="dark:bg-slate-900">-- Custom / Select --</option>
                {partyType === "CLIENT" &&
                  clients.map((c) => (
                    <option key={c.id} value={c.id} className="dark:bg-slate-900">
                      {c.companyName}
                    </option>
                  ))}
                {partyType === "VENDOR" &&
                  vendors.map((v) => (
                    <option key={v.id} value={v.id} className="dark:bg-slate-900">
                      {v.vendorName}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block mb-1 font-medium">Party Name *</label>
              <input
                type="text"
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder="Party or account name"
                required
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div>
              <label className="block mb-1 font-medium">Taxable Amount (₹) *</label>
              <input
                type="number"
                step="0.01"
                value={taxableRupees}
                onChange={(e) => setTaxableRupees(e.target.value)}
                placeholder="0.00"
                required
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            {workbook === "GST" && (
              <>
                <div>
                  <label className="block mb-1 font-medium">GST Rate (%)</label>
                  <select
                    value={gstRate}
                    onChange={(e) => setGstRate(Number(e.target.value))}
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  >
                    {[0, 5, 12, 18, 28].map((r) => (
                      <option key={r} value={r} className="dark:bg-slate-900">
                        {r}%
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isInterState}
                      onChange={(e) => setIsInterState(e.target.checked)}
                    />
                    <span>Inter-State (IGST)</span>
                  </label>
                </div>
              </>
            )}
            <div>
              <label className="block mb-1 font-medium">Payment Mode</label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              >
                {PAYMENT_MODES.map((pm) => (
                  <option key={pm} value={pm} className="dark:bg-slate-900">
                    {pm}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block mb-1 font-medium">Category</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div>
              <label className="block mb-1 font-medium">Invoice / Reference #</label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="Bill or ref #"
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div>
              <label className="block mb-1 font-medium">Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Transaction details"
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
            >
              {saving ? "Saving..." : "Save Entry"}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by TXN #, party, description, or reference..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <option value="ALL">All Types</option>
          {TX_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      {/* Ledger Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="p-3">Date / TXN #</th>
              <th className="p-3">Type</th>
              <th className="p-3">Party & Description</th>
              <th className="p-3">Mode / Ref</th>
              <th className="p-3 text-right">Taxable</th>
              {workbook === "GST" && <th className="p-3 text-right">GST</th>}
              <th className="p-3 text-right">Total</th>
              {isAdmin && <th className="p-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={workbook === "GST" ? 8 : 7} className="p-8 text-center text-slate-400">
                  No entries in {workbook} workbook matching your filters.
                </td>
              </tr>
            ) : (
              filtered.map((tx) => {
                const gstTotal = tx.cgstPaise + tx.sgstPaise + tx.igstPaise;
                return (
                  <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="p-3 whitespace-nowrap">
                      <div className="font-medium text-slate-900 dark:text-white">{tx.date}</div>
                      <div className="text-[11px] font-mono text-slate-400">{tx.transactionNumber}</div>
                    </td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-semibold text-[11px]">
                        {tx.type}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{tx.partyName}</div>
                      <div className="text-slate-500 dark:text-slate-400 truncate max-w-xs">{tx.description}</div>
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <div>{tx.paymentMode}</div>
                      <div className="text-[11px] text-slate-400">Ref: {tx.referenceNumber}</div>
                    </td>
                    <td className="p-3 text-right font-mono">{formatINR(tx.taxableAmountPaise)}</td>
                    {workbook === "GST" && (
                      <td className="p-3 text-right font-mono text-violet-600 dark:text-violet-400">
                        {formatINR(gstTotal)} ({paiseToRupees(gstTotal) > 0 ? `${tx.gstRatePercent}%` : "0%"})
                      </td>
                    )}
                    <td className="p-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                      {formatINR(tx.totalAmountPaise)}
                    </td>
                    {isAdmin && (
                      <td className="p-3 text-right">
                        <button
                          onClick={() => {
                            if (confirm(`Delete transaction ${tx.transactionNumber}?`)) {
                              removeRecord("transactions", tx.id, `Deleted ${tx.transactionNumber}`);
                            }
                          }}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950 rounded-lg cursor-pointer"
                          title="Delete Entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
