import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "SellPilot AI - Run Your Business Smarter", template: "%s | SellPilot AI" },
  description:
    "AI-powered business management for Nigerian SMEs: sales, inventory, customers, expenses, invoices and insights in one place.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0a1128",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
