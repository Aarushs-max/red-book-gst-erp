import type { Metadata } from "next";
import "./globals.css";
import { ErpProvider } from "@/context/ErpContext";

export const metadata: Metadata = {
  title: "Red Book GST ERP — Company Management & Accounting",
  description:
    "Production-grade Indian GST & Non-GST Accounting, Invoicing, Client/Vendor Ledger, Analytics & Financial ERP.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased min-h-screen">
        <ErpProvider>{children}</ErpProvider>
      </body>
    </html>
  );
}
