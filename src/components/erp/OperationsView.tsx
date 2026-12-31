"use client";

import React, { useEffect, useState } from "react";
import { Calendar, Download, Plus, CheckCircle2, Shield } from "lucide-react";
import { useErp } from "@/context/ErpContext";
import { formatINR, rupeesToPaise } from "@/lib/accounting/money";
import { exportFullCompanyBackup } from "@/lib/firebase/erpService";
import { INDIAN_STATES, getStateByCode } from "@/lib/accounting/indianStates";
import type {
  EventRecord,
  ExpenseRecord,
  InvestmentRecord,
  OfficeExpenseCategory,
  ReminderRecord,
} from "@/types/erp";

export function EventsExpensesView() {
  const { events, expenses, clients, invoices, saveRecord, canOperate, user } = useErp();
  const [tab, setTab] = useState<"EVENTS" | "OFFICE">("EVENTS");
  const [showEventForm, setShowEventForm] = useState(false);
  const [showExpForm, setShowExpForm] = useState(false);

  // Event form
  const [eventName, setEventName] = useState("");
  const [linkedInvoiceId, setLinkedInvoiceId] = useState("");
  const [clientId, setClientId] = useState("");
  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10));
  const [location, setLocation] = useState("");
  const [budgetRupees, setBudgetRupees] = useState("");
  const [actualCostRupees, setActualCostRupees] = useState("");
  const [billingRupees, setBillingRupees] = useState("");

  // Office Expense form
  const [expCat, setExpCat] = useState<OfficeExpenseCategory>("RENT");
  const [expClassification, setExpClassification] = useState<
    "OPERATING_EXPENSE" | "INVESTMENT" | "ASSET" | "LIABILITY"
  >("OPERATING_EXPENSE");
  const [expDesc, setExpDesc] = useState("");
  const [expDate, setExpDate] = useState(new Date().toISOString().slice(0, 10));
  const [expAmount, setExpAmount] = useState("");
  const [isRecurring, setIsRecurring] = useState(false);

  const handleSelectInvoiceForEvent = (invId: string) => {
    setLinkedInvoiceId(invId);
    const inv = invoices.find((i) => i.id === invId);
    if (inv) {
      setClientId(inv.clientId);
      setBillingRupees(String(inv.subtotalPaise / 100));
      if (!eventName) setEventName(`${inv.clientName} — ${inv.invoiceNumber}`);
      if (inv.dateOfEvent) setEventDate(inv.dateOfEvent);
      if (inv.placeOfEvent) setLocation(inv.placeOfEvent);
    }
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const cl = clients.find((c) => c.id === clientId);
    const linkedInv = invoices.find((i) => i.id === linkedInvoiceId);
    const now = new Date().toISOString();
    const rec: EventRecord = {
      id: `evt_${Date.now()}`,
      eventName: eventName.trim(),
      clientId: clientId || "internal",
      clientName: cl?.companyName || linkedInv?.clientName || "Internal / General",
      eventDate,
      location: location.trim(),
      projectManager: user?.displayName || "Admin",
      estimatedBudgetPaise: rupeesToPaise(budgetRupees || "0"),
      actualCostPaise: rupeesToPaise(actualCostRupees || "0"),
      clientBillingPaise: rupeesToPaise(billingRupees || "0"),
      paymentsReceivedPaise: linkedInv ? linkedInv.paidAmountPaise : 0,
      linkedInvoiceId: linkedInv?.id,
      linkedInvoiceNumber: linkedInv?.invoiceNumber,
      status: "ACTIVE",
      notes: "",
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord("events", rec, true, `Created event ${rec.eventName}`);
    setShowEventForm(false);
    setEventName("");
    setLinkedInvoiceId("");
    setActualCostRupees("");
  };

  const handleAddOfficeExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = rupeesToPaise(expAmount || "0");
    if (amt <= 0) return;
    const now = new Date().toISOString();
    const rec: ExpenseRecord = {
      id: `exp_${Date.now()}`,
      scope: "OFFICE",
      classification: expClassification,
      category: expCat,
      description: expDesc.trim() || expCat,
      date: expDate,
      workbook: "NON_GST",
      amountPaise: amt,
      gstPaise: 0,
      totalPaise: amt,
      paymentMode: "BANK",
      isRecurring,
      recurrenceInterval: isRecurring ? "MONTHLY" : undefined,
      createdBy: user?.uid || "sandbox",
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord("expenses", rec, true, `Recorded office ${expClassification} (${rec.category})`);
    if (expClassification === "INVESTMENT") {
      const invRec: InvestmentRecord = {
        id: `invst_exp_${Date.now()}`,
        name: rec.description,
        category: `Office ${rec.category}`,
        investmentDate: expDate,
        initialAmountPaise: amt,
        currentValuePaise: amt,
        realisedGainLossPaise: 0,
        status: "ACTIVE",
        notes: "Created from Office Expense (Investment)",
        createdAt: now,
        updatedAt: now,
      };
      await saveRecord("investments", invRec, true, `Added investment ${invRec.name}`);
    }
    setShowExpForm(false);
    setExpDesc("");
    setExpAmount("");
  };

  const officeExpenses = expenses.filter((e) => e.scope === "OFFICE");

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Events & Office Expenses</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track event profitability, budgets vs actuals, and recurring office overheads
          </p>
        </div>
        {canOperate && (
          <button
            onClick={() => (tab === "EVENTS" ? setShowEventForm(!showEventForm) : setShowExpForm(!showExpForm))}
            className="px-3.5 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add {tab === "EVENTS" ? "Event" : "Office Expense"}
          </button>
        )}
      </div>

      <div className="flex gap-2">
        <button
          onClick={() => setTab("EVENTS")}
          className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
            tab === "EVENTS" ? "bg-blue-700 text-white" : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          }`}
        >
          Event Workbook ({events.length})
        </button>
        <button
          onClick={() => setTab("OFFICE")}
          className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
            tab === "OFFICE" ? "bg-blue-700 text-white" : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          }`}
        >
          Office Expenses ({officeExpenses.length})
        </button>
      </div>

      {showEventForm && tab === "EVENTS" && (
        <form onSubmit={handleAddEvent} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <select
            value={linkedInvoiceId}
            onChange={(e) => handleSelectInvoiceForEvent(e.target.value)}
            className="p-2 rounded-lg border border-blue-200 dark:border-blue-800 bg-transparent"
          >
            <option value="">-- Link Saved Invoice (Optional) --</option>
            {invoices.map((inv) => (
              <option key={inv.id} value={inv.id} className="dark:bg-slate-900">
                {inv.invoiceNumber} — {inv.clientName} ({formatINR(inv.subtotalPaise, false)})
              </option>
            ))}
          </select>
          <input
            type="text"
            value={eventName}
            onChange={(e) => setEventName(e.target.value)}
            placeholder="Event Name *"
            required
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
          />
          <select
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
          >
            <option value="">-- Select Client --</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id} className="dark:bg-slate-900">{c.companyName}</option>
            ))}
          </select>
          <input
            type="date"
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
          />
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Location / Venue"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
          />
          <input
            type="number"
            value={billingRupees}
            onChange={(e) => setBillingRupees(e.target.value)}
            placeholder="Client Billing / Invoice Amt (₹)"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
          />
          <input
            type="number"
            value={budgetRupees}
            onChange={(e) => setBudgetRupees(e.target.value)}
            placeholder="Estimated Budget (₹)"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
          />
          <input
            type="number"
            value={actualCostRupees}
            onChange={(e) => setActualCostRupees(e.target.value)}
            placeholder="Actual Event Cost (₹)"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
          />
          <div className="flex justify-end items-center">
            <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white font-semibold cursor-pointer">
              Save Event
            </button>
          </div>
        </form>
      )}

      {showExpForm && tab === "OFFICE" && (
        <form onSubmit={handleAddOfficeExpense} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
          <select
            value={expClassification}
            onChange={(e) => setExpClassification(e.target.value as typeof expClassification)}
            className="p-2 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-transparent font-semibold"
          >
            <option value="OPERATING_EXPENSE" className="dark:bg-slate-900">Operating Expense</option>
            <option value="INVESTMENT" className="dark:bg-slate-900">Investment</option>
            <option value="ASSET" className="dark:bg-slate-900">Asset</option>
            <option value="LIABILITY" className="dark:bg-slate-900">Liability</option>
          </select>
          <select
            value={expCat}
            onChange={(e) => setExpCat(e.target.value as OfficeExpenseCategory)}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
          >
            {["RENT", "ELECTRICITY", "INTERNET", "TELEPHONE", "SALARIES", "SOFTWARE", "STATIONERY", "REPAIRS", "MAINTENANCE", "TRAVEL", "MISCELLANEOUS"].map((c) => (
              <option key={c} value={c} className="dark:bg-slate-900">{c}</option>
            ))}
          </select>
          <input
            type="text"
            value={expDesc}
            onChange={(e) => setExpDesc(e.target.value)}
            placeholder="Description"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
          />
          <input
            type="date"
            value={expDate}
            onChange={(e) => setExpDate(e.target.value)}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
          />
          <input
            type="number"
            step="0.01"
            value={expAmount}
            onChange={(e) => setExpAmount(e.target.value)}
            placeholder="Amount (₹)"
            required
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
          />
          <label className="flex items-center gap-2 sm:col-span-3">
            <input type="checkbox" checked={isRecurring} onChange={(e) => setIsRecurring(e.target.checked)} />
            <span>Recurring Monthly Entry</span>
          </label>
          <div className="sm:col-span-2 flex justify-end">
            <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white font-semibold cursor-pointer">
              Save Entry
            </button>
          </div>
        </form>
      )}

      {tab === "EVENTS" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {events.map((ev) => {
            const linkedExp = expenses
              .filter((x) => x.eventId === ev.id)
              .reduce((a, b) => a + b.totalPaise, 0);
            const totalCost = (ev.actualCostPaise || 0) + linkedExp;
            const profit = ev.clientBillingPaise - totalCost;
            const remainingBudget = ev.estimatedBudgetPaise - totalCost;
            return (
              <div key={ev.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2 text-xs">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="font-bold text-sm">{ev.eventName}</div>
                    <div className="text-slate-500">
                      {ev.clientName} • {ev.eventDate} {ev.linkedInvoiceNumber ? `• ${ev.linkedInvoiceNumber}` : ""}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-semibold">
                    {ev.status}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 font-mono">
                  <div>
                    <div className="text-[10px] text-slate-400 font-sans">Billing</div>
                    <div className="font-bold">{formatINR(ev.clientBillingPaise, false)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-sans">Actual Cost</div>
                    <div className="text-rose-600">{formatINR(totalCost, false)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-sans">Rem. Budget</div>
                    <div>{formatINR(remainingBudget, false)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-sans">Net Profit</div>
                    <div className={`font-bold ${profit >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                      {formatINR(profit, false)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-3">Date</th>
                <th className="p-3">Type</th>
                <th className="p-3">Category</th>
                <th className="p-3">Description</th>
                <th className="p-3">Schedule</th>
                <th className="p-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {officeExpenses.map((ex) => (
                <tr key={ex.id}>
                  <td className="p-3">{ex.date}</td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">
                      {ex.classification || "OPERATING_EXPENSE"}
                    </span>
                  </td>
                  <td className="p-3 font-semibold">{ex.category}</td>
                  <td className="p-3">{ex.description}</td>
                  <td className="p-3">{ex.isRecurring ? ex.recurrenceInterval || "MONTHLY" : "One-time"}</td>
                  <td className="p-3 text-right font-mono font-bold">{formatINR(ex.totalPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function InvestmentsRemindersView() {
  const { investments, reminders, saveRecord, user } = useErp();
  const [remTitle, setRemTitle] = useState("");
  const [remDate, setRemDate] = useState(new Date().toISOString().slice(0, 10));
  const [invName, setInvName] = useState("");
  const [invInitial, setInvInitial] = useState("");
  const [invCurrent, setInvCurrent] = useState("");

  const addReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    const now = new Date().toISOString();
    const r: ReminderRecord = {
      id: `rem_${Date.now()}`,
      title: remTitle.trim(),
      category: "CUSTOM",
      dueDate: remDate,
      recurrence: "NONE",
      status: "PENDING",
      notes: "",
      notificationSaved: true,
      createdBy: user?.uid || "sandbox",
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord("reminders", r, true, `Scheduled reminder ${r.title}`);
    setRemTitle("");
  };

  const addInvestment = async (e: React.FormEvent) => {
    e.preventDefault();
    const init = rupeesToPaise(invInitial || "0");
    if (!invName.trim() || init <= 0) return;
    const now = new Date().toISOString();
    const inv: InvestmentRecord = {
      id: `invst_${Date.now()}`,
      name: invName.trim(),
      category: "Mutual Fund / FD",
      investmentDate: now.slice(0, 10),
      initialAmountPaise: init,
      currentValuePaise: rupeesToPaise(invCurrent || invInitial || "0"),
      realisedGainLossPaise: 0,
      status: "ACTIVE",
      notes: "",
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord("investments", inv, true, `Added investment ${inv.name}`);
    setInvName("");
    setInvInitial("");
    setInvCurrent("");
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Investments */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
        <h3 className="text-sm font-bold">Company Investment Register</h3>
        <form onSubmit={addInvestment} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            value={invName}
            onChange={(e) => setInvName(e.target.value)}
            placeholder="Investment Name"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
          />
          <input
            type="number"
            value={invInitial}
            onChange={(e) => setInvInitial(e.target.value)}
            placeholder="Initial (₹)"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
          />
          <div className="flex gap-2">
            <input
              type="number"
              value={invCurrent}
              onChange={(e) => setInvCurrent(e.target.value)}
              placeholder="Current (₹)"
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
            <button type="submit" className="px-3 py-2 rounded-lg bg-blue-700 text-white font-semibold shrink-0">
              Add
            </button>
          </div>
        </form>
        <div className="space-y-2">
          {investments.map((inv) => {
            const gain = inv.currentValuePaise - inv.initialAmountPaise;
            return (
              <div key={inv.id} className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 flex justify-between">
                <div>
                  <div className="font-bold">{inv.name}</div>
                  <div className="text-slate-400">Invested: {formatINR(inv.initialAmountPaise)}</div>
                </div>
                <div className="text-right font-mono">
                  <div className="font-bold">{formatINR(inv.currentValuePaise)}</div>
                  <div className={gain >= 0 ? "text-emerald-600" : "text-rose-600"}>
                    {gain >= 0 ? "+" : ""}{formatINR(gain)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Reminders */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
        <h3 className="text-sm font-bold flex items-center gap-1.5">
          <Calendar className="w-4 h-4 text-blue-600" /> Reminders & Compliance Deadlines
        </h3>
        <form onSubmit={addReminder} className="flex gap-2">
          <input
            type="text"
            value={remTitle}
            onChange={(e) => setRemTitle(e.target.value)}
            placeholder="Reminder title (e.g. GSTR-1 Filing)"
            className="flex-1 p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
          />
          <input
            type="date"
            value={remDate}
            onChange={(e) => setRemDate(e.target.value)}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
          />
          <button type="submit" className="px-3 py-2 rounded-lg bg-blue-700 text-white font-semibold">
            Save
          </button>
        </form>
        <div className="space-y-2">
          {reminders.map((r) => (
            <div key={r.id} className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <div className={r.status === "COMPLETED" ? "line-through text-slate-400 font-medium" : "font-semibold"}>
                  {r.title}
                </div>
                <div className="text-slate-400">Due: {r.dueDate} • {r.category}</div>
              </div>
              {r.status !== "COMPLETED" && (
                <button
                  onClick={() =>
                    saveRecord("reminders", { ...r, status: "COMPLETED", updatedAt: new Date().toISOString() }, false, `Completed reminder ${r.title}`)
                  }
                  className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg cursor-pointer"
                  title="Mark Completed"
                >
                  <CheckCircle2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SettingsBackupView() {
  const { company, companyId, updateCompany, auditLogs, isSandboxMode, isAdmin, setActiveFy } = useErp();
  const [name, setName] = useState(company?.name || "");
  const [legalName, setLegalName] = useState(company?.legalName || "");
  const [gstin, setGstin] = useState(company?.gstin || "");
  const [pan, setPan] = useState(company?.pan || "");
  const [email, setEmail] = useState(company?.email || "");
  const [phone, setPhone] = useState(company?.phone || "");
  const [stateCode, setStateCode] = useState(company?.stateCode || "27");
  const [address, setAddress] = useState(company?.address || "");
  const [bankName, setBankName] = useState(company?.bankName || "");
  const [bankAc, setBankAc] = useState(company?.bankAccountNumber || "");
  const [bankIfsc, setBankIfsc] = useState(company?.bankIfsc || "");
  const [bankBranch, setBankBranch] = useState(company?.bankBranch || "");
  const [udyamNumber, setUdyamNumber] = useState(company?.udyamNumber || "");
  const [sacCode, setSacCode] = useState(company?.sacCode || "998596");
  const [upiId, setUpiId] = useState(company?.upiId || "");
  const [invPrefix, setInvPrefix] = useState(company?.invoicePrefix || "INV/26-27/");
  const [nonGstPrefix, setNonGstPrefix] = useState(company?.nonGstInvoicePrefix || "NG/26-27/");
  const [fyList, setFyList] = useState<string[]>(
    company?.financialYears || ["2024-25", "2025-26", "2026-27"]
  );
  const [newFy, setNewFy] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  useEffect(() => {
    if (!company) return;
    setName(company.name || "");
    setLegalName(company.legalName || company.name || "");
    setGstin(company.gstin || "");
    setPan(company.pan || "");
    setEmail(company.email || "");
    setPhone(company.phone || "");
    setStateCode(company.stateCode || "27");
    setAddress(company.address || "");
    setBankName(company.bankName || "");
    setBankAc(company.bankAccountNumber || "");
    setBankIfsc(company.bankIfsc || "");
    setBankBranch(company.bankBranch || "");
    setUdyamNumber(company.udyamNumber || "");
    setSacCode(company.sacCode || "998596");
    setUpiId(company.upiId || "");
    setInvPrefix(company.invoicePrefix || "INV/26-27/");
    setNonGstPrefix(company.nonGstInvoicePrefix || "NG/26-27/");
    if (company.financialYears?.length) setFyList(company.financialYears);
  }, [company]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const st = getStateByCode(stateCode);
    await updateCompany({
      name: name.trim(),
      legalName: legalName.trim() || name.trim(),
      gstin: gstin.toUpperCase().trim(),
      pan: pan.toUpperCase().trim(),
      email: email.trim(),
      phone: phone.trim(),
      stateCode,
      state: st?.name || "Maharashtra",
      address: address.trim(),
      bankName: bankName.trim(),
      bankAccountNumber: bankAc.trim(),
      bankIfsc: bankIfsc.toUpperCase().trim(),
      bankBranch: bankBranch.trim(),
      udyamNumber: udyamNumber.trim(),
      sacCode: sacCode.trim(),
      upiId: upiId.trim(),
      invoicePrefix: invPrefix.trim() || "INV/",
      nonGstInvoicePrefix: nonGstPrefix.trim() || "NG/",
      financialYears: fyList,
    });
    setSavedMsg("Company profile saved to cloud.");
    setTimeout(() => setSavedMsg(""), 3000);
  };

  const handleAddFy = async () => {
    const clean = newFy.trim();
    if (!/^\d{4}-\d{2}$/.test(clean)) {
      alert("Enter Financial Year in YYYY-YY format (e.g., 2027-28).");
      return;
    }
    if (!fyList.includes(clean)) {
      const updated = [...fyList, clean].sort();
      setFyList(updated);
      await updateCompany({ financialYears: updated, activeFinancialYear: clean });
      setActiveFy(clean);
    }
    setNewFy("");
  };

  const handleDownloadBackup = async () => {
    if (!companyId || isSandboxMode) {
      alert("Full cloud Firestore backup is available when connected to Firebase.");
      return;
    }
    const data = await exportFullCompanyBackup(companyId);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `RedBook_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">Company Profile & Bank Details</h3>
          {savedMsg && <span className="text-emerald-600 font-semibold">{savedMsg}</span>}
        </div>
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block mb-1 font-medium">Company Display Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={!isAdmin}
              required
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Company Legal Name</label>
            <input
              type="text"
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
              disabled={!isAdmin}
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Company GSTIN</label>
            <input
              type="text"
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              disabled={!isAdmin}
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent uppercase font-mono"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">PAN</label>
            <input
              type="text"
              value={pan}
              onChange={(e) => setPan(e.target.value)}
              disabled={!isAdmin}
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent uppercase font-mono"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Home State</label>
            <select
              value={stateCode}
              onChange={(e) => setStateCode(e.target.value)}
              disabled={!isAdmin}
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            >
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.code} className="dark:bg-slate-900">
                  {s.code} - {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block mb-1 font-medium">Phone / Mobile</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={!isAdmin}
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={!isAdmin}
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">GST Invoice Prefix</label>
            <input
              type="text"
              value={invPrefix}
              onChange={(e) => setInvPrefix(e.target.value)}
              disabled={!isAdmin}
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent font-mono"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Non-GST Invoice Prefix</label>
            <input
              type="text"
              value={nonGstPrefix}
              onChange={(e) => setNonGstPrefix(e.target.value)}
              disabled={!isAdmin}
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent font-mono"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Bank Name</label>
            <input
              type="text"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              disabled={!isAdmin}
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Bank Account Number</label>
            <input
              type="text"
              value={bankAc}
              onChange={(e) => setBankAc(e.target.value)}
              disabled={!isAdmin}
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">IFSC Code</label>
            <input
              type="text"
              value={bankIfsc}
              onChange={(e) => setBankIfsc(e.target.value)}
              disabled={!isAdmin}
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent uppercase font-mono"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Bank Branch</label>
            <input
              type="text"
              value={bankBranch}
              onChange={(e) => setBankBranch(e.target.value)}
              disabled={!isAdmin}
              placeholder="e.g. Vikhroli (west)"
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Udyam (MSME) No.</label>
            <input
              type="text"
              value={udyamNumber}
              onChange={(e) => setUdyamNumber(e.target.value)}
              disabled={!isAdmin}
              placeholder="e.g. MH-18-0146261"
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent font-mono"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">Default SAC Code</label>
            <input
              type="text"
              value={sacCode}
              onChange={(e) => setSacCode(e.target.value)}
              disabled={!isAdmin}
              placeholder="e.g. 998596"
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent font-mono"
            />
          </div>
          <div>
            <label className="block mb-1 font-medium">UPI ID</label>
            <input
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              disabled={!isAdmin}
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block mb-1 font-medium">Registered Address</label>
            <textarea
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              disabled={!isAdmin}
              className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
            />
          </div>
          {isAdmin && (
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
              <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white font-semibold cursor-pointer">
                Save Company Profile
              </button>
            </div>
          )}
        </form>
      </div>

      {/* Financial Years Management */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
        <h3 className="text-sm font-bold">Financial Years (April to March)</h3>
        <div className="flex flex-wrap gap-2">
          {fyList.map((fy) => (
            <span
              key={fy}
              className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 font-mono font-semibold"
            >
              FY {fy}
            </span>
          ))}
        </div>
        {isAdmin && (
          <div className="flex gap-2 max-w-xs pt-1">
            <input
              type="text"
              value={newFy}
              onChange={(e) => setNewFy(e.target.value)}
              placeholder="e.g. 2027-28"
              className="flex-1 p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent font-mono"
            />
            <button
              type="button"
              onClick={handleAddFy}
              className="px-3 py-2 rounded-lg bg-blue-700 text-white font-semibold cursor-pointer"
            >
              + Add FY
            </button>
          </div>
        )}
      </div>

      {/* Data Safety & Audit Trail */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-emerald-600" /> Data Safety, Backups & Immutable Audit Trail
            </h3>
            <p className="text-slate-500">
              Export complete company data in JSON or inspect recent financial audit logs.
            </p>
          </div>
          <button
            onClick={handleDownloadBackup}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Download Full JSON Backup
          </button>
        </div>

        <div className="max-h-56 overflow-y-auto border border-slate-100 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
          {auditLogs.length === 0 ? (
            <div className="p-4 text-center text-slate-400">No audit logs recorded yet.</div>
          ) : (
            auditLogs.slice(0, 25).map((log) => (
              <div key={log.id} className="p-2.5 flex items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-blue-700 dark:text-blue-400 mr-2">{log.action}</span>
                  <span>{log.summary}</span>
                </div>
                <span className="text-[11px] text-slate-400 whitespace-nowrap">
                  {log.actorEmail} • {log.timestamp.slice(0, 16).replace("T", " ")}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
