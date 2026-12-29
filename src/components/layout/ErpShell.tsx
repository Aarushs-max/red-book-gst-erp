"use client";

import React, { useMemo, useState } from "react";
import {
  BarChart3,
  BookOpen,
  Briefcase,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PiggyBank,
  Search,
  Settings,
  Sun,
  Users,
  X,
  Cloud,
  CloudOff,
} from "lucide-react";
import { useErp } from "@/context/ErpContext";
import { DashboardView } from "@/components/erp/DashboardView";
import { WorkbooksView } from "@/components/erp/WorkbooksView";
import { ClientsVendorsView } from "@/components/erp/ClientsVendorsView";
import { InvoiceGeneratorView } from "@/components/erp/InvoiceGeneratorView";
import { AnalyticsReportsView } from "@/components/erp/AnalyticsReportsView";
import {
  EventsExpensesView,
  InvestmentsRemindersView,
  SettingsBackupView,
} from "@/components/erp/OperationsView";

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "invoices", label: "Invoices & PDF", icon: FileText },
  { id: "workbooks", label: "GST & Non-GST Books", icon: BookOpen },
  { id: "clients", label: "Clients & Vendors", icon: Users },
  { id: "analytics", label: "Analytics & GST Reports", icon: BarChart3 },
  { id: "events", label: "Events & Office Exp.", icon: Briefcase },
  { id: "investments", label: "Investments & Reminders", icon: PiggyBank },
  { id: "settings", label: "Settings & Backups", icon: Settings },
];

export function ErpShell() {
  const {
    company,
    role,
    syncState,
    isSandboxMode,
    activeFy,
    setActiveFy,
    logout,
    clients,
    invoices,
    transactions,
  } = useErp();

  const [activeTab, setActiveTab] = useState("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");

  const toggleDark = () => {
    setDarkMode((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      return next;
    });
  };

  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    const hits: { label: string; sub: string; tab: string }[] = [];
    clients
      .filter((c) => c.companyName.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((c) => hits.push({ label: c.companyName, sub: "Client", tab: "clients" }));
    invoices
      .filter((i) => i.invoiceNumber.toLowerCase().includes(q) || i.clientName.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((i) => hits.push({ label: i.invoiceNumber, sub: `Invoice • ${i.clientName}`, tab: "invoices" }));
    transactions
      .filter((t) => t.transactionNumber.toLowerCase().includes(q) || t.partyName.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((t) => hits.push({ label: t.transactionNumber, sub: `TXN • ${t.partyName}`, tab: "workbooks" }));
    return hits;
  }, [globalSearch, clients, invoices, transactions]);

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shrink-0">
        <button
          onClick={() => setActiveTab("settings")}
          className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition cursor-pointer"
          title="Click to edit Company Name & Settings"
        >
          <div className="w-9 h-9 rounded-xl bg-blue-700 text-white flex items-center justify-center font-bold text-sm shrink-0">
            {(company?.name || "RB").slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold truncate">{company?.name || "Red Book GST"}</div>
            <div className="text-[11px] text-slate-400">
              {isSandboxMode ? "DEMO SANDBOX" : `Role: ${role} • Edit Profile`}
            </div>
          </div>
        </button>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  active
                    ? "bg-blue-700 text-white"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={logout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-white dark:bg-slate-900 h-full p-4 flex flex-col border-r border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <span className="font-bold text-sm">{company?.name || "Red Book GST"}</span>
              <button onClick={() => setMobileMenuOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 py-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold ${
                      activeTab === item.id ? "bg-blue-700 text-white" : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <Icon className="w-4 h-4" /> {item.label}
                  </button>
                );
              })}
            </nav>
            <button onClick={logout} className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-rose-600">
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>
          <div className="flex-1 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1">
            <button onClick={() => setMobileMenuOpen(true)} className="lg:hidden p-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
              <Menu className="w-4 h-4" />
            </button>
            <div className="relative max-w-md w-full">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Global search: clients, invoices, transactions..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              {searchResults.length > 0 && (
                <div className="absolute left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg z-40 divide-y divide-slate-100 dark:divide-slate-800">
                  {searchResults.map((hit, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setActiveTab(hit.tab);
                        setGlobalSearch("");
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs flex justify-between"
                    >
                      <span className="font-semibold">{hit.label}</span>
                      <span className="text-slate-400">{hit.sub}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <select
              value={activeFy}
              onChange={(e) => setActiveFy(e.target.value)}
              className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent font-semibold"
            >
              {(company?.financialYears?.length
                ? company.financialYears
                : ["2024-25", "2025-26", "2026-27"]
              ).map((fy) => (
                <option key={fy} value={fy} className="dark:bg-slate-900">
                  FY {fy}
                </option>
              ))}
            </select>

            <span
              className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                syncState === "SYNCED"
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                  : syncState === "SANDBOX"
                    ? "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                    : "bg-slate-100 text-slate-600"
              }`}
            >
              {syncState === "OFFLINE" ? <CloudOff className="w-3 h-3" /> : <Cloud className="w-3 h-3" />}
              {syncState}
            </span>

            <button
              onClick={toggleDark}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Toggle Light/Dark Mode"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {activeTab === "dashboard" && <DashboardView onNavigate={setActiveTab} />}
          {activeTab === "invoices" && <InvoiceGeneratorView />}
          {activeTab === "workbooks" && <WorkbooksView />}
          {activeTab === "clients" && <ClientsVendorsView />}
          {activeTab === "analytics" && <AnalyticsReportsView />}
          {activeTab === "events" && <EventsExpensesView />}
          {activeTab === "investments" && <InvestmentsRemindersView />}
          {activeTab === "settings" && <SettingsBackupView />}
        </main>
      </div>
    </div>
  );
}
