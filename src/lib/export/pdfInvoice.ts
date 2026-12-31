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

  let result = `${parts.join(" ")} Rupees`;
  if (remPaise > 0) {
    result += ` and ${twoDigitsToWords(remPaise)} Paise`;
  }
  return `${result} Only`;
}

function invoiceTitle(kind: Invoice["kind"]): string {
  switch (kind) {
    case "TAX_INVOICE":
      return "TAX INVOICE";
    case "NON_GST_INVOICE":
      return "INVOICE (NON-GST)";
    case "PROFORMA":
      return "PROFORMA INVOICE";
    case "CREDIT_NOTE":
      return "CREDIT NOTE";
    case "DEBIT_NOTE":
      return "DEBIT NOTE";
    case "PAYMENT_RECEIPT":
      return "PAYMENT RECEIPT";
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
  const font = template.fontFamily || "helvetica";
  doc.setFont(font, "normal");

  // Header Banner
  doc.setFillColor(248, 250, 252);
  doc.rect(12, 10, pageWidth - 24, 34, "F");
  doc.setDrawColor(203, 213, 225);
  doc.rect(12, 10, pageWidth - 24, 34, "S");

  // Company Name & Details (Left)
  doc.setFont(font, "bold");
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(company.legalName || company.name, 16, 18);

  doc.setFont(font, "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const addrLines = doc.splitTextToSize(company.address || "", 95);
  doc.text(addrLines, 16, 23);
  const metaY = 23 + addrLines.length * 4;
  doc.text(
    `GSTIN: ${company.gstin || "N/A"}  |  State: ${company.state} (${company.stateCode})`,
    16,
    metaY
  );
  doc.text(`Email: ${company.email || "-"}  |  Ph: ${company.phone || "-"}`, 16, metaY + 4);

  // Invoice Title & Meta (Right)
  doc.setFont(font, "bold");
  doc.setFontSize(13);
  doc.setTextColor(30, 58, 138);
  doc.text(invoiceTitle(invoice.kind), pageWidth - 16, 18, { align: "right" });

  doc.setFont(font, "normal");
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(`Invoice #: ${invoice.invoiceNumber}`, pageWidth - 16, 25, { align: "right" });
  doc.text(`Date: ${invoice.date}`, pageWidth - 16, 30, { align: "right" });
  doc.text(`Due Date: ${invoice.dueDate}`, pageWidth - 16, 35, { align: "right" });
  doc.text(
    `Supply: ${invoice.isInterState ? "Inter-State (IGST)" : "Intra-State (CGST+SGST)"}`,
    pageWidth - 16,
    40,
    { align: "right" }
  );

  // Bill To Box
  const billY = 48;
  doc.setDrawColor(226, 232, 240);
  doc.rect(12, billY, pageWidth - 24, 26, "S");
  doc.setFont(font, "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text("BILL TO", 16, billY + 5);

  doc.setFont(font, "bold");
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(invoice.clientName, 16, billY + 11);

  doc.setFont(font, "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  const clientAddr = client?.billingAddress || "";
  if (clientAddr) {
    doc.text(doc.splitTextToSize(clientAddr, 110), 16, billY + 16);
  }
  doc.text(
    `Client GSTIN: ${invoice.clientGstin || "Unregistered"}  |  Place of Supply: ${invoice.clientState} (${invoice.placeOfSupplyStateCode})`,
    16,
    billY + 23
  );

  // Line Items Table
  const isGst = invoice.workbook === "GST";
  const head = isGst
    ? [
        [
          "#",
          "Description",
          ...(template.showHsnColumn ? ["HSN/SAC"] : []),
          "Qty",
          "Rate",
          "Taxable",
          invoice.isInterState ? "IGST" : "CGST + SGST",
          "Total",
        ],
      ]
    : [["#", "Description", "Qty", "Rate", "Amount"]];

  const body = invoice.items.map((item, idx) => {
    if (!isGst) {
      return [
        String(idx + 1),
        item.description,
        `${item.quantity} ${item.unit}`,
        formatPdfINR(item.ratePaise),
        formatPdfINR(item.totalPaise),
      ];
    }
    const taxStr = invoice.isInterState
      ? `${formatPdfINR(item.igstPaise)} (${item.gstRatePercent}%)`
      : `${formatPdfINR(item.cgstPaise + item.sgstPaise)} (${item.gstRatePercent}%)`;
    return [
      String(idx + 1),
      item.description,
      ...(template.showHsnColumn ? [item.hsnSac || "-"] : []),
      `${item.quantity} ${item.unit}`,
      formatPdfINR(item.ratePaise),
      formatPdfINR(item.taxableAmountPaise),
      taxStr,
      formatPdfINR(item.totalPaise),
    ];
  });

  autoTable(doc, {
    startY: billY + 30,
    head,
    body,
    margin: { left: 12, right: 12 },
    styles: { font, fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [30, 58, 138], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const finalY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 120) + 6;

  // Totals Summary (Right)
  const summaryX = pageWidth - 82;
  let curY = finalY;
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);

  const addRow = (label: string, val: string, bold = false) => {
    doc.setFont(font, bold ? "bold" : "normal");
    doc.text(label, summaryX, curY);
    doc.text(val, pageWidth - 14, curY, { align: "right" });
    curY += 5.5;
  };

  addRow("Subtotal (Taxable):", formatPdfINR(invoice.subtotalPaise));
  if (isGst) {
    if (invoice.isInterState) {
      addRow("IGST:", formatPdfINR(invoice.igstTotalPaise));
    } else {
      addRow("CGST:", formatPdfINR(invoice.cgstTotalPaise));
      addRow("SGST:", formatPdfINR(invoice.sgstTotalPaise));
    }
  }
  if (invoice.roundOffPaise !== 0) {
    addRow("Round Off:", formatPdfINR(invoice.roundOffPaise));
  }
  doc.setDrawColor(148, 163, 184);
  doc.line(summaryX, curY - 2, pageWidth - 12, curY - 2);
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  addRow("Grand Total:", formatPdfINR(invoice.grandTotalPaise), true);

  // Amount in words (Left)
  doc.setFont(font, "bold");
  doc.setFontSize(8.5);
  doc.text("Amount in Words:", 12, finalY);
  doc.setFont(font, "normal");
  doc.text(doc.splitTextToSize(amountInWordsINR(invoice.grandTotalPaise), 100), 12, finalY + 5);

  // Bank Details & Terms
  let bottomY = Math.max(curY + 8, finalY + 24);
  if (template.showBankDetails && company.bankName) {
    doc.setFont(font, "bold");
    doc.setFontSize(8.5);
    doc.text("Bank Details for Payment:", 12, bottomY);
    doc.setFont(font, "normal");
    doc.text(
      `Bank: ${company.bankName} | A/C: ${company.bankAccountNumber} | IFSC: ${company.bankIfsc}`,
      12,
      bottomY + 4.5
    );
    if (company.upiId) {
      doc.text(`UPI ID: ${company.upiId}`, 12, bottomY + 9);
    }
    bottomY += 15;
  }

  // Terms
  const termsText = invoice.paymentTerms
    ? `Payment Terms: ${invoice.paymentTerms}\n${template.termsAndConditions}`
    : template.termsAndConditions;
  doc.setFont(font, "bold");
  doc.setFontSize(8);
  doc.text("Terms & Conditions:", 12, bottomY);
  doc.setFont(font, "normal");
  doc.text(doc.splitTextToSize(termsText, 115), 12, bottomY + 4);

  // Signature block
  const shouldShowSig =
    invoice.includeSignature !== undefined ? invoice.includeSignature : template.showSignature;
  if (shouldShowSig) {
    doc.setFont(font, "bold");
    doc.setFontSize(8.5);
    doc.text(`For ${company.name}`, pageWidth - 14, bottomY, { align: "right" });
    const sigImg = template.signatureImageDataUrl || template.signatureImageUrl;
    if (sigImg && sigImg.startsWith("data:image/")) {
      try {
        const imgFmt = sigImg.includes("image/png") ? "PNG" : "JPEG";
        doc.addImage(sigImg, imgFmt, pageWidth - 46, bottomY + 2, 32, 13);
      } catch {
        // Ignore invalid image data URL
      }
    }
    doc.setFont(font, "normal");
    doc.text(template.authorizedSignatoryName || "Authorized Signatory", pageWidth - 14, bottomY + 18, {
      align: "right",
    });
    doc.setFontSize(7.5);
    doc.text(template.authorizedSignatoryTitle || "", pageWidth - 14, bottomY + 22, { align: "right" });
  }

  return doc;
}
