import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { Client, CompanyProfile, Invoice, InvoiceTemplateConfig } from "@/types/erp";
import { paiseToRupees } from "@/lib/accounting/money";

function formatPdfINR(paise: number): string {
  const num = paiseToRupees(paise);
  return `Rs. ${new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num)}`;
}

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seven", "Eighty", "Ninety"];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return `${TENS[t]}${o ? " " + ONES[o] : ""}`.trim();
}

export function amountInWordsINR(paise: number): string {
  const rupees = Math.floor(Math.abs(paise) / 100);
  const remPaise = Math.abs(paise) % 100;
  if (rupees === 0 && remPaise === 0) return "Zero Rupees Only";

  const crore = Math.floor(rupees / 10000000);
  const lakh = Math.floor((rupees % 10000000) / 100000);
  const thousand = Math.floor((rupees % 100000) / 1000);
  const hundred = Math.floor((rupees % 1000) / 100);
  const rest = rupees % 100;

  const parts: string[] = [];
  if (crore) parts.push(`${twoDigitsToWords(crore)} Crore`);
  if (lakh) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred) parts.push(`${ONES[hundred]} Hundred`);
  if (rest) parts.push(twoDigitsToWords(rest));

  let result = `Rupees ${parts.join(" ")}`;
  if (remPaise > 0) {
    result += ` and ${twoDigitsToWords(remPaise)} Paise`;
  }
  return `${result} Only.`;
}

function invoiceTitle(kind: Invoice["kind"]): string {
  switch (kind) {
    case "TAX_INVOICE":
      return "Tax Invoice";
    case "NON_GST_INVOICE":
      return "Invoice (Non-GST)";
    case "QUOTATION":
      return "Quotation";
    case "PROFORMA":
      return "Proforma Invoice";
    case "CREDIT_NOTE":
      return "Credit Note";
    case "DEBIT_NOTE":
      return "Debit Note";
    case "PAYMENT_RECEIPT":
      return "Payment Receipt";
  }
}

export function buildInvoicePdfDoc(
  invoice: Invoice,
  company: CompanyProfile,
  template: InvoiceTemplateConfig,
  client?: Client
): jsPDF {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const left = 14;
  const right = pageWidth - 14;
  const contentW = right - left;
  const font = template.fontFamily || "times";
  const compName = company.name || "Kamakhya Events";

  // Top Header Box (Gray background with bold Navy Company Name)
  let y = 12;
  doc.setFillColor(217, 217, 217);
  doc.rect(left, y, contentW, 14, "FD");
  doc.setFont(font, "bold");
  doc.setFontSize(22);
  doc.setTextColor(30, 58, 110);
  doc.text(compName, pageWidth / 2, y + 10, { align: "center" });
  y += 14;

  // Address, Udyam/SAC/GST, Contact/Email rows
  doc.setTextColor(15, 23, 42);
  doc.setFont(font, "normal");
  doc.setFontSize(8.5);

  const infoRows = [
    `Address : ${company.address || "Shop no-9, Jolly Board Building, Karve Nagar, Kanjurmarg (East) Mumbai - 400042."}`,
    `${company.udyamNumber ? `Udyam - ${company.udyamNumber}   ` : ""}${company.sacCode ? `SAC Code :- ${company.sacCode} / ` : ""}Gst No - ${company.gstin || "N/A"}`,
    `Contact No /- ${company.phone || "-"}     email id /- ${company.email || "-"}`,
  ];

  for (const rowText of infoRows) {
    doc.rect(left, y, contentW, 5.5, "S");
    doc.text(rowText, pageWidth / 2, y + 3.9, { align: "center", maxWidth: contentW - 4 });
    y += 5.5;
  }

  // Document Title Row (Tax Invoice / Quotation / etc.)
  doc.rect(left, y, contentW, 6.5, "S");
  doc.setFont(font, "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(30, 58, 110);
  doc.text(invoiceTitle(invoice.kind), pageWidth / 2, y + 4.5, { align: "center" });
  y += 6.5;

  // Spacer row
  doc.rect(left, y, contentW, 3.5, "S");
  y += 3.5;

  // Bill To & Invoice Metadata Grid
  const col1W = 28;
  const col2W = 68;
  const col3W = 30;
  const col4W = contentW - col1W - col2W - col3W;
  const clientAddr = client?.billingAddress || "";
  const isQuote = invoice.kind === "QUOTATION";

  autoTable(doc, {
    startY: y,
    margin: { left, right: left },
    theme: "grid",
    styles: {
      font,
      fontSize: 8.5,
      cellPadding: 1.8,
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
      textColor: [15, 23, 42],
    },
    body: [
      [
        { content: "Bill To:-", styles: { fontStyle: "bold", halign: "center" } },
        { content: invoice.clientName, colSpan: 3, styles: { fontStyle: "bold" } },
      ],
      [
        { content: "Address:-", styles: { fontStyle: "bold", halign: "center" } },
        { content: clientAddr || "-", colSpan: 3, styles: { minCellHeight: 11 } },
      ],
      [
        { content: "GST No :-", styles: { fontStyle: "bold", halign: "center" } },
        { content: invoice.clientGstin || "Unregistered" },
        { content: "Date Of Event :-", styles: { fontStyle: "bold", halign: "center" } },
        { content: invoice.dateOfEvent || "-" },
      ],
      [
        { content: "Place Of Event :-", styles: { fontStyle: "bold", halign: "center" } },
        { content: invoice.placeOfEvent || invoice.clientState || "-" },
        { content: isQuote ? "Quotation No :-" : "Invoice No :-", styles: { fontStyle: "bold", halign: "center" } },
        { content: invoice.invoiceNumber, styles: { fontStyle: "bold" } },
      ],
      [
        { content: isQuote ? "Quote Date :-" : "Invoice Date :-", styles: { fontStyle: "bold", halign: "center" } },
        { content: invoice.date },
        { content: "Order Given By :-", styles: { fontStyle: "bold", halign: "center" } },
        { content: invoice.orderGivenBy || client?.contactPerson || "-" },
      ],
    ],
    columnStyles: {
      0: { cellWidth: col1W },
      1: { cellWidth: col2W },
      2: { cellWidth: col3W },
      3: { cellWidth: col4W },
    },
  });

  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 35) + 3.5;

  // Line Items Table: Sr.No | Description | Qty | Price
  const itemRows: (string | { content: string; styles?: Record<string, unknown> })[][] = invoice.items.map(
    (item, idx) => [
      { content: String(idx + 1), styles: { halign: "center" } },
      { content: item.description },
      { content: `${item.quantity} ${item.unit}`.trim(), styles: { halign: "center" } },
      { content: formatPdfINR(item.taxableAmountPaise), styles: { halign: "right" } },
    ]
  );

  // Pad to minimum 10 rows to preserve the clean Kamakhya Events invoice proportions
  while (itemRows.length < 10) {
    itemRows.push(["", "", "", ""]);
  }

  autoTable(doc, {
    startY: y,
    margin: { left, right: left },
    theme: "grid",
    head: [["Sr.No", "Description", "Qty", "Price"]],
    body: itemRows,
    styles: {
      font,
      fontSize: 8.5,
      cellPadding: 1.8,
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
      textColor: [15, 23, 42],
      minCellHeight: 5.5,
    },
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: [15, 23, 42],
      fontStyle: "bold",
      halign: "center",
      lineColor: [0, 0, 0],
      lineWidth: 0.3,
    },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: contentW - 20 - 24 - 38 },
      2: { cellWidth: 24 },
      3: { cellWidth: 38 },
    },
  });

  y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 60;

  // Tax rows logic: show CGST 9%, SGST 9%, IGST 18% cleanly with Rs. 0.00 for inactive
  const isGst = invoice.workbook === "GST";
  const cgstDisplay = isGst && !invoice.isInterState ? formatPdfINR(invoice.cgstTotalPaise) : "Rs. 0.00";
  const sgstDisplay = isGst && !invoice.isInterState ? formatPdfINR(invoice.sgstTotalPaise) : "Rs. 0.00";
  const igstDisplay = isGst && invoice.isInterState ? formatPdfINR(invoice.igstTotalPaise) : "Rs. 0.00";

  // Bank Details + Totals Split Table
  autoTable(doc, {
    startY: y,
    margin: { left, right: left },
    theme: "grid",
    styles: {
      font,
      fontSize: 8.5,
      cellPadding: 1.8,
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
      textColor: [15, 23, 42],
    },
    body: [
      [
        { content: "Bank Details", colSpan: 2, styles: { fontStyle: "bold" } },
        { content: "Total", styles: { fontStyle: "bold", halign: "center" } },
        { content: formatPdfINR(invoice.subtotalPaise), styles: { fontStyle: "bold", halign: "right" } },
      ],
      [
        { content: `Name /- ${compName}`, colSpan: 2 },
        { content: "9 % CGST", styles: { fontStyle: "bold", halign: "center" } },
        { content: cgstDisplay, styles: { halign: "right" } },
      ],
      [
        { content: `A/C No : ${company.bankAccountNumber || "-"}`, colSpan: 2 },
        { content: "9 % SGST", styles: { fontStyle: "bold", halign: "center" } },
        { content: sgstDisplay, styles: { halign: "right" } },
      ],
      [
        { content: `IFSC Code /- ${company.bankIfsc || "-"}`, colSpan: 2 },
        { content: "18 % IGST", styles: { fontStyle: "bold", halign: "center" } },
        { content: igstDisplay, styles: { halign: "right" } },
      ],
      [
        {
          content: `Bank Name /- ${company.bankName || "-"}   Branch /- ${company.bankBranch || "-"}`,
          colSpan: 2,
        },
        { content: "Grand Total", styles: { fontStyle: "bold", halign: "center" } },
        { content: formatPdfINR(invoice.grandTotalPaise), styles: { fontStyle: "bold", halign: "right" } },
      ],
    ],
    columnStyles: {
      0: { cellWidth: contentW - 24 - 38 - 40 },
      1: { cellWidth: 40 },
      2: { cellWidth: 24 },
      3: { cellWidth: 38 },
    },
  });

  y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 32;

  // In Words + Authorized Signatory Split Box
  const wordsBoxW = contentW - 62;
  const sigBoxW = 62;
  const wordsH = 22;

  doc.setDrawColor(0, 0, 0);
  doc.rect(left, y, wordsBoxW, wordsH, "S");
  doc.rect(left + wordsBoxW, y, sigBoxW, wordsH, "S");

  doc.setFont(font, "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(30, 58, 110);
  const wordsText = doc.splitTextToSize(`In words :- ${amountInWordsINR(invoice.grandTotalPaise)}`, wordsBoxW - 4);
  doc.text(wordsText, left + 2, y + 9);

  // Signature inside right box
  const shouldShowSig =
    invoice.includeSignature !== undefined ? invoice.includeSignature : template.showSignature;
  doc.setTextColor(15, 23, 42);
  if (shouldShowSig) {
    const sigImg = template.signatureImageDataUrl || template.signatureImageUrl;
    if (sigImg && sigImg.startsWith("data:image/")) {
      try {
        const imgFmt = sigImg.includes("image/png") ? "PNG" : "JPEG";
        doc.addImage(sigImg, imgFmt, left + wordsBoxW + 14, y + 1.5, 34, 11);
      } catch {
        // Ignore invalid image
      }
    }
  }
  doc.setFont(font, "bold");
  doc.setFontSize(8);
  doc.text(`For, ${compName}`, left + wordsBoxW + sigBoxW / 2, y + 15.5, { align: "center" });
  doc.text(`( ${template.authorizedSignatoryName || "Authorized Signatory"} )`, left + wordsBoxW + sigBoxW / 2, y + 19.5, {
    align: "center",
  });

  y += wordsH;

  // Footer Notes Rows
  const footerNotes = [
    `Note /- Make all checks payable to ${compName}.`,
    "We are registered under Udyam (MSME), Government of India.",
    "All the equipments provided on rental basis only .",
  ];
  doc.setFont(font, "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(30, 58, 110);

  for (const line of footerNotes) {
    doc.rect(left, y, contentW, 5.5, "S");
    doc.text(line, left + 2, y + 3.9);
    y += 5.5;
  }

  // Thank You Row
  doc.rect(left, y, contentW, 6.5, "S");
  doc.setFont(font, "bold");
  doc.setTextColor(15, 23, 42);
  doc.text(`"Thank you for choosing us."`, pageWidth / 2, y + 4.5, { align: "center" });
  y += 6.5;

  // Heavy Outer Frame Border
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.7);
  doc.rect(left, 12, contentW, y - 12, "S");

  return doc;
}
