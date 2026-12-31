import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  runTransaction,
  onSnapshot,
  query,
  orderBy,
  type Unsubscribe,
} from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { getFirebaseDb, getFirebaseStorage } from "./client";
import type {
  AccountingTransaction,
  AuditLog,
  BankAccount,
  Client,
  CompanyMember,
  CompanyProfile,
  DocumentRecord,
  EventRecord,
  ExpenseRecord,
  InvestmentRecord,
  Invoice,
  InvoiceTemplateConfig,
  ReminderRecord,
  UserRole,
  Vendor,
} from "@/types/erp";

function requireDb() {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not configured. Add .env.local credentials first.");
  return db;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

export async function logAuditEvent(
  companyId: string,
  actor: { uid: string; email: string },
  entry: Omit<AuditLog, "id" | "actorUid" | "actorEmail" | "timestamp">
): Promise<void> {
  const db = requireDb();
  const id = `audit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const payload: AuditLog = {
    id,
    ...entry,
    actorUid: actor.uid,
    actorEmail: actor.email,
    timestamp: new Date().toISOString(),
  };
  await setDoc(doc(db, "companies", companyId, "audit_logs", id), payload);
}

export async function ensureUserCompanyBootstrap(user: {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string | null;
}): Promise<{ companyId: string; role: UserRole }> {
  const db = requireDb();
  const userRef = doc(db, "users", user.uid);
  const userSnap = await getDoc(userRef);

  if (userSnap.exists() && userSnap.data().defaultCompanyId) {
    const companyId = userSnap.data().defaultCompanyId as string;
    const memberSnap = await getDoc(doc(db, "companies", companyId, "members", user.uid));
    const role = (memberSnap.exists() ? memberSnap.data().role : "ADMIN") as UserRole;
    return { companyId, role };
  }

  // Create a new company workspace for first-time user
  const companyId = `comp_${user.uid.slice(0, 8)}_${Date.now().toString(36)}`;
  const now = new Date().toISOString();

  const defaultCompany: CompanyProfile = {
    id: companyId,
    name: `${user.displayName || "My Company"} Enterprises`,
    legalName: `${user.displayName || "My Company"} Enterprises`,
    gstin: "",
    pan: "",
    state: "Maharashtra",
    stateCode: "27",
    address: "Update company address in Settings",
    email: user.email,
    phone: "",
    bankName: "",
    bankAccountNumber: "",
    bankIfsc: "",
    bankBranch: "",
    activeFinancialYear: "2026-27",
    invoicePrefix: "INV/26-27/",
    nonGstInvoicePrefix: "NG/26-27/",
    defaultTerms: "1. Payment due within 15 days.\n2. Subject to local jurisdiction.",
    createdAt: now,
    updatedAt: now,
  };

  const member: CompanyMember = {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName || user.email,
    photoURL: user.photoURL || undefined,
    role: "ADMIN",
    addedAt: now,
  };

  await setDoc(doc(db, "companies", companyId), defaultCompany);
  await setDoc(doc(db, "companies", companyId, "members", user.uid), member);
  await setDoc(
    userRef,
    {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      defaultCompanyId: companyId,
      updatedAt: now,
    },
    { merge: true }
  );

  await logAuditEvent(
    companyId,
    { uid: user.uid, email: user.email },
    {
      action: "CREATE",
      collection: "companies",
      documentId: companyId,
      summary: "Bootstrapped company workspace on first login",
    }
  );

  return { companyId, role: "ADMIN" };
}

export function subscribeCollection<T>(
  companyId: string,
  subcollection: string,
  onData: (items: T[]) => void,
  orderField = "createdAt",
  onError?: (err: Error) => void
): Unsubscribe {
  const db = requireDb();
  const q = query(collection(db, "companies", companyId, subcollection), orderBy(orderField, "desc"));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: T[] = [];
      snapshot.forEach((d) => items.push(d.data() as T));
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else console.warn(`Firestore listener warning (${subcollection}):`, err.message);
    }
  );
}

export function subscribeCompanyProfile(
  companyId: string,
  onData: (profile: CompanyProfile | null) => void
): Unsubscribe {
  const db = requireDb();
  return onSnapshot(
    doc(db, "companies", companyId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as CompanyProfile) : null);
    },
    (err) => console.warn("Firestore company listener warning:", err.message)
  );
}

export function subscribeInvoiceTemplate(
  companyId: string,
  onData: (tpl: InvoiceTemplateConfig | null) => void
): Unsubscribe {
  const db = requireDb();
  return onSnapshot(
    doc(db, "companies", companyId, "settings", "invoice_template"),
    (snap) => {
      onData(snap.exists() ? (snap.data() as InvoiceTemplateConfig) : null);
    },
    (err) => console.warn("Firestore template listener warning:", err.message)
  );
}

export function subscribeExcelTemplates(
  companyId: string,
  onData: (items: import("@/types/erp").SavedExcelTemplate[]) => void
): Unsubscribe {
  const db = requireDb();
  return onSnapshot(
    doc(db, "companies", companyId, "settings", "excel_templates"),
    (snap) => {
      const data = snap.exists() ? (snap.data().items as import("@/types/erp").SavedExcelTemplate[]) : [];
      onData(Array.isArray(data) ? data : []);
    },
    (err) => console.warn("Firestore excel_templates listener warning:", err.message)
  );
}

export async function saveExcelTemplatesList(
  companyId: string,
  actor: { uid: string; email: string },
  items: import("@/types/erp").SavedExcelTemplate[]
): Promise<void> {
  const db = requireDb();
  await setDoc(doc(db, "companies", companyId, "settings", "excel_templates"), {
    items: stripUndefined(items),
    updatedAt: new Date().toISOString(),
  });
  await logAuditEvent(companyId, actor, {
    action: "UPDATE",
    collection: "settings",
    documentId: "excel_templates",
    summary: `Updated saved Excel invoice templates (${items.length})`,
  });
}

export async function saveCompanyProfile(
  companyId: string,
  actor: { uid: string; email: string },
  updates: Partial<CompanyProfile>
): Promise<void> {
  const db = requireDb();
  await updateDoc(doc(db, "companies", companyId), {
    ...stripUndefined(updates),
    updatedAt: new Date().toISOString(),
  });
  await logAuditEvent(companyId, actor, {
    action: "UPDATE",
    collection: "companies",
    documentId: companyId,
    summary: "Updated company profile & settings",
  });
}

export async function saveInvoiceTemplate(
  companyId: string,
  actor: { uid: string; email: string },
  template: InvoiceTemplateConfig
): Promise<void> {
  const db = requireDb();
  await setDoc(doc(db, "companies", companyId, "settings", "invoice_template"), {
    ...stripUndefined(template),
    updatedAt: new Date().toISOString(),
  });
  await logAuditEvent(companyId, actor, {
    action: "UPDATE",
    collection: "settings",
    documentId: "invoice_template",
    summary: "Updated invoice template configuration",
  });
}

export async function upsertEntity<T extends { id: string }>(
  companyId: string,
  subcollection: string,
  entity: T,
  actor: { uid: string; email: string },
  isNew: boolean,
  summary: string
): Promise<void> {
  const db = requireDb();
  await setDoc(doc(db, "companies", companyId, subcollection, entity.id), stripUndefined(entity), {
    merge: true,
  });
  await logAuditEvent(companyId, actor, {
    action: isNew ? "CREATE" : "UPDATE",
    collection: subcollection,
    documentId: entity.id,
    summary,
  });
}

export async function deleteEntity(
  companyId: string,
  subcollection: string,
  id: string,
  actor: { uid: string; email: string },
  summary: string
): Promise<void> {
  const db = requireDb();
  await deleteDoc(doc(db, "companies", companyId, subcollection, id));
  await logAuditEvent(companyId, actor, {
    action: "DELETE",
    collection: subcollection,
    documentId: id,
    summary,
  });
}

/**
 * Atomic sequential counter for Invoice Numbers & Transaction Numbers (prevents duplicates across devices).
 */
export async function getNextSequentialNumber(
  companyId: string,
  counterKey: string,
  prefix: string,
  padDigits = 4
): Promise<string> {
  const db = requireDb();
  const counterRef = doc(db, "companies", companyId, "counters", counterKey);
  const nextVal = await runTransaction(db, async (tx) => {
    const snap = await tx.get(counterRef);
    const current = snap.exists() ? (snap.data().seq as number) || 0 : 0;
    const next = current + 1;
    tx.set(counterRef, { seq: next, updatedAt: new Date().toISOString() }, { merge: true });
    return next;
  });
  return `${prefix}${String(nextVal).padStart(padDigits, "0")}`;
}

export async function uploadCompanyFile(
  companyId: string,
  folder: string,
  fileName: string,
  blob: Blob | Uint8Array,
  contentType?: string
): Promise<{ storagePath: string; downloadUrl: string }> {
  const storage = getFirebaseStorage();
  if (!storage) throw new Error("Firebase Storage is not configured.");
  const storagePath = `companies/${companyId}/${folder}/${Date.now()}_${fileName}`;
  const fileRef = ref(storage, storagePath);
  await uploadBytes(fileRef, blob, contentType ? { contentType } : undefined);
  const downloadUrl = await getDownloadURL(fileRef);
  return { storagePath, downloadUrl };
}

export async function exportFullCompanyBackup(companyId: string): Promise<Record<string, unknown>> {
  const db = requireDb();
  const collectionsToExport = [
    "clients",
    "vendors",
    "invoices",
    "transactions",
    "bank_accounts",
    "events",
    "expenses",
    "investments",
    "reminders",
    "documents",
    "audit_logs",
  ];
  const backup: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    companyId,
  };
  const companySnap = await getDoc(doc(db, "companies", companyId));
  backup.company = companySnap.exists() ? companySnap.data() : null;

  for (const colName of collectionsToExport) {
    const snap = await getDocs(collection(db, "companies", companyId, colName));
    backup[colName] = snap.docs.map((d) => d.data());
  }
  return backup;
}

export type ErpCollectionMap = {
  clients: Client[];
  vendors: Vendor[];
  invoices: Invoice[];
  transactions: AccountingTransaction[];
  bank_accounts: BankAccount[];
  events: EventRecord[];
  expenses: ExpenseRecord[];
  investments: InvestmentRecord[];
  reminders: ReminderRecord[];
  documents: DocumentRecord[];
  audit_logs: AuditLog[];
};
