export type UserRole = "ADMIN" | "ACCOUNTANT" | "EMPLOYEE" | "VIEWER";

export type WorkbookType = "GST" | "NON_GST";

export type PaymentMode = "BANK" | "CASH" | "UPI" | "CHEQUE" | "CARD" | "NEFT_RTGS" | "OTHER";

export type InvoiceKind =
  | "TAX_INVOICE"
  | "NON_GST_INVOICE"
  | "QUOTATION"
  | "PROFORMA"
  | "CREDIT_NOTE"
  | "DEBIT_NOTE"
  | "PAYMENT_RECEIPT";

export type InvoiceStatus = "DRAFT" | "SENT" | "PARTIAL" | "PAID" | "OVERDUE" | "CANCELLED";

export type GstSupplyMode = "REGULAR" | "EXEMPT" | "ZERO_RATED";

export type TransactionType =
  | "INCOME"
  | "EXPENSE"
  | "SALES"
  | "PURCHASE"
  | "RECEIPT"
  | "PAYMENT"
  | "JOURNAL"
  | "DEBIT_NOTE"
  | "CREDIT_NOTE"
  | "TRANSFER";

export interface CompanyProfile {
  id: string;
  name: string;
  legalName: string;
  gstin: string;
  pan: string;
  udyamNumber?: string;
  sacCode?: string;
  state: string;
  stateCode: string;
  address: string;
  email: string;
  phone: string;
  website?: string;
  logoUrl?: string;
  bankName: string;
  bankAccountNumber: string;
  bankIfsc: string;
  bankBranch: string;
  upiId?: string;
  activeFinancialYear: string; // e.g. "2026-27"
  financialYears?: string[]; // e.g. ["2024-25", "2025-26", "2026-27"]
  invoicePrefix: string; // e.g. "RB/26-27/"
  nonGstInvoicePrefix: string; // e.g. "NG/26-27/"
  defaultTerms: string;
  createdAt: string;
  updatedAt: string;
}

export interface CompanyMember {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  addedAt: string;
}

export interface InvoiceTemplateConfig {
  id: string;
  name: string;
  accentColor: string;
  headerBgColor: string;
  fontFamily: "helvetica" | "times" | "courier";
  showLogo: boolean;
  showBankDetails: boolean;
  showSignature: boolean;
  showHsnColumn: boolean;
  termsAndConditions: string;
  footerNote: string;
  authorizedSignatoryName: string;
  authorizedSignatoryTitle: string;
  signatureImageUrl?: string;
  signatureImageDataUrl?: string;
  updatedAt: string;
}

export interface Client {
  id: string;
  companyName: string;
  contactPerson: string;
  mobile: string;
  email: string;
  billingAddress: string;
  shippingAddress: string;
  gstin: string;
  gstinVerified?: boolean;
  pan: string;
  state: string;
  stateCode: string;
  paymentTermsDays: number;
  openingBalancePaise: number;
  notes: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Vendor {
  id: string;
  vendorName: string;
  contactPerson: string;
  mobile: string;
  email: string;
  address: string;
  gstin: string;
  pan: string;
  udyamNumber?: string;
  sacCode?: string;
  state: string;
  stateCode: string;
  category: string;
  paymentTermsDays: number;
  openingBalancePaise: number;
  bankAccountName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  notes: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceLineItem {
  id: string;
  description: string;
  hsnSac: string;
  quantity: number;
  unit: string;
  ratePaise: number;
  gstRatePercent: number; // 0, 5, 12, 18, 28
  supplyMode: GstSupplyMode;
  isTaxInclusive: boolean;
  taxableAmountPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  isPaSystem?: boolean;
}

export interface InvoiceVendorCost {
  vendorId: string;
  vendorName: string;
  costPaise: number;
  notes?: string;
}

export interface SavedExcelTemplate {
  id: string;
  name: string;
  fileName: string;
  clientName?: string;
  clientGstin?: string;
  notes?: string;
  lines: {
    description: string;
    hsnSac: string;
    quantity: number;
    unit: string;
    rateRupees: string;
    gstRatePercent: number;
  }[];
  createdAt: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  kind: InvoiceKind;
  workbook: WorkbookType;
  date: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  dateOfEvent?: string;
  placeOfEvent?: string;
  orderGivenBy?: string;
  reminderDate?: string; // Private internal reminder date (never printed on PDF)
  financialYear: string;
  clientId: string;
  clientName: string;
  clientGstin: string;
  clientState: string;
  clientStateCode: string;
  placeOfSupplyStateCode: string;
  isInterState: boolean;
  items: InvoiceLineItem[];
  subtotalPaise: number;
  cgstTotalPaise: number;
  sgstTotalPaise: number;
  igstTotalPaise: number;
  totalTaxPaise: number;
  roundOffPaise: number;
  grandTotalPaise: number;
  paidAmountPaise: number;
  balanceDuePaise: number;
  status: InvoiceStatus;
  paymentTerms: string;
  notes: string;
  // Private internal costing & TDS (never printed on PDF)
  internalVendorCosts?: InvoiceVendorCost[];
  internalEventCostPaise?: number;
  internalTdsPercent?: number;
  internalTdsPaise?: number;
  isPaSystem?: boolean;
  includeSignature?: boolean;
  pdfStoragePath?: string;
  pdfDownloadUrl?: string;
  linkedTransactionId?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AccountingTransaction {
  id: string;
  transactionNumber: string;
  workbook: WorkbookType;
  type: TransactionType;
  date: string; // YYYY-MM-DD
  financialYear: string;
  partyId?: string;
  partyType?: "CLIENT" | "VENDOR" | "INTERNAL";
  partyName: string;
  description: string;
  category: string;
  amountPaise: number; // Base/taxable or gross depending on GST
  taxableAmountPaise: number;
  gstRatePercent: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalAmountPaise: number;
  paymentMode: PaymentMode;
  bankAccountId?: string;
  referenceNumber: string; // Invoice # or ref
  linkedInvoiceId?: string;
  isGstApplicable: boolean;
  isInputGst: boolean;
  reconciled: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface JournalLine {
  accountCode: string;
  accountName: string;
  debitPaise: number;
  creditPaise: number;
}

export interface JournalEntry {
  id: string;
  entryNumber: string;
  date: string;
  financialYear: string;
  workbook: WorkbookType;
  narration: string;
  sourceType: "INVOICE" | "TRANSACTION" | "EXPENSE" | "INVESTMENT" | "MANUAL";
  sourceId?: string;
  lines: JournalLine[];
  totalDebitPaise: number;
  totalCreditPaise: number;
  createdBy: string;
  createdAt: string;
}

export interface BankAccount {
  id: string;
  accountName: string;
  bankName: string;
  accountNumberMasked: string;
  ifsc: string;
  openingBalancePaise: number;
  currentBalancePaise: number;
  isDefault: boolean;
  updatedAt: string;
}

export interface EventRecord {
  id: string;
  eventName: string;
  clientId: string;
  clientName: string;
  eventDate: string;
  location: string;
  projectManager: string;
  estimatedBudgetPaise: number;
  actualCostPaise?: number;
  clientBillingPaise: number;
  paymentsReceivedPaise: number;
  linkedInvoiceId?: string;
  linkedInvoiceNumber?: string;
  status: "PLANNED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type EventExpenseCategory =
  | "VENUE"
  | "TRANSPORTATION"
  | "ACCOMMODATION"
  | "FOOD"
  | "DECORATION"
  | "EQUIPMENT"
  | "LABOUR"
  | "STAFF"
  | "PRINTING"
  | "MARKETING"
  | "OTHER";

export type OfficeExpenseCategory =
  | "RENT"
  | "ELECTRICITY"
  | "INTERNET"
  | "TELEPHONE"
  | "SALARIES"
  | "SOFTWARE"
  | "STATIONERY"
  | "REPAIRS"
  | "MAINTENANCE"
  | "TRAVEL"
  | "MISCELLANEOUS";

export interface ExpenseRecord {
  id: string;
  scope: "EVENT" | "OFFICE";
  classification?: "OPERATING_EXPENSE" | "INVESTMENT" | "ASSET" | "LIABILITY";
  eventId?: string;
  eventName?: string;
  vendorId?: string;
  vendorName?: string;
  category: EventExpenseCategory | OfficeExpenseCategory;
  description: string;
  date: string;
  workbook: WorkbookType;
  amountPaise: number;
  gstPaise: number;
  totalPaise: number;
  paymentMode: PaymentMode;
  isRecurring?: boolean;
  recurrenceInterval?: "MONTHLY" | "QUARTERLY" | "YEARLY";
  receiptUrl?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvestmentRecord {
  id: string;
  name: string;
  category: string; // FD, Mutual Fund, Equity, Bonds, Property, Gold, Other
  investmentDate: string;
  maturityDate?: string;
  initialAmountPaise: number;
  currentValuePaise: number;
  realisedGainLossPaise: number;
  status: "ACTIVE" | "MATURED" | "REDEEMED";
  documentUrl?: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReminderRecord {
  id: string;
  title: string;
  category:
    | "CLIENT_PAYMENT"
    | "VENDOR_PAYMENT"
    | "INVOICE_DUE"
    | "GST_FILING"
    | "MONTHLY_CLOSING"
    | "OFFICE_RENT"
    | "RECURRING_EXPENSE"
    | "INVESTMENT_MATURITY"
    | "TASK"
    | "CUSTOM";
  dueDate: string;
  recurrence: "NONE" | "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  status: "PENDING" | "COMPLETED" | "SNOOZED";
  relatedEntityId?: string;
  notes: string;
  notificationSaved: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentRecord {
  id: string;
  title: string;
  category:
    | "CLIENT_AGREEMENT"
    | "VENDOR_AGREEMENT"
    | "INVOICE"
    | "BILL"
    | "GST_DOC"
    | "PAN_DOC"
    | "BANK_STATEMENT"
    | "EVENT_DOC"
    | "COMPANY_CERT"
    | "OTHER";
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
  downloadUrl: string;
  linkedEntityId?: string;
  uploadedBy: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  action: "CREATE" | "UPDATE" | "DELETE" | "LOGIN" | "EXPORT" | "BACKUP" | "ROLE_CHANGE";
  collection: string;
  documentId: string;
  summary: string;
  actorUid: string;
  actorEmail: string;
  timestamp: string;
}
