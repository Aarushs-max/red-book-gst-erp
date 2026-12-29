"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { getFirebaseAuth, googleProvider, isFirebaseConfigured } from "@/lib/firebase/client";
import {
  deleteEntity,
  ensureUserCompanyBootstrap,
  getNextSequentialNumber,
  logAuditEvent,
  saveCompanyProfile,
  saveExcelTemplatesList,
  saveInvoiceTemplate,
  subscribeCollection,
  subscribeCompanyProfile,
  subscribeExcelTemplates,
  subscribeInvoiceTemplate,
  upsertEntity,
} from "@/lib/firebase/erpService";
import {
  DEFAULT_INVOICE_TEMPLATE,
  DEMO_BANK_ACCOUNTS,
  DEMO_CLIENTS,
  DEMO_COMPANY_PROFILE,
  DEMO_EVENTS,
  DEMO_EXPENSES,
  DEMO_INVESTMENTS,
  DEMO_INVOICES,
  DEMO_REMINDERS,
  DEMO_TRANSACTIONS,
  DEMO_VENDORS,
} from "@/lib/demo/demoSeed";
import type {
  AccountingTransaction,
  AuditLog,
  BankAccount,
  Client,
  CompanyProfile,
  DocumentRecord,
  EventRecord,
  ExpenseRecord,
  InvestmentRecord,
  Invoice,
  InvoiceTemplateConfig,
  ReminderRecord,
  SavedExcelTemplate,
  UserRole,
  Vendor,
} from "@/types/erp";

export type SyncState = "SYNCED" | "SYNCING" | "OFFLINE" | "SANDBOX";

interface ErpContextValue {
  firebaseConfigured: boolean;
  user: User | null;
  authLoading: boolean;
  isSandboxMode: boolean;
  syncState: SyncState;
  errorBanner: string | null;
  clearError: () => void;
  companyId: string | null;
  role: UserRole;
  company: CompanyProfile | null;
  invoiceTemplate: InvoiceTemplateConfig;
  clients: Client[];
  vendors: Vendor[];
  invoices: Invoice[];
  transactions: AccountingTransaction[];
  bankAccounts: BankAccount[];
  events: EventRecord[];
  expenses: ExpenseRecord[];
  investments: InvestmentRecord[];
  reminders: ReminderRecord[];
  documents: DocumentRecord[];
  auditLogs: AuditLog[];
  excelTemplates: SavedExcelTemplate[];
  activeFy: string;
  setActiveFy: (fy: string) => void;
  signInWithGoogle: () => Promise<void>;
  enterDemoSandbox: () => void;
  logout: () => Promise<void>;
  canWriteFinancials: boolean;
  canOperate: boolean;
  isAdmin: boolean;
  updateCompany: (updates: Partial<CompanyProfile>) => Promise<void>;
  updateInvoiceTemplate: (tpl: InvoiceTemplateConfig) => Promise<void>;
  saveRecord: <T extends { id: string }>(
    col: string,
    entity: T,
    isNew: boolean,
    summary: string
  ) => Promise<void>;
  removeRecord: (col: string, id: string, summary: string) => Promise<void>;
  allocateNumber: (counterKey: string, prefix: string) => Promise<string>;
}

const ErpContext = createContext<ErpContextValue | null>(null);

export function ErpProvider({ children }: { children: React.ReactNode }) {
  const firebaseConfigured = isFirebaseConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isSandboxMode, setIsSandboxMode] = useState(false);
  const [syncState, setSyncState] = useState<SyncState>("SYNCED");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [companyId, setCompanyId] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole>("ADMIN");
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [invoiceTemplate, setInvoiceTemplate] = useState<InvoiceTemplateConfig>(DEFAULT_INVOICE_TEMPLATE);

  const [clients, setClients] = useState<Client[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [transactions, setTransactions] = useState<AccountingTransaction[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [investments, setInvestments] = useState<InvestmentRecord[]>([]);
  const [reminders, setReminders] = useState<ReminderRecord[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [excelTemplates, setExcelTemplates] = useState<SavedExcelTemplate[]>([]);
  const [activeFy, setActiveFy] = useState("2026-27");

  // Online/Offline listener
  useEffect(() => {
    const updateOnline = () => {
      if (isSandboxMode) return;
      setSyncState(navigator.onLine ? "SYNCED" : "OFFLINE");
    };
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, [isSandboxMode]);

  // Firebase Auth listener
  useEffect(() => {
    if (!firebaseConfigured) {
      setAuthLoading(false);
      return;
    }
    const auth = getFirebaseAuth();
    if (!auth) {
      setAuthLoading(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (!u) {
        setCompanyId(null);
        setCompany(null);
        setAuthLoading(false);
        return;
      }
      try {
        setSyncState("SYNCING");
        const boot = await ensureUserCompanyBootstrap({
          uid: u.uid,
          email: u.email || "",
          displayName: u.displayName || u.email || "User",
          photoURL: u.photoURL,
        });
        setCompanyId(boot.companyId);
        setRole(boot.role);
        setIsSandboxMode(false);
        setSyncState(navigator.onLine ? "SYNCED" : "OFFLINE");
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : "Failed to initialize company workspace.");
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, [firebaseConfigured]);

  // Real-time Firestore Subscriptions
  useEffect(() => {
    if (!companyId || isSandboxMode || !firebaseConfigured) return;

    const unsubs = [
      subscribeCompanyProfile(companyId, (prof) => {
        setCompany(prof);
        if (prof?.activeFinancialYear) setActiveFy(prof.activeFinancialYear);
      }),
      subscribeInvoiceTemplate(companyId, (tpl) => {
        if (tpl) setInvoiceTemplate(tpl);
      }),
      subscribeCollection<Client>(companyId, "clients", setClients),
      subscribeCollection<Vendor>(companyId, "vendors", setVendors),
      subscribeCollection<Invoice>(companyId, "invoices", setInvoices),
      subscribeCollection<AccountingTransaction>(companyId, "transactions", setTransactions),
      subscribeCollection<BankAccount>(companyId, "bank_accounts", setBankAccounts, "updatedAt"),
      subscribeCollection<EventRecord>(companyId, "events", setEvents),
      subscribeCollection<ExpenseRecord>(companyId, "expenses", setExpenses),
      subscribeCollection<InvestmentRecord>(companyId, "investments", setInvestments),
      subscribeCollection<ReminderRecord>(companyId, "reminders", setReminders),
      subscribeCollection<DocumentRecord>(companyId, "documents", setDocuments),
      subscribeCollection<AuditLog>(companyId, "audit_logs", setAuditLogs, "timestamp"),
      subscribeExcelTemplates(companyId, setExcelTemplates),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [companyId, isSandboxMode, firebaseConfigured]);

  const signInWithGoogle = async () => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setErrorBanner("Firebase is not configured. Add .env.local or use the Isolated Demo Sandbox.");
      return;
    }
    try {
      setErrorBanner(null);
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Google Sign-In failed.");
    }
  };

  const enterDemoSandbox = () => {
    setIsSandboxMode(true);
    setSyncState("SANDBOX");
    setCompanyId(DEMO_COMPANY_PROFILE.id);
    setRole("ADMIN");
    setCompany(DEMO_COMPANY_PROFILE);
    setInvoiceTemplate(DEFAULT_INVOICE_TEMPLATE);
    setClients(DEMO_CLIENTS);
    setVendors(DEMO_VENDORS);
    setInvoices(DEMO_INVOICES);
    setTransactions(DEMO_TRANSACTIONS);
    setBankAccounts(DEMO_BANK_ACCOUNTS);
    setEvents(DEMO_EVENTS);
    setExpenses(DEMO_EXPENSES);
    setInvestments(DEMO_INVESTMENTS);
    setReminders(DEMO_REMINDERS);
    setDocuments([]);
    setAuditLogs([]);
  };

  const logout = async () => {
    if (isSandboxMode) {
      setIsSandboxMode(false);
      setCompanyId(null);
      setCompany(null);
      return;
    }
    const auth = getFirebaseAuth();
    if (auth) await signOut(auth);
  };

  const actor = useMemo(
    () => ({
      uid: user?.uid || "sandbox_user",
      email: user?.email || "sandbox@redbook.local",
    }),
    [user]
  );

  const updateCompany = async (updates: Partial<CompanyProfile>) => {
    if (!companyId) return;
    if (isSandboxMode) {
      setCompany((prev) => (prev ? { ...prev, ...updates, updatedAt: new Date().toISOString() } : prev));
      return;
    }
    setSyncState("SYNCING");
    await saveCompanyProfile(companyId, actor, updates);
    setSyncState(navigator.onLine ? "SYNCED" : "OFFLINE");
  };

  const updateInvoiceTemplate = async (tpl: InvoiceTemplateConfig) => {
    if (!companyId) return;
    if (isSandboxMode) {
      setInvoiceTemplate(tpl);
      return;
    }
    setSyncState("SYNCING");
    await saveInvoiceTemplate(companyId, actor, tpl);
    setSyncState(navigator.onLine ? "SYNCED" : "OFFLINE");
  };

  const saveRecord = async <T extends { id: string }>(
    col: string,
    entity: T,
    isNew: boolean,
    summary: string
  ) => {
    if (!companyId) return;
    if (col === "excel_templates") {
      const item = entity as unknown as SavedExcelTemplate;
      const next = [item, ...excelTemplates.filter((x) => x.id !== item.id)];
      if (isSandboxMode) {
        setExcelTemplates(next);
        return;
      }
      setSyncState("SYNCING");
      await saveExcelTemplatesList(companyId, actor, next);
      setSyncState(navigator.onLine ? "SYNCED" : "OFFLINE");
      return;
    }
    if (isSandboxMode) {
      const updater = <R extends { id: string }>(setter: React.Dispatch<React.SetStateAction<R[]>>) =>
        setter((prev) => {
          const item = entity as unknown as R;
          const idx = prev.findIndex((p) => p.id === item.id);
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = item;
            return copy;
          }
          return [item, ...prev];
        });
      if (col === "clients") updater(setClients);
      else if (col === "vendors") updater(setVendors);
      else if (col === "invoices") updater(setInvoices);
      else if (col === "transactions") updater(setTransactions);
      else if (col === "bank_accounts") updater(setBankAccounts);
      else if (col === "events") updater(setEvents);
      else if (col === "expenses") updater(setExpenses);
      else if (col === "investments") updater(setInvestments);
      else if (col === "reminders") updater(setReminders);
      else if (col === "documents") updater(setDocuments);
      else if (col === "excel_templates") updater(setExcelTemplates);
      return;
    }
    setSyncState("SYNCING");
    await upsertEntity(companyId, col, entity, actor, isNew, summary);
    setSyncState(navigator.onLine ? "SYNCED" : "OFFLINE");
  };

  const removeRecord = async (col: string, id: string, summary: string) => {
    if (!companyId) return;
    if (col === "excel_templates") {
      const next = excelTemplates.filter((x) => x.id !== id);
      if (isSandboxMode) {
        setExcelTemplates(next);
        return;
      }
      setSyncState("SYNCING");
      await saveExcelTemplatesList(companyId, actor, next);
      setSyncState(navigator.onLine ? "SYNCED" : "OFFLINE");
      return;
    }
    if (isSandboxMode) {
      const remover = <R extends { id: string }>(setter: React.Dispatch<React.SetStateAction<R[]>>) =>
        setter((prev) => prev.filter((p) => p.id !== id));
      if (col === "clients") remover(setClients);
      else if (col === "vendors") remover(setVendors);
      else if (col === "invoices") remover(setInvoices);
      else if (col === "transactions") remover(setTransactions);
      else if (col === "bank_accounts") remover(setBankAccounts);
      else if (col === "events") remover(setEvents);
      else if (col === "expenses") remover(setExpenses);
      else if (col === "investments") remover(setInvestments);
      else if (col === "reminders") remover(setReminders);
      else if (col === "documents") remover(setDocuments);
      else if (col === "excel_templates") remover(setExcelTemplates);
      return;
    }
    setSyncState("SYNCING");
    await deleteEntity(companyId, col, id, actor, summary);
    setSyncState(navigator.onLine ? "SYNCED" : "OFFLINE");
  };

  const allocateNumber = async (counterKey: string, prefix: string): Promise<string> => {
    if (isSandboxMode || !companyId) {
      const count =
        counterKey === "gst_invoice" || counterKey === "nongst_invoice"
          ? invoices.length + 1
          : transactions.length + 1;
      return `${prefix}${String(count).padStart(4, "0")}`;
    }
    return getNextSequentialNumber(companyId, counterKey, prefix, 4);
  };

  const value: ErpContextValue = {
    firebaseConfigured,
    user,
    authLoading,
    isSandboxMode,
    syncState,
    errorBanner,
    clearError: () => setErrorBanner(null),
    companyId,
    role,
    company,
    invoiceTemplate,
    clients,
    vendors,
    invoices,
    transactions,
    bankAccounts,
    events,
    expenses,
    investments,
    reminders,
    documents,
    auditLogs,
    excelTemplates,
    activeFy,
    setActiveFy,
    signInWithGoogle,
    enterDemoSandbox,
    logout,
    canWriteFinancials: role === "ADMIN" || role === "ACCOUNTANT",
    canOperate: role === "ADMIN" || role === "ACCOUNTANT" || role === "EMPLOYEE",
    isAdmin: role === "ADMIN",
    updateCompany,
    updateInvoiceTemplate,
    saveRecord,
    removeRecord,
    allocateNumber,
  };

  // Expose logAuditEvent reference cleanly if needed
  void logAuditEvent;

  return <ErpContext.Provider value={value}>{children}</ErpContext.Provider>;
}

export function useErp() {
  const ctx = useContext(ErpContext);
  if (!ctx) throw new Error("useErp must be used inside ErpProvider");
  return ctx;
}
