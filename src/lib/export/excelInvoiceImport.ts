import * as XLSX from "xlsx";

export interface ImportedExcelLine {
  description: string;
  hsnSac: string;
  quantity: number;
  unit: string;
  rateRupees: string;
  gstRatePercent: number;
}

export interface ImportedExcelInvoice {
  clientName?: string;
  clientGstin?: string;
  invoiceNumber?: string;
  date?: string;
  notes?: string;
  lines: ImportedExcelLine[];
}

function norm(val: unknown): string {
  return String(val ?? "").trim();
}

function toNumber(val: unknown, fallback = 0): number {
  const cleaned = String(val ?? "").replace(/[₹,\s]/g, "");
  const n = Number(cleaned);
  return isNaN(n) ? fallback : n;
}

/**
 * Parses an uploaded Excel (.xlsx/.xls/.csv) invoice file.
 * Supports both structured tables (Description, HSN/SAC, Qty, Rate, GST%)
 * and semi-structured invoice sheets where header metadata appears above the item table.
 */
export async function parseExcelInvoiceFile(file: File): Promise<ImportedExcelInvoice> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: "array" });
  const sheetName = wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "" });

  let clientName: string | undefined;
  let clientGstin: string | undefined;
  let invoiceNumber: string | undefined;
  let date: string | undefined;
  const notesParts: string[] = [];

  // 1. Scan top rows for key-value metadata (Client, GSTIN, Invoice #, Date)
  let headerRowIdx = -1;
  let colMap: Record<string, number> = {};

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r] || [];
    const lowerCells = row.map((c) => norm(c).toLowerCase());

    // Detect table header row if it contains description/item/particulars AND rate/price/amount
    const descIdx = lowerCells.findIndex(
      (c) => c.includes("description") || c.includes("particular") || c.includes("item") || c.includes("service")
    );
    const rateIdx = lowerCells.findIndex(
      (c) => c.includes("rate") || c.includes("price") || c.includes("amount") || c.includes("taxable")
    );

    if (descIdx >= 0 && rateIdx >= 0) {
      headerRowIdx = r;
      colMap = {
        desc: descIdx,
        hsn: lowerCells.findIndex((c) => c.includes("hsn") || c.includes("sac")),
        qty: lowerCells.findIndex((c) => c.includes("qty") || c.includes("quantity")),
        unit: lowerCells.findIndex((c) => c.includes("unit") || c.includes("uom")),
        rate: rateIdx,
        gst: lowerCells.findIndex((c) => c.includes("gst") || c.includes("tax")),
      };
      break;
    }

    // Otherwise scan for metadata labels
    for (let c = 0; c < lowerCells.length - 1; c++) {
      const label = lowerCells[c];
      const val = norm(row[c + 1]);
      if (!val) continue;
      if ((label.includes("client") || label.includes("bill to") || label.includes("customer")) && !clientName) {
        clientName = val;
      } else if (label.includes("gstin") && !clientGstin) {
        clientGstin = val.toUpperCase();
      } else if ((label.includes("invoice no") || label.includes("invoice #") || label.includes("inv no")) && !invoiceNumber) {
        invoiceNumber = val;
      } else if (label === "date" || label.includes("invoice date")) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(val)) date = val;
      } else if (label.includes("note") || label.includes("term")) {
        notesParts.push(val);
      }
    }
  }

  const lines: ImportedExcelLine[] = [];

  if (headerRowIdx >= 0) {
    for (let r = headerRowIdx + 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const desc = norm(row[colMap.desc]);
      if (!desc) continue;
      const lowerDesc = desc.toLowerCase();
      if (
        lowerDesc.startsWith("total") ||
        lowerDesc.startsWith("subtotal") ||
        lowerDesc.startsWith("grand total") ||
        lowerDesc.startsWith("cgst") ||
        lowerDesc.startsWith("sgst") ||
        lowerDesc.startsWith("igst")
      ) {
        continue;
      }

      const qty = colMap.qty >= 0 ? toNumber(row[colMap.qty], 1) || 1 : 1;
      const rateNum = colMap.rate >= 0 ? toNumber(row[colMap.rate], 0) : 0;
      const gstNum = colMap.gst >= 0 ? toNumber(row[colMap.gst], 18) : 18;
      const hsn = colMap.hsn >= 0 ? norm(row[colMap.hsn]) : "998596";
      const unit = colMap.unit >= 0 && norm(row[colMap.unit]) ? norm(row[colMap.unit]) : "Nos";

      if (rateNum > 0 || desc.length > 0) {
        lines.push({
          description: desc,
          hsnSac: hsn,
          quantity: qty,
          unit,
          rateRupees: rateNum > 0 ? String(rateNum) : "",
          gstRatePercent: [0, 5, 12, 18, 28].includes(gstNum) ? gstNum : 18,
        });
      }
    }
  }

  if (lines.length === 0) {
    lines.push({
      description: "Imported Excel Item",
      hsnSac: "998596",
      quantity: 1,
      unit: "Service",
      rateRupees: "",
      gstRatePercent: 18,
    });
  }

  return {
    clientName,
    clientGstin,
    invoiceNumber,
    date,
    notes: notesParts.join("\n") || undefined,
    lines,
  };
}

export function downloadSampleExcelInvoiceTemplate(): void {
  const sheetData = [
    ["Client Name", "Apex Events & Media Pvt Ltd"],
    ["Client GSTIN", "27AABCA9988K1Z2"],
    ["Invoice Date", new Date().toISOString().slice(0, 10)],
    [],
    ["Description", "HSN/SAC", "Qty", "Unit", "Rate", "GST %"],
    ["Corporate Event Production", "998596", 1, "Event", 100000, 18],
    ["LED Wall & Sound Setup", "998596", 2, "Day", 25000, 18],
  ];
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Invoice");
  XLSX.writeFile(wb, "RedBook_Excel_Invoice_Format.xlsx");
}
