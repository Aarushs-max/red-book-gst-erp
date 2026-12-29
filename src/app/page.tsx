"use client";

import React from "react";
import { useErp } from "@/context/ErpContext";
import { AuthGate } from "@/components/erp/AuthGate";
import { ErpShell } from "@/components/layout/ErpShell";

export default function HomePage() {
  const { user, authLoading, isSandboxMode } = useErp();

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-xs text-slate-500">
        Loading Red Book GST ERP...
      </div>
    );
  }

  if (!user && !isSandboxMode) {
    return <AuthGate />;
  }

  return <ErpShell />;
}
