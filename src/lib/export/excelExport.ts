import * as XLSX from "xlsx";
import type { AccountingTransaction, Client, CompanyProfile, Invoice } from "@/types/erp";
import { paiseToRupees } from "@/lib/accounting/money";
import { amountInWordsINR } from "./pdfInvoice";

export function exportSingleInvoiceKamakhyaExcel(
  inv: Invoice,
  company: CompanyProfile,
  client?: Client
): void {
  const isGst = inv.workbook === "GST";
  const cgst = isGst && !inv.isInterState ? paiseToRupees(inv.cgstTotalPaise) : 0;
  const sgst = isGst && !inv.isInterState ? paiseToRupees(inv.sgstTotalPaise) : 0;
  const igst = isGst && inv.isInterState ? paiseToRupees(inv.igstTotalPaise) : 0;

  const rows: (string | number)[][] = [
    [company.name || "Kamakhya Events"],
    [`Address : ${company.address || ""}`],
    [
      `${company.udyamNumber ? `Udyam - ${company.udyamNumber}  ` : ""}${company.sacCode ? `SAC Code :- ${company.sacCode} / ` : ""}Gst No - ${company.gstin || ""}`,
    ],
    [`Contact No /- ${company.phone || ""}   email id /- ${company.email || ""}`],
    [inv.kind === "QUOTATION" ? "Quotation" : "Tax Invoice"],
    [],
    ["Bill To:-", inv.clientName],
    ["Address:-", client?.billingAddress || ""],
    ["GST No :-", inv.clientGstin || "Unregistered", "Date Of Event :-", inv.dateOfEvent || ""],
    ["Place Of Event :-", inv.placeOfEvent || inv.clientState || "", "Invoice No :-", inv.invoiceNumber],
    ["Invoice Date :-", inv.date, "Order Given By :-", inv.orderGivenBy || client?.contactPerson || ""],
    [],
    ["Sr.No", "Description", "Qty", "Price"],
    ...inv.items.map((it, i) => [
      i + 1,
      it.description,
      `${it.quantity} ${it.unit}`.trim(),
      paiseToRupees(it.taxableAmountPaise),
    ]),
    [],
    ["Bank Details", "", "Total", paiseToRupees(inv.subtotalPaise)],
    [`Name /- ${company.name}`, "", "9 % CGST", cgst],
    [`A/C No : ${company.bankAccountNumber || ""}`, "", "9 % SGST", sgst],
    [`IFSC Code /- ${company.bankIfsc || ""}`, "", "18 % IGST", igst],
    [
      `Bank Name /- ${company.bankName || ""}   Branch /- ${company.bankBranch || ""}`,
      "",
      "Grand Total",
      paiseToRupees(inv.grandTotalPaise),
    ],
    [],
    [`In words :- ${amountInWordsINR(inv.grandTotalPaise)}`, "", `For, ${company.name}`],
    [`Note /- Make all checks payable to ${company.name}.`],
    ["We are registered under Udyam (MSME), Government of India."],
    ["All the equipments provided on rental basis only ."],
    ['"Thank you for choosing us."'],
  ];

  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Invoice");
  XLSX.writeFile(wb, `${inv.invoiceNumber.replace(/[/\\]/g, "_")}.xlsx`);
}

export function exportTransactionsToExcel(
  transactions: AccountingTransaction[],
  filename = "RedBook_Transactions.xlsx"
): void {
  const rows = transactions.map((t) => ({
    "Transaction #": t.transactionNumber,
    Date: t.date,
    Workbook: t.workbook,
    Type: t.type,
    Party: t.partyName,
    Description: t.description,
    Category: t.category,
    "Payment Mode": t.paymentMode,
    "Reference #": t.referenceNumber,
    "Taxable (INR)": paiseToRupees(t.taxableAmountPaise),
    "GST Rate %": t.gstRatePercent,
    "CGST (INR)": paiseToRupees(t.cgstPaise),
    "SGST (INR)": paiseToRupees(t.sgstPaise),
    "IGST (INR)": paiseToRupees(t.igstPaise),
    "Total (INR)": paiseToRupees(t.totalAmountPaise),
    Reconciled: t.reconciled ? "Yes" : "No",
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Transactions");
  XLSX.writeFile(wb, filename);
}

export function exportInvoicesToExcel(
  invoices: Invoice[],
  filename = "RedBook_Invoices_GST.xlsx"
): void {
  const rows = invoices.map((i) => ({
    "Invoice #": i.invoiceNumber,
    Kind: i.kind,
    Workbook: i.workbook,
    Date: i.date,
    "Due Date": i.dueDate,
    Client: i.clientName,
    "Client GSTIN": i.clientGstin || "Unregistered",
    "Place of Supply": `${i.clientState} (${i.placeOfSupplyStateCode})`,
    "Taxable (INR)": paiseToRupees(i.subtotalPaise),
    "CGST (INR)": paiseToRupees(i.cgstTotalPaise),
    "SGST (INR)": paiseToRupees(i.sgstTotalPaise),
    "IGST (INR)": paiseToRupees(i.igstTotalPaise),
    "Total Tax (INR)": paiseToRupees(i.totalTaxPaise),
    "Grand Total (INR)": paiseToRupees(i.grandTotalPaise),
    "Paid (INR)": paiseToRupees(i.paidAmountPaise),
    "Balance Due (INR)": paiseToRupees(i.balanceDuePaise),
    Status: i.status,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Invoices");
  XLSX.writeFile(wb, filename);
}
