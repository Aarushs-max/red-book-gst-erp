import * as XLSX from "xlsx";
import type { AccountingTransaction, Invoice } from "@/types/erp";
import { paiseToRupees } from "@/lib/accounting/money";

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
