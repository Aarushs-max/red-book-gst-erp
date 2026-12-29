"use client";

import React from "react";
import { ShieldCheck, Cloud, FileSpreadsheet, Lock, AlertTriangle } from "lucide-react";
import { useErp } from "@/context/ErpContext";

export function AuthGate() {
  const { firebaseConfigured, signInWithGoogle, enterDemoSandbox, errorBanner, clearError } = useErp();

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
      <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-blue-700 text-white flex items-center justify-center font-bold text-xl shadow-sm">
            RB
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Red Book GST ERP</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Company Management, GST Accounting & Financial OS
            </p>
          </div>
        </div>

        {errorBanner && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-sm flex items-start justify-between gap-2">
            <span>{errorBanner}</span>
            <button onClick={clearError} className="text-xs underline shrink-0">
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
            <Cloud className="w-4 h-4 text-blue-600 shrink-0" />
            <span>Cloud-synced across Desktop & Mobile</span>
          </div>
          <div className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Dual GST & Non-GST Workbooks</span>
          </div>
          <div className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
            <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>Decimal-safe INR & Audit Trail</span>
          </div>
          <div className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
            <Lock className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Role-based Access & Backups</span>
          </div>
        </div>

        <div className="space-y-3 pt-2">
          <button
            onClick={signInWithGoogle}
            disabled={!firebaseConfigured}
            className="w-full py-3 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold text-sm flex items-center justify-center gap-2.5 transition cursor-pointer disabled:cursor-not-allowed"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            Sign in with Google
          </button>

          {!firebaseConfigured && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200 flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Firebase not configured yet</p>
                <p className="mt-0.5">
                  Copy <code className="font-mono">.env.local.example</code> to{" "}
                  <code className="font-mono">.env.local</code> with your Firebase keys (see{" "}
                  <code className="font-mono">FIREBASE_SETUP.md</code>) to enable live cloud login.
                </p>
              </div>
            </div>
          )}

          <div className="relative flex items-center py-1">
            <div className="grow border-t border-slate-200 dark:border-slate-800" />
            <span className="px-3 text-xs text-slate-400">or</span>
            <div className="grow border-t border-slate-200 dark:border-slate-800" />
          </div>

          <button
            onClick={enterDemoSandbox}
            className="w-full py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium text-sm transition cursor-pointer"
          >
            Open Isolated Demo Sandbox (Sample Data Only)
          </button>
          <p className="text-[11px] text-center text-slate-400">
            Demo Sandbox data is strictly isolated in memory and never mixes with live Firebase company records.
          </p>
        </div>
      </div>
    </div>
  );
}
