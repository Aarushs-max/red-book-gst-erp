"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Download,
  Eye,
  Plus,
  Printer,
  Share2,
  Trash2,
  CheckCircle2,
  Settings2,
  FileSpreadsheet,
  Copy,
  IndianRupee,
  X,
  Lock,
  Bell,
  Edit2,
  PenTool,
  Volume2,
} from "lucide-react";
import { useErp } from "@/context/ErpContext";
import { calculateInvoiceLineItem, calculateInvoiceTotals, isInterStateSupply } from "@/lib/accounting/gstEngine";
import { formatINR, getIndianFinancialYear, paiseToRupees, rupeesToPaise } from "@/lib/accounting/money";
import { INDIAN_STATES, getStateByCode } from "@/lib/accounting/indianStates";
import { buildInvoicePdfDoc } from "@/lib/export/pdfInvoice";
import { exportInvoicesToExcel, exportSingleInvoiceKamakhyaExcel } from "@/lib/export/excelExport";
import { downloadSampleExcelInvoiceTemplate, parseExcelInvoiceFile } from "@/lib/export/excelInvoiceImport";
import { uploadCompanyFile } from "@/lib/firebase/erpService";
import type {
  AccountingTransaction,
  GstSupplyMode,
  Invoice,
  InvoiceKind,
  InvoiceVendorCost,
  PaymentMode,
  SavedExcelTemplate,
  WorkbookType,
} from "@/types/erp";

interface DraftLine {
  id: string;
  description: string;
  hsnSac: string;
  quantity: number;
  unit: string;
  rateRupees: string;
  gstRatePercent: number;
  supplyMode: GstSupplyMode;
  isTaxInclusive: boolean;
  isPaSystem?: boolean;
}

interface DraftVendorCost {
  id: string;
  vendorId: string;
  vendorName: string;
  costRupees: string;
}

export function InvoiceGeneratorView() {
  const {
    company,
    companyId,
    invoiceTemplate,
    updateInvoiceTemplate,
    clients,
    vendors,
    invoices,
    excelTemplates,
    saveRecord,
    removeRecord,
    allocateNumber,
    canOperate,
    isAdmin,
    isSandboxMode,
    user,
  } = useErp();

  const [mode, setMode] = useState<"LIST" | "CREATE" | "TEMPLATE">("LIST");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "PAID">("ALL");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const excelInputRef = useRef<HTMLInputElement>(null);

  // Payment recording modal state
  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);
  const [payAmountRupees, setPayAmountRupees] = useState("");
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payMode, setPayMode] = useState<PaymentMode>("BANK");
  const [payRef, setPayRef] = useState("");

  // Create / Edit Invoice State
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [kind, setKind] = useState<InvoiceKind>("TAX_INVOICE");
  const [workbook, setWorkbook] = useState<WorkbookType>("GST");
  const [taxMode, setTaxMode] = useState<"AUTO" | "CGST_SGST_18" | "IGST_18" | "NO_GST" | "CUSTOM">("AUTO");
  const [isPaSystemBill, setIsPaSystemBill] = useState(false);
  const [includeSignature, setIncludeSignature] = useState(invoiceTemplate.showSignature);
  const [clientId, setClientId] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 15);
    return d.toISOString().slice(0, 10);
  });
  const [dateOfEvent, setDateOfEvent] = useState("");
  const [placeOfEvent, setPlaceOfEvent] = useState("");
  const [orderGivenBy, setOrderGivenBy] = useState("");
  const [reminderDate, setReminderDate] = useState("");
  const [placeOfSupplyCode, setPlaceOfSupplyCode] = useState(company?.stateCode || "27");
  const [paymentTerms, setPaymentTerms] = useState("15 Days");
  const [notes, setNotes] = useState("");
  const [roundOff, setRoundOff] = useState(true);
  const [lines, setLines] = useState<DraftLine[]>([
    {
      id: "l1",
      description: "",
      hsnSac: "998596",
      quantity: 1,
      unit: "Service",
      rateRupees: "",
      gstRatePercent: 18,
      supplyMode: "REGULAR",
      isTaxInclusive: false,
    },
  ]);

  // Private internal vendor, event costs & TDS (never printed on PDF)
  const [vendorCosts, setVendorCosts] = useState<DraftVendorCost[]>([]);
  const [eventCostRupees, setEventCostRupees] = useState("");
  const [tdsPercent, setTdsPercent] = useState("0");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [selectedSavedTplId, setSelectedSavedTplId] = useState("");

  // Template editor & signature state
  const [tplDraft, setTplDraft] = useState(invoiceTemplate);
  const sigInputRef = useRef<HTMLInputElement>(null);
  const sigCanvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawingSig, setIsDrawingSig] = useState(false);

  const selectedClient = clients.find((c) => c.id === clientId);

  const handleClientChange = (id: string) => {
    setClientId(id);
    const c = clients.find((x) => x.id === id);
    if (c) {
      setPlaceOfSupplyCode(c.stateCode || company?.stateCode || "27");
      setPaymentTerms(`${c.paymentTermsDays || 15} Days`);
    }
  };

  const handleKindChange = (k: InvoiceKind) => {
    setKind(k);
    setWorkbook(k === "NON_GST_INVOICE" ? "NON_GST" : "GST");
  };

  const isInterState = useMemo(() => {
    if (taxMode === "IGST_18") return true;
    if (taxMode === "CGST_SGST_18") return false;
    return isInterStateSupply(company?.stateCode || "27", placeOfSupplyCode);
  }, [taxMode, company?.stateCode, placeOfSupplyCode]);

  const applyTaxMode = (modeVal: "AUTO" | "CGST_SGST_18" | "IGST_18" | "NO_GST" | "CUSTOM") => {
    setTaxMode(modeVal);
    if (modeVal === "NO_GST") {
      setWorkbook("NON_GST");
      setKind("NON_GST_INVOICE");
      setLines((prev) => prev.map((l) => ({ ...l, gstRatePercent: 0 })));
    } else if (modeVal === "CGST_SGST_18" || modeVal === "IGST_18") {
      setWorkbook("GST");
      if (kind === "NON_GST_INVOICE") setKind("TAX_INVOICE");
      setLines((prev) => prev.map((l) => ({ ...l, gstRatePercent: 18 })));
    } else {
      setWorkbook("GST");
      if (kind === "NON_GST_INVOICE") setKind("TAX_INVOICE");
    }
  };

  const handleSignatureImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setTplDraft((prev) => ({ ...prev, signatureImageDataUrl: reader.result as string, showSignature: true }));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const computedItems = useMemo(
    () =>
      lines.map((l) =>
        calculateInvoiceLineItem(
          {
            id: l.id,
            description: l.description || "Item / Service",
            hsnSac: l.hsnSac,
            quantity: Number(l.quantity) || 0,
            unit: l.unit || "Nos",
            ratePaise: rupeesToPaise(l.rateRupees || "0"),
            gstRatePercent: l.gstRatePercent,
            supplyMode: l.supplyMode,
            isTaxInclusive: l.isTaxInclusive,
            isPaSystem: l.isPaSystem || isPaSystemBill,
          },
          { workbook, isInterState }
        )
      ),
    [lines, workbook, isInterState]
  );

  const totals = useMemo(() => calculateInvoiceTotals(computedItems, roundOff), [computedItems, roundOff]);

  // Private Net Profit & TDS calculation (after cutting GST, vendor costs, event cost & TDS)
  const internalProfitCalc = useMemo(() => {
    const totalVendorPaise = vendorCosts.reduce((acc, v) => acc + rupeesToPaise(v.costRupees || "0"), 0);
    const eventPaise = rupeesToPaise(eventCostRupees || "0");
    const totalCostPaise = totalVendorPaise + eventPaise;
    const netProfitPaise = totals.subtotalPaise - totalCostPaise;
    const marginPct =
      totals.subtotalPaise > 0 ? Math.round((netProfitPaise / totals.subtotalPaise) * 1000) / 10 : 0;
    const tdsRate = Math.max(0, Number(tdsPercent) || 0);
    const tdsPaise = Math.round((totals.subtotalPaise * tdsRate) / 100);
    const netReceivableAfterTdsPaise = Math.max(0, totals.grandTotalPaise - tdsPaise);
    return {
      totalVendorPaise,
      eventPaise,
      totalCostPaise,
      netProfitPaise,
      marginPct,
      tdsRate,
      tdsPaise,
      netReceivableAfterTdsPaise,
    };
  }, [vendorCosts, eventCostRupees, tdsPercent, totals.subtotalPaise, totals.grandTotalPaise]);

  const handleAddLine = () => {
    setLines((prev) => [
      ...prev,
      {
        id: `l_${Date.now()}`,
        description: "",
        hsnSac: "998596",
        quantity: 1,
        unit: "Service",
        rateRupees: "",
        gstRatePercent: workbook === "GST" ? 18 : 0,
        supplyMode: "REGULAR",
        isTaxInclusive: false,
      },
    ]);
  };

  const applySavedExcelTemplate = (tpl: SavedExcelTemplate) => {
    setSelectedSavedTplId(tpl.id);
    if (tpl.notes) setNotes(tpl.notes);
    if (tpl.clientName) {
      const matched = clients.find(
        (c) =>
          c.companyName.toLowerCase().includes(tpl.clientName!.toLowerCase()) ||
          (tpl.clientGstin && c.gstin === tpl.clientGstin)
      );
      if (matched) handleClientChange(matched.id);
    }
    setLines(
      tpl.lines.map((l, idx) => ({
        id: `tpl_${Date.now()}_${idx}`,
        description: l.description,
        hsnSac: l.hsnSac,
        quantity: l.quantity,
        unit: l.unit,
        rateRupees: l.rateRupees,
        gstRatePercent: l.gstRatePercent,
        supplyMode: "REGULAR",
        isTaxInclusive: false,
      }))
    );
    setImportMsg(`Loaded saved Excel format "${tpl.name}". Edit any values and save to generate a new PDF.`);
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setImportMsg(null);
    try {
      const parsed = await parseExcelInvoiceFile(file);
      const tplId = `xltpl_${Date.now()}`;
      const savedTpl: SavedExcelTemplate = {
        id: tplId,
        name: file.name.replace(/\.(xlsx|xls|csv)$/i, ""),
        fileName: file.name,
        clientName: parsed.clientName,
        clientGstin: parsed.clientGstin,
        notes: parsed.notes,
        lines: parsed.lines,
        createdAt: new Date().toISOString(),
      };
      await saveRecord("excel_templates", savedTpl, true, `Saved Excel invoice template ${savedTpl.name}`);

      if (parsed.date) setDate(parsed.date);
      applySavedExcelTemplate(savedTpl);
      setEditingInvoiceId(null);
      setMode("CREATE");
      setImportMsg(
        `Saved "${savedTpl.name}" to your Excel Templates library and loaded ${parsed.lines.length} item(s). Next time, just pick it from the Saved Excel Format dropdown!`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read Excel file.");
    } finally {
      e.target.value = "";
    }
  };

  const resetFormForBlank = () => {
    setEditingInvoiceId(null);
    setSelectedSavedTplId("");
    setImportMsg(null);
    setDateOfEvent("");
    setPlaceOfEvent("");
    setOrderGivenBy("");
    setReminderDate("");
    setTaxMode("AUTO");
    setIsPaSystemBill(false);
    setIncludeSignature(invoiceTemplate.showSignature);
    setVendorCosts([]);
    setEventCostRupees("");
    setTdsPercent("0");
    setNotes("");
    setLines([
      {
        id: `l_${Date.now()}`,
        description: "",
        hsnSac: "998596",
        quantity: 1,
        unit: "Service",
        rateRupees: "",
        gstRatePercent: workbook === "GST" ? 18 : 0,
        supplyMode: "REGULAR",
        isTaxInclusive: false,
      },
    ]);
  };

  const cloneOrEditInvoice = (inv: Invoice, asNew: boolean) => {
    setEditingInvoiceId(asNew ? null : inv.id);
    setKind(inv.kind);
    setWorkbook(inv.workbook);
    setTaxMode(inv.workbook === "NON_GST" ? "NO_GST" : inv.isInterState ? "IGST_18" : "CGST_SGST_18");
    setIsPaSystemBill(Boolean(inv.isPaSystem));
    setIncludeSignature(inv.includeSignature !== undefined ? inv.includeSignature : invoiceTemplate.showSignature);
    setClientId(inv.clientId);
    setDate(asNew ? new Date().toISOString().slice(0, 10) : inv.date);
    setDueDate(inv.dueDate);
    setDateOfEvent(inv.dateOfEvent || "");
    setPlaceOfEvent(inv.placeOfEvent || "");
    setOrderGivenBy(inv.orderGivenBy || "");
    setReminderDate(asNew ? "" : inv.reminderDate || "");
    setPlaceOfSupplyCode(inv.placeOfSupplyStateCode || "27");
    setPaymentTerms(inv.paymentTerms || "15 Days");
    setNotes(inv.notes || "");
    setLines(
      inv.items.map((it, idx) => ({
        id: `ed_${Date.now()}_${idx}`,
        description: it.description,
        hsnSac: it.hsnSac,
        quantity: it.quantity,
        unit: it.unit,
        rateRupees: String(paiseToRupees(it.ratePaise)),
        gstRatePercent: it.gstRatePercent,
        supplyMode: it.supplyMode,
        isTaxInclusive: it.isTaxInclusive,
      }))
    );
    setVendorCosts(
      (inv.internalVendorCosts || []).map((vc, idx) => ({
        id: `vc_${Date.now()}_${idx}`,
        vendorId: vc.vendorId,
        vendorName: vc.vendorName,
        costRupees: String(paiseToRupees(vc.costPaise)),
      }))
    );
    setEventCostRupees(inv.internalEventCostPaise ? String(paiseToRupees(inv.internalEventCostPaise)) : "");
    setTdsPercent(inv.internalTdsPercent !== undefined ? String(inv.internalTdsPercent) : "0");
    setImportMsg(
      asNew
        ? `Cloned ${inv.invoiceNumber} as a new draft. Edit details and save to generate a new PDF.`
        : `Editing ${inv.invoiceNumber}. Save changes to regenerate PDF.`
    );
    setMode("CREATE");
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!company) return;
    if (!selectedClient) {
      setError("Please select a client.");
      return;
    }
    if (totals.grandTotalPaise <= 0) {
      setError("Invoice grand total must be greater than zero.");
      return;
    }

    setSaving(true);
    try {
      const existing = editingInvoiceId ? invoices.find((x) => x.id === editingInvoiceId) : null;
      const prefix = workbook === "GST" ? company.invoicePrefix : company.nonGstInvoicePrefix;
      const counterKey = workbook === "GST" ? "gst_invoice" : "nongst_invoice";
      const invoiceNumber = existing ? existing.invoiceNumber : await allocateNumber(counterKey, prefix);
      const now = new Date().toISOString();
      const invId = existing ? existing.id : `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const paidSoFar = existing ? existing.paidAmountPaise : 0;
      const balanceDue = Math.max(0, totals.grandTotalPaise - paidSoFar);

      const cleanVendorCosts: InvoiceVendorCost[] = vendorCosts
        .filter((v) => v.vendorName.trim() && rupeesToPaise(v.costRupees || "0") > 0)
        .map((v) => ({
          vendorId: v.vendorId,
          vendorName: v.vendorName,
          costPaise: rupeesToPaise(v.costRupees || "0"),
        }));

      const invoice: Invoice = {
        id: invId,
        invoiceNumber,
        kind,
        workbook,
        date,
        dueDate,
        dateOfEvent: dateOfEvent || undefined,
        placeOfEvent: placeOfEvent.trim() || undefined,
        orderGivenBy: orderGivenBy.trim() || undefined,
        reminderDate: reminderDate || undefined,
        financialYear: getIndianFinancialYear(date),
        clientId: selectedClient.id,
        clientName: selectedClient.companyName,
        clientGstin: selectedClient.gstin,
        clientState: getStateByCode(placeOfSupplyCode)?.name || selectedClient.state,
        clientStateCode: selectedClient.stateCode,
        placeOfSupplyStateCode: placeOfSupplyCode,
        isInterState,
        items: computedItems,
        subtotalPaise: totals.subtotalPaise,
        cgstTotalPaise: totals.cgstTotalPaise,
        sgstTotalPaise: totals.sgstTotalPaise,
        igstTotalPaise: totals.igstTotalPaise,
        totalTaxPaise: totals.totalTaxPaise,
        roundOffPaise: totals.roundOffPaise,
        grandTotalPaise: totals.grandTotalPaise,
        paidAmountPaise: paidSoFar,
        balanceDuePaise: balanceDue,
        status: balanceDue === 0 ? "PAID" : paidSoFar > 0 ? "PARTIAL" : "SENT",
        paymentTerms,
        notes,
        internalVendorCosts: cleanVendorCosts.length > 0 ? cleanVendorCosts : undefined,
        internalEventCostPaise: internalProfitCalc.eventPaise > 0 ? internalProfitCalc.eventPaise : undefined,
        internalTdsPercent: internalProfitCalc.tdsRate > 0 ? internalProfitCalc.tdsRate : undefined,
        internalTdsPaise: internalProfitCalc.tdsPaise > 0 ? internalProfitCalc.tdsPaise : undefined,
        isPaSystem: isPaSystemBill || computedItems.some((it) => it.isPaSystem),
        includeSignature,
        createdBy: existing?.createdBy || user?.uid || "sandbox",
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };

      if (!isSandboxMode && companyId) {
        try {
          const pdfDoc = buildInvoicePdfDoc(invoice, company, invoiceTemplate, selectedClient);
          const blob = pdfDoc.output("blob");
          const uploaded = await uploadCompanyFile(
            companyId,
            "invoices",
            `${invoiceNumber.replace(/[/\\]/g, "_")}.pdf`,
            blob,
            "application/pdf"
          );
          invoice.pdfStoragePath = uploaded.storagePath;
          invoice.pdfDownloadUrl = uploaded.downloadUrl;
        } catch {
          // Storage optional on Spark plan
        }
      }

      await saveRecord("invoices", invoice, !existing, `${existing ? "Updated" : "Generated"} ${kind} ${invoiceNumber}`);

      if (!existing && kind !== "PROFORMA" && kind !== "PAYMENT_RECEIPT") {
        const txNum = await allocateNumber(`tx_${workbook}`, workbook === "GST" ? "TXG-" : "TXN-");
        const linkedTx: AccountingTransaction = {
          id: `tx_inv_${invId}`,
          transactionNumber: txNum,
          workbook,
          type: kind === "CREDIT_NOTE" ? "CREDIT_NOTE" : kind === "DEBIT_NOTE" ? "DEBIT_NOTE" : "SALES",
          date,
          financialYear: invoice.financialYear,
          partyId: selectedClient.id,
          partyType: "CLIENT",
          partyName: selectedClient.companyName,
          description: `${kind} ${invoiceNumber}`,
          category: "SALES",
          amountPaise: invoice.subtotalPaise,
          taxableAmountPaise: invoice.subtotalPaise,
          gstRatePercent: computedItems[0]?.gstRatePercent || 0,
          cgstPaise: invoice.cgstTotalPaise,
          sgstPaise: invoice.sgstTotalPaise,
          igstPaise: invoice.igstTotalPaise,
          totalAmountPaise: invoice.grandTotalPaise,
          paymentMode: "BANK",
          referenceNumber: invoiceNumber,
          linkedInvoiceId: invoice.id,
          isGstApplicable: workbook === "GST" && invoice.totalTaxPaise > 0,
          isInputGst: false,
          reconciled: false,
          createdBy: user?.uid || "sandbox",
          createdAt: now,
          updatedAt: now,
        };
        await saveRecord("transactions", linkedTx, true, `Auto-posted sales entry for ${invoiceNumber}`);
      }

      setEditingInvoiceId(null);
      setImportMsg(null);
      setMode("LIST");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create invoice.");
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingInvoice) return;
    const amtPaise = rupeesToPaise(payAmountRupees || "0");
    if (amtPaise <= 0) return;

    const newPaid = Math.min(payingInvoice.grandTotalPaise, payingInvoice.paidAmountPaise + amtPaise);
    const newDue = Math.max(0, payingInvoice.grandTotalPaise - newPaid);
    const now = new Date().toISOString();

    const updated: Invoice = {
      ...payingInvoice,
      paidAmountPaise: newPaid,
      balanceDuePaise: newDue,
      status: newDue === 0 ? "PAID" : "PARTIAL",
      updatedAt: now,
    };
    await saveRecord(
      "invoices",
      updated,
      false,
      `Recorded payment of ${formatINR(amtPaise)} for ${payingInvoice.invoiceNumber}`
    );

    const txNum = await allocateNumber(
      `tx_${payingInvoice.workbook}`,
      payingInvoice.workbook === "GST" ? "TXG-" : "TXN-"
    );
    const receiptTx: AccountingTransaction = {
      id: `tx_rcpt_${Date.now()}`,
      transactionNumber: txNum,
      workbook: payingInvoice.workbook,
      type: "RECEIPT",
      date: payDate,
      financialYear: getIndianFinancialYear(payDate),
      partyId: payingInvoice.clientId,
      partyType: "CLIENT",
      partyName: payingInvoice.clientName,
      description: `Payment received against ${payingInvoice.invoiceNumber}`,
      category: "CLIENT_RECEIPT",
      amountPaise: amtPaise,
      taxableAmountPaise: amtPaise,
      gstRatePercent: 0,
      cgstPaise: 0,
      sgstPaise: 0,
      igstPaise: 0,
      totalAmountPaise: amtPaise,
      paymentMode: payMode,
      referenceNumber: payRef.trim() || payingInvoice.invoiceNumber,
      linkedInvoiceId: payingInvoice.id,
      isGstApplicable: false,
      isInputGst: false,
      reconciled: true,
      createdBy: user?.uid || "sandbox",
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord("transactions", receiptTx, true, `Receipt ${txNum} for ${payingInvoice.invoiceNumber}`);

    setPayingInvoice(null);
    setPayAmountRupees("");
    setPayRef("");
  };

  const openPdfAction = (inv: Invoice, action: "PREVIEW" | "DOWNLOAD" | "PRINT" | "SHARE") => {
    if (!company) return;
    const cl = clients.find((c) => c.id === inv.clientId);
    const doc = buildInvoicePdfDoc(inv, company, invoiceTemplate, cl);
    const safeName = `${inv.invoiceNumber.replace(/[/\\]/g, "_")}.pdf`;

    if (action === "DOWNLOAD") {
      doc.save(safeName);
      return;
    }
    const blob = doc.output("blob");
    const url = URL.createObjectURL(blob);
    if (action === "PREVIEW") {
      setPreviewUrl(url);
    } else if (action === "PRINT") {
      const win = window.open(url, "_blank");
      win?.addEventListener("load", () => win.print());
    } else if (action === "SHARE") {
      const file = new File([blob], safeName, { type: "application/pdf" });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        navigator.share({ title: inv.invoiceNumber, files: [file] }).catch(() => {});
      } else {
        doc.save(safeName);
      }
    }
  };

  const filteredInvoices = useMemo(() => {
    if (statusFilter === "PENDING") return invoices.filter((i) => i.balanceDuePaise > 0 && i.status !== "CANCELLED");
    if (statusFilter === "PAID") return invoices.filter((i) => i.status === "PAID");
    return invoices;
  }, [invoices, statusFilter]);

  const totalPendingPaise = useMemo(
    () => invoices.filter((i) => i.status !== "CANCELLED").reduce((acc, i) => acc + i.balanceDuePaise, 0),
    [invoices]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Invoices, Saved Excel Formats & Profit Tracking
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Upload an Excel format once to reuse anytime, track private vendor costs & profit, and set payment reminders
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={excelInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleExcelUpload}
            className="hidden"
          />
          {canOperate && (
            <button
              onClick={() => excelInputRef.current?.click()}
              className="px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Upload & Save Excel Format
            </button>
          )}
          <button
            onClick={downloadSampleExcelInvoiceTemplate}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium cursor-pointer"
          >
            Sample Excel
          </button>
          <button
            onClick={() => exportInvoicesToExcel(invoices)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export
          </button>
          {isAdmin && (
            <button
              onClick={() => {
                setTplDraft(invoiceTemplate);
                setMode(mode === "TEMPLATE" ? "LIST" : "TEMPLATE");
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" /> Template
            </button>
          )}
          {canOperate && (
            <button
              onClick={() => {
                if (mode === "CREATE") {
                  setMode("LIST");
                } else {
                  resetFormForBlank();
                  setMode("CREATE");
                }
              }}
              className="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> {mode === "CREATE" ? "Back to List" : "Create Invoice"}
            </button>
          )}
        </div>
      </div>

      {/* PDF Preview Modal */}
      {previewUrl && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden">
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-sm font-bold">Invoice PDF Preview</span>
              <button
                onClick={() => {
                  URL.revokeObjectURL(previewUrl);
                  setPreviewUrl(null);
                }}
                className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Close
              </button>
            </div>
            <iframe src={previewUrl} className="w-full flex-1" title="Invoice PDF Preview" />
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {payingInvoice && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleRecordPayment}
            className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-5 space-y-4 border border-slate-200 dark:border-slate-800 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">Record Payment — {payingInvoice.invoiceNumber}</h3>
              <button type="button" onClick={() => setPayingInvoice(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 space-y-1">
              <div>
                Client: <strong>{payingInvoice.clientName}</strong>
              </div>
              <div>
                Pending Balance: <strong className="text-amber-600">{formatINR(payingInvoice.balanceDuePaise)}</strong>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block mb-1 font-medium">Amount Received (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  value={payAmountRupees}
                  onChange={(e) => setPayAmountRupees(e.target.value)}
                  required
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </div>
              <div>
                <label className="block mb-1 font-medium">Payment Date</label>
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  required
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </div>
              <div>
                <label className="block mb-1 font-medium">Mode</label>
                <select
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value as PaymentMode)}
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                >
                  {["BANK", "UPI", "NEFT_RTGS", "CASH", "CHEQUE", "CARD"].map((m) => (
                    <option key={m} value={m} className="dark:bg-slate-900">
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block mb-1 font-medium">Reference / UTR #</label>
                <input
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="UTR / Cheque #"
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayingInvoice(null)} className="px-4 py-2 rounded-xl border border-slate-200">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-semibold">
                Save Payment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Template Editor */}
      {mode === "TEMPLATE" && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
          <h3 className="text-sm font-bold">Admin Invoice Template Editor</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block mb-1 font-medium">Authorized Signatory Name</label>
              <input
                type="text"
                value={tplDraft.authorizedSignatoryName}
                onChange={(e) => setTplDraft({ ...tplDraft, authorizedSignatoryName: e.target.value })}
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div>
              <label className="block mb-1 font-medium">Signatory Title</label>
              <input
                type="text"
                value={tplDraft.authorizedSignatoryTitle}
                onChange={(e) => setTplDraft({ ...tplDraft, authorizedSignatoryTitle: e.target.value })}
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block mb-1 font-medium">Default Terms & Conditions</label>
              <textarea
                rows={3}
                value={tplDraft.termsAndConditions}
                onChange={(e) => setTplDraft({ ...tplDraft, termsAndConditions: e.target.value })}
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>

            {/* Digital Signature Manager */}
            <div className="sm:col-span-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold flex items-center gap-1.5">
                  <PenTool className="w-4 h-4 text-blue-600" />
                  Authorized Digital Signature (Printed on All Invoices)
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tplDraft.showSignature}
                    onChange={(e) => setTplDraft({ ...tplDraft, showSignature: e.target.checked })}
                  />
                  <span className="font-semibold">Print Signature on Invoices</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={sigInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleSignatureImageUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => sigInputRef.current?.click()}
                  className="px-3 py-2 rounded-lg bg-blue-700 text-white font-semibold cursor-pointer"
                >
                  Upload Signature Image (PNG/JPG)
                </button>
                {tplDraft.signatureImageDataUrl && (
                  <button
                    type="button"
                    onClick={() => setTplDraft({ ...tplDraft, signatureImageDataUrl: undefined })}
                    className="px-3 py-2 rounded-lg border border-rose-300 text-rose-600 font-semibold cursor-pointer"
                  >
                    Remove Signature
                  </button>
                )}
              </div>

              {tplDraft.signatureImageDataUrl && (
                <div className="p-2 bg-white rounded-lg border border-slate-200 inline-block">
                  <img
                    src={tplDraft.signatureImageDataUrl}
                    alt="Authorized Signature"
                    className="h-16 object-contain"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[11px] text-slate-500">Or draw your signature below and click Apply:</div>
                <canvas
                  ref={sigCanvasRef}
                  width={320}
                  height={90}
                  onMouseDown={(e) => {
                    const canvas = sigCanvasRef.current;
                    if (!canvas) return;
                    const ctx = canvas.getContext("2d");
                    if (!ctx) return;
                    const rect = canvas.getBoundingClientRect();
                    ctx.beginPath();
                    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
                    ctx.lineWidth = 2;
                    ctx.strokeStyle = "#0f172a";
                    setIsDrawingSig(true);
                  }}
                  onMouseMove={(e) => {
                    if (!isDrawingSig) return;
                    const canvas = sigCanvasRef.current;
                    if (!canvas) return;
                    const ctx = canvas.getContext("2d");
                    if (!ctx) return;
                    const rect = canvas.getBoundingClientRect();
                    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
                    ctx.stroke();
                  }}
                  onMouseUp={() => setIsDrawingSig(false)}
                  onMouseLeave={() => setIsDrawingSig(false)}
                  className="bg-white border border-slate-300 rounded-lg cursor-crosshair"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const canvas = sigCanvasRef.current;
                      if (!canvas) return;
                      const ctx = canvas.getContext("2d");
                      ctx?.clearRect(0, 0, canvas.width, canvas.height);
                    }}
                    className="px-2.5 py-1 rounded-md border border-slate-300 text-[11px]"
                  >
                    Clear Pad
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const canvas = sigCanvasRef.current;
                      if (!canvas) return;
                      setTplDraft((prev) => ({
                        ...prev,
                        signatureImageDataUrl: canvas.toDataURL("image/png"),
                        showSignature: true,
                      }));
                    }}
                    className="px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold"
                  >
                    Apply Drawn Signature
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={() => setMode("LIST")} className="px-4 py-2 rounded-xl border border-slate-200">
              Cancel
            </button>
            <button
              onClick={async () => {
                await updateInvoiceTemplate(tplDraft);
                setMode("LIST");
              }}
              className="px-4 py-2 rounded-xl bg-blue-700 text-white font-semibold"
            >
              Save Template
            </button>
          </div>
        </div>
      )}

      {/* Create / Edit Invoice Workflow */}
      {mode === "CREATE" && (
        <form
          onSubmit={handleCreateInvoice}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5"
        >
          {/* Saved Excel Template Picker */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div>
              <div className="font-bold text-slate-800 dark:text-slate-200">
                Invoice Mode: Blank / Standard OR Saved Excel Format
              </div>
              <div className="text-[11px] text-slate-500">
                Upload an Excel format once and reuse it anytime without re-uploading.
              </div>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={selectedSavedTplId}
                onChange={(e) => {
                  const id = e.target.value;
                  if (!id) {
                    resetFormForBlank();
                  } else {
                    const found = excelTemplates.find((t) => t.id === id);
                    if (found) applySavedExcelTemplate(found);
                  }
                }}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium"
              >
                <option value="">Create Blank / Standard Invoice</option>
                {excelTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    Saved Excel: {t.name} ({t.lines.length} items)
                  </option>
                ))}
              </select>
              {selectedSavedTplId && (
                <button
                  type="button"
                  onClick={() => {
                    removeRecord("excel_templates", selectedSavedTplId, "Removed saved Excel template");
                    setSelectedSavedTplId("");
                  }}
                  className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg"
                  title="Delete saved Excel format"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {importMsg && (
            <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-xs">
              {importMsg}
            </div>
          )}
          {error && <div className="p-2.5 rounded-lg bg-red-50 text-red-700 text-xs">{error}</div>}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div>
              <label className="block mb-1 font-medium">Document Type</label>
              <select
                value={kind}
                onChange={(e) => handleKindChange(e.target.value as InvoiceKind)}
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              >
                <option value="TAX_INVOICE" className="dark:bg-slate-900">Tax Invoice (GST)</option>
                <option value="QUOTATION" className="dark:bg-slate-900">Quotation</option>
                <option value="NON_GST_INVOICE" className="dark:bg-slate-900">Non-GST Invoice</option>
                <option value="PROFORMA" className="dark:bg-slate-900">Proforma Invoice</option>
                <option value="CREDIT_NOTE" className="dark:bg-slate-900">Credit Note</option>
                <option value="DEBIT_NOTE" className="dark:bg-slate-900">Debit Note</option>
                <option value="PAYMENT_RECEIPT" className="dark:bg-slate-900">Payment Receipt</option>
              </select>
            </div>
            <div>
              <label className="block mb-1 font-medium">Select Client *</label>
              <select
                value={clientId}
                onChange={(e) => handleClientChange(e.target.value)}
                required
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              >
                <option value="" className="dark:bg-slate-900">-- Choose Client --</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id} className="dark:bg-slate-900">
                    {c.companyName} {c.gstin ? `(${c.gstin})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block mb-1 font-medium">Invoice Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div>
              <label className="block mb-1 font-medium">Place of Supply</label>
              <select
                value={placeOfSupplyCode}
                onChange={(e) => setPlaceOfSupplyCode(e.target.value)}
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
              <label className="block mb-1 font-medium flex items-center gap-1 text-amber-700 dark:text-amber-400">
                <Bell className="w-3 h-3" /> Private Reminder Date
              </label>
              <input
                type="date"
                value={reminderDate}
                onChange={(e) => setReminderDate(e.target.value)}
                title="Only visible to you on Dashboard; never printed on PDF"
                className="w-full p-2 rounded-lg border border-amber-200 dark:border-amber-800 bg-transparent"
              />
            </div>
            <div>
              <label className="block mb-1 font-medium">Date Of Event</label>
              <input
                type="date"
                value={dateOfEvent}
                onChange={(e) => setDateOfEvent(e.target.value)}
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div>
              <label className="block mb-1 font-medium">Place Of Event</label>
              <input
                type="text"
                value={placeOfEvent}
                onChange={(e) => setPlaceOfEvent(e.target.value)}
                placeholder="e.g. Mumbai / Venue"
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div>
              <label className="block mb-1 font-medium">Order Given By</label>
              <input
                type="text"
                value={orderGivenBy}
                onChange={(e) => setOrderGivenBy(e.target.value)}
                placeholder="Contact / PO name"
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
          </div>

          {/* 4 GST Tax Modes + PA System Asset + Digital Signature Toggles */}
          <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-blue-900 dark:text-blue-200">Select GST / Tax Mode:</span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "CGST_SGST_18", label: "CGST 9% + SGST 9% (18%)" },
                  { id: "IGST_18", label: "IGST 18%" },
                  { id: "NO_GST", label: "No GST (0%)" },
                  { id: "CUSTOM", label: "Custom GST %" },
                  { id: "AUTO", label: "Auto by State" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => applyTaxMode(opt.id as typeof taxMode)}
                    className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                      taxMode === opt.id
                        ? "bg-blue-700 text-white"
                        : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-1 border-t border-blue-200/60 dark:border-blue-900/60">
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-indigo-700 dark:text-indigo-300">
                <input
                  type="checkbox"
                  checked={isPaSystemBill}
                  onChange={(e) => setIsPaSystemBill(e.target.checked)}
                />
                <Volume2 className="w-3.5 h-3.5" />
                PA System Asset Bill (Track on Dashboard)
              </label>

              <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={includeSignature}
                  onChange={(e) => setIncludeSignature(e.target.checked)}
                />
                <PenTool className="w-3.5 h-3.5" />
                Include Digital Signature on PDF
              </label>
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">Line Items</span>
              <button
                type="button"
                onClick={handleAddLine}
                className="text-xs text-blue-700 dark:text-blue-400 font-semibold cursor-pointer"
              >
                + Add Item
              </button>
            </div>
            {lines.map((l, idx) => (
              <div
                key={l.id}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs items-end"
              >
                <div className="sm:col-span-4">
                  <label className="block mb-1 text-[11px] text-slate-400">Description</label>
                  <input
                    type="text"
                    value={l.description}
                    onChange={(e) =>
                      setLines((prev) => prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))
                    }
                    placeholder="Service or product description"
                    required
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block mb-1 text-[11px] text-slate-400">HSN / SAC</label>
                  <input
                    type="text"
                    value={l.hsnSac}
                    onChange={(e) =>
                      setLines((prev) => prev.map((x, i) => (i === idx ? { ...x, hsnSac: e.target.value } : x)))
                    }
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="block mb-1 text-[11px] text-slate-400">Qty</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={l.quantity}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x))
                      )
                    }
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block mb-1 text-[11px] text-slate-400">Rate (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={l.rateRupees}
                    onChange={(e) =>
                      setLines((prev) => prev.map((x, i) => (i === idx ? { ...x, rateRupees: e.target.value } : x)))
                    }
                    placeholder="0.00"
                    required
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                  />
                </div>
                {workbook === "GST" && (
                  <div className="sm:col-span-2">
                    <label className="block mb-1 text-[11px] text-slate-400">GST %</label>
                    <select
                      value={l.gstRatePercent}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, gstRatePercent: Number(e.target.value) } : x))
                        )
                      }
                      className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                    >
                      {[0, 5, 12, 18, 28].map((r) => (
                        <option key={r} value={r} className="dark:bg-slate-900">
                          {r}%
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="sm:col-span-1 flex justify-end">
                  {lines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2 text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Private Internal Vendor & Event Costing (Never Printed on PDF) */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200">
                <Lock className="w-3.5 h-3.5 text-amber-600" />
                Internal Vendor & Event Costing (Private — Never Printed on Invoice PDF)
              </div>
              <button
                type="button"
                onClick={() =>
                  setVendorCosts((prev) => [
                    ...prev,
                    { id: `vc_${Date.now()}`, vendorId: "", vendorName: "", costRupees: "" },
                  ])
                }
                className="text-xs font-semibold text-blue-700 dark:text-blue-400 cursor-pointer"
              >
                + Assign Vendor Cost
              </button>
            </div>

            {vendorCosts.map((vc, idx) => (
              <div key={vc.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <div className="sm:col-span-5">
                  <select
                    value={vc.vendorId}
                    onChange={(e) => {
                      const v = vendors.find((x) => x.id === e.target.value);
                      setVendorCosts((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, vendorId: e.target.value, vendorName: v?.vendorName || "" } : x
                        )
                      );
                    }}
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="">-- Select Saved Vendor --</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.vendorName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <input
                    type="text"
                    value={vc.vendorName}
                    onChange={(e) =>
                      setVendorCosts((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, vendorName: e.target.value } : x))
                      )
                    }
                    placeholder="Vendor name"
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="sm:col-span-2">
                  <input
                    type="number"
                    step="0.01"
                    value={vc.costRupees}
                    onChange={(e) =>
                      setVendorCosts((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, costRupees: e.target.value } : x))
                      )
                    }
                    placeholder="Cost (₹)"
                    className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setVendorCosts((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block mb-1 text-[11px] text-slate-500">Other Event / Direct Cost (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  value={eventCostRupees}
                  onChange={(e) => setEventCostRupees(e.target.value)}
                  placeholder="0.00"
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block mb-1 text-[11px] text-slate-500">
                  Private TDS % (0% or any % — not on PDF)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={tdsPercent}
                  onChange={(e) => setTdsPercent(e.target.value)}
                  placeholder="e.g. 0, 2, 10"
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-500">Taxable Revenue (Excl. GST):</span>
                  <span>{formatINR(totals.subtotalPaise)}</span>
                </div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-500">Less Vendor & Event Costs:</span>
                  <span className="text-rose-600">- {formatINR(internalProfitCalc.totalCostPaise)}</span>
                </div>
                {internalProfitCalc.tdsPaise > 0 && (
                  <>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-500">TDS ({internalProfitCalc.tdsRate}% on Taxable):</span>
                      <span className="text-amber-600">{formatINR(internalProfitCalc.tdsPaise)}</span>
                    </div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-500">Net Bank Receivable (After TDS):</span>
                      <span className="font-semibold text-blue-600">
                        {formatINR(internalProfitCalc.netReceivableAfterTdsPaise)}
                      </span>
                    </div>
                  </>
                )}
                <div className="flex justify-between font-bold pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span>Net Invoice Profit ({internalProfitCalc.marginPct}%):</span>
                  <span className={internalProfitCalc.netProfitPaise >= 0 ? "text-emerald-600" : "text-rose-600"}>
                    {formatINR(internalProfitCalc.netProfitPaise)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
            <div className="space-y-2 sm:w-1/2">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={roundOff} onChange={(e) => setRoundOff(e.target.checked)} />
                <span>Round off Grand Total to nearest ₹1</span>
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notes or payment instructions..."
                className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div className="sm:w-64 space-y-1.5 font-mono">
              <div className="flex justify-between">
                <span>Subtotal (Taxable):</span>
                <span>{formatINR(totals.subtotalPaise)}</span>
              </div>
              {workbook === "GST" &&
                (isInterState ? (
                  <div className="flex justify-between">
                    <span>IGST:</span>
                    <span>{formatINR(totals.igstTotalPaise)}</span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between">
                      <span>CGST:</span>
                      <span>{formatINR(totals.cgstTotalPaise)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>SGST:</span>
                      <span>{formatINR(totals.sgstTotalPaise)}</span>
                    </div>
                  </>
                ))}
              <div className="flex justify-between font-bold text-sm pt-1 border-t border-slate-200 dark:border-slate-700">
                <span>Grand Total:</span>
                <span>{formatINR(totals.grandTotalPaise)}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer"
            >
              {saving ? "Generating..." : editingInvoiceId ? "Update & Regenerate PDF" : "Generate & Save Invoice"}
            </button>
          </div>
        </form>
      )}

      {/* Invoices List + Pending Payments Filter */}
      {mode === "LIST" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              {(["ALL", "PENDING", "PAID"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setStatusFilter(f)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    statusFilter === f
                      ? "bg-blue-700 text-white"
                      : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                  }`}
                >
                  {f === "ALL" ? `All (${invoices.length})` : f === "PENDING" ? `Pending Payments` : "Paid"}
                </button>
              ))}
            </div>
            <div className="text-xs font-semibold text-amber-600">
              Total Pending Receivables: {formatINR(totalPendingPaise)}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-3">Invoice #</th>
                  <th className="p-3">Date / Reminder</th>
                  <th className="p-3">Client</th>
                  <th className="p-3 text-right">Total</th>
                  <th className="p-3 text-right">Balance Due</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions & PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      No invoices found. Click &ldquo;Create Invoice&rdquo; or &ldquo;Upload & Save Excel Format&rdquo;.
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map((inv) => {
                    const internalCost =
                      (inv.internalVendorCosts?.reduce((a, b) => a + b.costPaise, 0) || 0) +
                      (inv.internalEventCostPaise || 0);
                    const estProfit = inv.subtotalPaise - internalCost;
                    return (
                      <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="p-3">
                          <div className="font-mono font-bold text-slate-900 dark:text-white">{inv.invoiceNumber}</div>
                          {internalCost > 0 && (
                            <div className="text-[10px] text-emerald-600 font-mono">
                              Net Profit: {formatINR(estProfit, false)}
                            </div>
                          )}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <div>{inv.date}</div>
                          <div className="text-[11px] text-slate-400">
                            {inv.balanceDuePaise > 0 && inv.reminderDate
                              ? `Remind: ${inv.reminderDate}`
                              : `Due: ${inv.dueDate}`}
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="font-semibold">{inv.clientName}</div>
                          <div className="text-[11px] text-slate-400">
                            {inv.workbook} • {inv.clientGstin || "Unreg"}
                          </div>
                        </td>
                        <td className="p-3 text-right font-mono font-semibold">{formatINR(inv.grandTotalPaise)}</td>
                        <td className="p-3 text-right font-mono font-bold text-amber-600">
                          {formatINR(inv.balanceDuePaise)}
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              inv.status === "PAID"
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                                : inv.status === "OVERDUE"
                                  ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                                  : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                            }`}
                          >
                            {inv.status}
                          </span>
                        </td>
                        <td className="p-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => openPdfAction(inv, "PREVIEW")}
                              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                              title="Preview PDF"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => openPdfAction(inv, "DOWNLOAD")}
                              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                              title="Download PDF"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            {company && (
                              <button
                                onClick={() =>
                                  exportSingleInvoiceKamakhyaExcel(
                                    inv,
                                    company,
                                    clients.find((c) => c.id === inv.clientId)
                                  )
                                }
                                className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                                title="Download Excel Format"
                              >
                                <FileSpreadsheet className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              onClick={() => openPdfAction(inv, "PRINT")}
                              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                              title="Print"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => openPdfAction(inv, "SHARE")}
                              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                              title="Share"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                            </button>
                            {canOperate && (
                              <>
                                <button
                                  onClick={() => cloneOrEditInvoice(inv, false)}
                                  className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                                  title="Edit Invoice"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => cloneOrEditInvoice(inv, true)}
                                  className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950"
                                  title="Clone as New Invoice"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            {isAdmin && (
                              <button
                                onClick={async () => {
                                  if (confirm(`Delete invoice ${inv.invoiceNumber}? This will also remove its linked sales entry.`)) {
                                    await removeRecord("invoices", inv.id, `Deleted invoice ${inv.invoiceNumber}`);
                                    await removeRecord("transactions", `tx_inv_${inv.id}`, `Removed linked sales entry for ${inv.invoiceNumber}`).catch(() => {});
                                  }
                                }}
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950"
                                title="Delete Invoice"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {inv.balanceDuePaise > 0 && canOperate && (
                              <button
                                onClick={() => {
                                  setPayingInvoice(inv);
                                  setPayAmountRupees(String(paiseToRupees(inv.balanceDuePaise)));
                                }}
                                className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                                title="Record Payment"
                              >
                                <IndianRupee className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {inv.balanceDuePaise === 0 && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 ml-1" />
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
