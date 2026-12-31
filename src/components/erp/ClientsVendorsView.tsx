"use client";

import React, { useMemo, useState } from "react";
import { Building2, Download, Edit2, Plus, Search, Users, X } from "lucide-react";
import * as XLSX from "xlsx";
import { useErp } from "@/context/ErpContext";
import { extractStateCodeFromGstin, getStateByCode, INDIAN_STATES, validateGstinFormat } from "@/lib/accounting/indianStates";
import { formatINR, paiseToRupees, rupeesToPaise } from "@/lib/accounting/money";
import type { Client, Vendor } from "@/types/erp";

interface LedgerRow {
  date: string;
  ref: string;
  particulars: string;
  debitPaise: number;
  creditPaise: number;
  balancePaise: number;
}

export function ClientsVendorsView() {
  const { clients, vendors, invoices, transactions, saveRecord, canOperate } = useErp();
  const [tab, setTab] = useState<"CLIENTS" | "VENDORS">("CLIENTS");
  const [search, setSearch] = useState("");
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [selectedVendorId, setSelectedVendorId] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Add / Edit form state
  const [name, setName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [gstin, setGstin] = useState("");
  const [pan, setPan] = useState("");
  const [stateCode, setStateCode] = useState("27");
  const [openingRupees, setOpeningRupees] = useState("0");
  const [category, setCategory] = useState("GENERAL");
  const [error, setError] = useState<string | null>(null);

  const openAddModal = () => {
    setEditingId(null);
    setName("");
    setContactPerson("");
    setMobile("");
    setEmail("");
    setAddress("");
    setGstin("");
    setPan("");
    setStateCode("27");
    setOpeningRupees("0");
    setCategory("GENERAL");
    setError(null);
    setShowModal(true);
  };

  const openEditClient = (c: Client) => {
    setEditingId(c.id);
    setName(c.companyName);
    setContactPerson(c.contactPerson);
    setMobile(c.mobile);
    setEmail(c.email);
    setAddress(c.billingAddress);
    setGstin(c.gstin);
    setPan(c.pan);
    setStateCode(c.stateCode || "27");
    setOpeningRupees(String(paiseToRupees(c.openingBalancePaise || 0)));
    setError(null);
    setShowModal(true);
  };

  const openEditVendor = (v: Vendor) => {
    setEditingId(v.id);
    setName(v.vendorName);
    setContactPerson(v.contactPerson);
    setMobile(v.mobile);
    setEmail(v.email);
    setAddress(v.address);
    setGstin(v.gstin);
    setPan(v.pan);
    setStateCode(v.stateCode || "27");
    setOpeningRupees(String(paiseToRupees(v.openingBalancePaise || 0)));
    setCategory(v.category || "GENERAL");
    setError(null);
    setShowModal(true);
  };

  const handleGstinChange = (val: string) => {
    const upper = val.toUpperCase();
    setGstin(upper);
    const extracted = extractStateCodeFromGstin(upper);
    if (extracted) {
      setStateCode(extracted);
      setPan(upper.slice(2, 12));
    }
  };

  const handleSaveParty = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Name is required.");
      return;
    }
    if (gstin && !validateGstinFormat(gstin)) {
      setError("Invalid GSTIN format (must be 15-character Indian GSTIN).");
      return;
    }
    const stateObj = getStateByCode(stateCode);
    const now = new Date().toISOString();

    if (tab === "CLIENTS") {
      const existing = editingId ? clients.find((c) => c.id === editingId) : null;
      const client: Client = {
        id: existing ? existing.id : `cli_${Date.now()}`,
        companyName: name.trim(),
        contactPerson: contactPerson.trim(),
        mobile: mobile.trim(),
        email: email.trim(),
        billingAddress: address.trim(),
        shippingAddress: address.trim(),
        gstin: gstin.trim(),
        gstinVerified: existing?.gstinVerified || false,
        pan: pan.trim(),
        state: stateObj?.name || "Maharashtra",
        stateCode,
        paymentTermsDays: existing?.paymentTermsDays || 15,
        openingBalancePaise: rupeesToPaise(openingRupees),
        notes: existing?.notes || "",
        isActive: true,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      await saveRecord("clients", client, !existing, `${existing ? "Updated" : "Added"} client ${client.companyName}`);
    } else {
      const existing = editingId ? vendors.find((v) => v.id === editingId) : null;
      const vendor: Vendor = {
        id: existing ? existing.id : `ven_${Date.now()}`,
        vendorName: name.trim(),
        contactPerson: contactPerson.trim(),
        mobile: mobile.trim(),
        email: email.trim(),
        address: address.trim(),
        gstin: gstin.trim(),
        pan: pan.trim(),
        state: stateObj?.name || "Maharashtra",
        stateCode,
        category: category.trim().toUpperCase() || "GENERAL",
        paymentTermsDays: existing?.paymentTermsDays || 15,
        openingBalancePaise: rupeesToPaise(openingRupees),
        notes: existing?.notes || "",
        isActive: true,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      await saveRecord("vendors", vendor, !existing, `${existing ? "Updated" : "Added"} vendor ${vendor.vendorName}`);
    }

    setShowModal(false);
  };

  const clientStats = useMemo(() => {
    const map = new Map<string, { billed: number; paid: number; pending: number; gst: number; count: number }>();
    for (const c of clients) {
      map.set(c.id, { billed: 0, paid: 0, pending: c.openingBalancePaise || 0, gst: 0, count: 0 });
    }
    for (const inv of invoices) {
      if (inv.status === "CANCELLED" || inv.kind === "PROFORMA" || inv.kind === "QUOTATION") continue;
      const cur = map.get(inv.clientId);
      if (!cur) continue;
      cur.count++;
      cur.billed += inv.grandTotalPaise;
      cur.paid += inv.paidAmountPaise;
      cur.pending += inv.balanceDuePaise;
      cur.gst += inv.totalTaxPaise;
    }
    return map;
  }, [clients, invoices]);

  const selectedClient = clients.find((c) => c.id === selectedClientId);
  const vendorStats = useMemo(() => {
    const map = new Map<string, { billed: number; paid: number; remaining: number }>();
    for (const v of vendors) {
      map.set(v.id, { billed: v.openingBalancePaise || 0, paid: 0, remaining: v.openingBalancePaise || 0 });
    }
    for (const tx of transactions) {
      if (!tx.partyId || tx.partyType !== "VENDOR") continue;
      const cur = map.get(tx.partyId);
      if (!cur) continue;
      if (tx.type === "PURCHASE" || tx.type === "EXPENSE" || tx.type === "CREDIT_NOTE") {
        cur.billed += tx.totalAmountPaise;
        cur.remaining += tx.totalAmountPaise;
      } else if (tx.type === "PAYMENT" || tx.type === "DEBIT_NOTE") {
        cur.paid += tx.totalAmountPaise;
        cur.remaining -= tx.totalAmountPaise;
      }
    }
    return map;
  }, [vendors, transactions]);
  // Build Client Ledger with running balance
  const clientLedger = useMemo<LedgerRow[]>(() => {
    if (!selectedClient) return [];
    const raw: Omit<LedgerRow, "balancePaise">[] = [];
    if (selectedClient.openingBalancePaise !== 0) {
      raw.push({
        date: "Opening",
        ref: "OP-BAL",
        particulars: "Opening Balance",
        debitPaise: selectedClient.openingBalancePaise > 0 ? selectedClient.openingBalancePaise : 0,
        creditPaise: selectedClient.openingBalancePaise < 0 ? Math.abs(selectedClient.openingBalancePaise) : 0,
      });
    }
    for (const inv of invoices) {
      if (
        inv.clientId !== selectedClient.id ||
        inv.status === "CANCELLED" ||
        inv.kind === "PROFORMA" ||
        inv.kind === "QUOTATION"
      )
        continue;
      raw.push({
        date: inv.date,
        ref: inv.invoiceNumber,
        particulars: `${inv.kind} (${inv.workbook})`,
        debitPaise: inv.kind === "CREDIT_NOTE" ? 0 : inv.grandTotalPaise,
        creditPaise: inv.kind === "CREDIT_NOTE" ? inv.grandTotalPaise : 0,
      });
    }
    for (const tx of transactions) {
      if (tx.partyId !== selectedClient.id) continue;
      if (tx.linkedInvoiceId && (tx.type === "SALES" || tx.type === "CREDIT_NOTE" || tx.type === "DEBIT_NOTE")) {
        continue; // Already represented by invoice
      }
      if (tx.type === "RECEIPT" || tx.type === "CREDIT_NOTE") {
        raw.push({
          date: tx.date,
          ref: tx.transactionNumber,
          particulars: `${tx.type} via ${tx.paymentMode} — ${tx.description}`,
          debitPaise: 0,
          creditPaise: tx.totalAmountPaise,
        });
      }
    }
    raw.sort((a, b) => (a.date === "Opening" ? -1 : b.date === "Opening" ? 1 : a.date.localeCompare(b.date)));
    let running = 0;
    return raw.map((r) => {
      running += r.debitPaise - r.creditPaise;
      return { ...r, balancePaise: running };
    });
  }, [selectedClient, invoices, transactions]);

  // Build Vendor Ledger with running balance
  const selectedVendor = vendors.find((v) => v.id === selectedVendorId);
  const vendorLedger = useMemo<LedgerRow[]>(() => {
    if (!selectedVendor) return [];
    const raw: Omit<LedgerRow, "balancePaise">[] = [];
    if (selectedVendor.openingBalancePaise !== 0) {
      raw.push({
        date: "Opening",
        ref: "OP-BAL",
        particulars: "Opening Balance Payable",
        debitPaise: 0,
        creditPaise: selectedVendor.openingBalancePaise,
      });
    }
    for (const tx of transactions) {
      if (tx.partyId !== selectedVendor.id) continue;
      if (tx.type === "PURCHASE" || tx.type === "EXPENSE") {
        raw.push({
          date: tx.date,
          ref: tx.referenceNumber || tx.transactionNumber,
          particulars: `${tx.type} — ${tx.description}`,
          debitPaise: 0,
          creditPaise: tx.totalAmountPaise,
        });
      } else if (tx.type === "PAYMENT" || tx.type === "DEBIT_NOTE") {
        raw.push({
          date: tx.date,
          ref: tx.transactionNumber,
          particulars: `${tx.type} via ${tx.paymentMode} — ${tx.description}`,
          debitPaise: tx.totalAmountPaise,
          creditPaise: 0,
        });
      }
    }
    raw.sort((a, b) => (a.date === "Opening" ? -1 : b.date === "Opening" ? 1 : a.date.localeCompare(b.date)));
    let running = 0;
    return raw.map((r) => {
      running += r.creditPaise - r.debitPaise; // Vendor payable balance
      return { ...r, balancePaise: running };
    });
  }, [selectedVendor, transactions]);

  const exportLedgerExcel = (partyName: string, rows: LedgerRow[]) => {
    const data = rows.map((r) => ({
      Date: r.date,
      "Ref / Invoice #": r.ref,
      Particulars: r.particulars,
      "Debit (INR)": paiseToRupees(r.debitPaise),
      "Credit (INR)": paiseToRupees(r.creditPaise),
      "Balance (INR)": paiseToRupees(r.balancePaise),
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Ledger");
    XLSX.writeFile(wb, `${partyName.replace(/[^a-zA-Z0-9]/g, "_")}_Ledger.xlsx`);
  };

  const filteredClients = clients.filter((c) =>
    `${c.companyName} ${c.gstin} ${c.contactPerson}`.toLowerCase().includes(search.toLowerCase())
  );
  const filteredVendors = vendors.filter((v) =>
    `${v.vendorName} ${v.gstin} ${v.contactPerson}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Clients, Vendors & Party Ledgers</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click any client or vendor to view their full ledger, GST summary, and downloadable statement
          </p>
        </div>
        {canOperate && (
          <button
            onClick={openAddModal}
            className="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add {tab === "CLIENTS" ? "Client" : "Vendor"}
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex gap-2">
          <button
            onClick={() => {
              setTab("CLIENTS");
              setSelectedVendorId(null);
            }}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              tab === "CLIENTS"
                ? "bg-blue-700 text-white"
                : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            }`}
          >
            <Users className="w-3.5 h-3.5" /> Clients ({clients.length})
          </button>
          <button
            onClick={() => {
              setTab("VENDORS");
              setSelectedClientId(null);
            }}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              tab === "VENDORS"
                ? "bg-blue-700 text-white"
                : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            }`}
          >
            <Building2 className="w-3.5 h-3.5" /> Vendors ({vendors.length})
          </button>
        </div>

        <div className="relative sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, GSTIN, contact..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          />
        </div>
      </div>

      {/* Client Ledger Drawer */}
      {selectedClient && (
        <div className="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-bold">{selectedClient.companyName} — Client Ledger</h3>
              <p className="text-xs text-slate-500">
                GSTIN: {selectedClient.gstin || "Unregistered"} • State: {selectedClient.state} ({selectedClient.stateCode})
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => exportLedgerExcel(selectedClient.companyName, clientLedger)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Statement (Excel)
              </button>
              <button onClick={() => setSelectedClientId(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50">
              <div className="text-slate-400">Total Business</div>
              <div className="font-bold text-sm mt-1">{formatINR(clientStats.get(selectedClient.id)?.billed || 0)}</div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50">
              <div className="text-slate-400">Payments Received</div>
              <div className="font-bold text-sm text-emerald-600 mt-1">{formatINR(clientStats.get(selectedClient.id)?.paid || 0)}</div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50">
              <div className="text-slate-400">Pending Balance</div>
              <div className="font-bold text-sm text-amber-600 mt-1">{formatINR(clientStats.get(selectedClient.id)?.pending || 0)}</div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50">
              <div className="text-slate-400">GST Contribution</div>
              <div className="font-bold text-sm text-violet-600 mt-1">{formatINR(clientStats.get(selectedClient.id)?.gst || 0)}</div>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-100 dark:border-slate-800 rounded-lg">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
                <tr>
                  <th className="p-2.5">Date</th>
                  <th className="p-2.5">Ref #</th>
                  <th className="p-2.5">Particulars</th>
                  <th className="p-2.5 text-right">Debit</th>
                  <th className="p-2.5 text-right">Credit</th>
                  <th className="p-2.5 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                {clientLedger.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-4 text-center font-sans text-slate-400">No ledger entries yet.</td>
                  </tr>
                ) : (
                  clientLedger.map((r, i) => (
                    <tr key={i}>
                      <td className="p-2.5 font-sans">{r.date}</td>
                      <td className="p-2.5">{r.ref}</td>
                      <td className="p-2.5 font-sans">{r.particulars}</td>
                      <td className="p-2.5 text-right">{r.debitPaise ? formatINR(r.debitPaise) : "-"}</td>
                      <td className="p-2.5 text-right text-emerald-600">{r.creditPaise ? formatINR(r.creditPaise) : "-"}</td>
                      <td className="p-2.5 text-right font-bold">{formatINR(r.balancePaise)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Vendor Ledger Drawer */}
      {selectedVendor && (
        <div className="bg-white dark:bg-slate-900 border border-orange-200 dark:border-orange-900 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-bold">{selectedVendor.vendorName} — Vendor Ledger</h3>
              <p className="text-xs text-slate-500">
                GSTIN: {selectedVendor.gstin || "Unregistered"} • Category: {selectedVendor.category}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => exportLedgerExcel(selectedVendor.vendorName, vendorLedger)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Statement (Excel)
              </button>
              <button onClick={() => setSelectedVendorId(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-100 dark:border-slate-800 rounded-lg">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500">
                <tr>
                  <th className="p-2.5">Date</th>
                  <th className="p-2.5">Ref #</th>
                  <th className="p-2.5">Particulars</th>
                  <th className="p-2.5 text-right">Paid (Dr)</th>
                  <th className="p-2.5 text-right">Bill (Cr)</th>
                  <th className="p-2.5 text-right">Payable Bal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                {vendorLedger.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-4 text-center font-sans text-slate-400">No vendor ledger entries yet.</td>
                  </tr>
                ) : (
                  vendorLedger.map((r, i) => (
                    <tr key={i}>
                      <td className="p-2.5 font-sans">{r.date}</td>
                      <td className="p-2.5">{r.ref}</td>
                      <td className="p-2.5 font-sans">{r.particulars}</td>
                      <td className="p-2.5 text-right text-emerald-600">{r.debitPaise ? formatINR(r.debitPaise) : "-"}</td>
                      <td className="p-2.5 text-right">{r.creditPaise ? formatINR(r.creditPaise) : "-"}</td>
                      <td className="p-2.5 text-right font-bold text-orange-600">{formatINR(r.balancePaise)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* List Table */}
      {tab === "CLIENTS" ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-3">Client / Company</th>
                <th className="p-3">GSTIN & State</th>
                <th className="p-3">Contact</th>
                <th className="p-3 text-right">Total Business</th>
                <th className="p-3 text-right">Pending</th>
                {canOperate && <th className="p-3 text-right">Edit</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredClients.map((c) => {
                const st = clientStats.get(c.id);
                return (
                  <tr
                    key={c.id}
                    onClick={() => setSelectedClientId(c.id)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <td className="p-3 font-semibold text-blue-700 dark:text-blue-400">{c.companyName}</td>
                    <td className="p-3 font-mono">
                      <div>{c.gstin || "Unregistered"}</div>
                      <div className="text-[11px] text-slate-400">{c.state} ({c.stateCode})</div>
                    </td>
                    <td className="p-3">
                      <div>{c.contactPerson || "-"}</div>
                      <div className="text-[11px] text-slate-400">{c.mobile || c.email}</div>
                    </td>
                    <td className="p-3 text-right font-mono">{formatINR(st?.billed || 0)}</td>
                    <td className="p-3 text-right font-mono font-bold text-amber-600">{formatINR(st?.pending || 0)}</td>
                    {canOperate && (
                      <td className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => openEditClient(c)}
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Edit Client"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-3">Vendor Name</th>
                <th className="p-3">GSTIN & State</th>
                <th className="p-3">Category</th>
                <th className="p-3">Contact</th>
                <th className="p-3 text-right">Total Billed</th>
                <th className="p-3 text-right">Paid</th>
                <th className="p-3 text-right">Remaining</th>
                {canOperate && <th className="p-3 text-right">Edit</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredVendors.map((v) => {
                const vst = vendorStats.get(v.id);
                return (
                  <tr
                    key={v.id}
                    onClick={() => setSelectedVendorId(v.id)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <td className="p-3 font-semibold text-orange-700 dark:text-orange-400">{v.vendorName}</td>
                    <td className="p-3 font-mono">
                      <div>{v.gstin || "Unregistered"}</div>
                      <div className="text-[11px] text-slate-400">{v.state} ({v.stateCode})</div>
                    </td>
                    <td className="p-3">{v.category}</td>
                    <td className="p-3">
                      <div>{v.contactPerson || "-"}</div>
                      <div className="text-[11px] text-slate-400">{v.mobile || v.email}</div>
                    </td>
                    <td className="p-3 text-right font-mono">{formatINR(vst?.billed || 0)}</td>
                    <td className="p-3 text-right font-mono text-emerald-600">{formatINR(vst?.paid || 0)}</td>
                    <td className="p-3 text-right font-mono font-bold text-orange-600">{formatINR(vst?.remaining || 0)}</td>
                    {canOperate && (
                      <td className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => openEditVendor(v)}
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Edit Vendor"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveParty}
            className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 space-y-4 border border-slate-200 dark:border-slate-800"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">
                {editingId ? "Edit" : "Add New"} {tab === "CLIENTS" ? "Client" : "Vendor"}
              </h3>
              <button type="button" onClick={() => setShowModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            {error && <div className="p-2 rounded-lg bg-red-50 text-red-700 text-xs">{error}</div>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block mb-1 font-medium">Company / Party Name *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </div>
              <div>
                <label className="block mb-1 font-medium">GSTIN (15-char)</label>
                <input
                  type="text"
                  value={gstin}
                  onChange={(e) => handleGstinChange(e.target.value)}
                  placeholder="27AABCA9988K1Z2"
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent uppercase font-mono"
                />
              </div>
              <div>
                <label className="block mb-1 font-medium">State *</label>
                <select
                  value={stateCode}
                  onChange={(e) => setStateCode(e.target.value)}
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
                <label className="block mb-1 font-medium">Contact Person</label>
                <input
                  type="text"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </div>
              <div>
                <label className="block mb-1 font-medium">Mobile</label>
                <input
                  type="text"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </div>
              <div>
                <label className="block mb-1 font-medium">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </div>
              <div>
                <label className="block mb-1 font-medium">Opening Balance (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  value={openingRupees}
                  onChange={(e) => setOpeningRupees(e.target.value)}
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </div>
              {tab === "VENDORS" && (
                <div className="sm:col-span-2">
                  <label className="block mb-1 font-medium">Vendor Category</label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="e.g. EQUIPMENT, VENUE, LOGISTICS"
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  />
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="block mb-1 font-medium">Address</label>
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold">
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
