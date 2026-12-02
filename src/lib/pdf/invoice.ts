import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import { formatNairaExact } from "@/lib/format";

export type InvoicePdfData = {
  business: { name: string; phone: string | null; email: string | null; address: string | null };
  customer: { name: string; phone: string | null; email: string | null; address: string | null } | null;
  invoice: {
    number: string;
    status: string; // paid | overdue | partially_paid | sent | cancelled | draft
    issueDate: string; // "12 Dec 2026"
    dueDate: string | null;
    subtotal: number;
    tax: number;
    total: number;
    paid: number;
    notes: string | null;
  };
  items: { description: string; quantity: number; unitPrice: number; lineTotal: number }[];
};

const NAVY = "#0a1128";
const BLUE = "#2f6bff";
const INK = "#101a35";
const MUTED = "#6482b8";
const LINE = "#e1e7f3";
const SOFT = "#f1f4fa";

const STATUS: Record<string, { label: string; color: string }> = {
  paid: { label: "PAID", color: "#059669" },
  overdue: { label: "OVERDUE", color: "#dc2626" },
  partially_paid: { label: "PART-PAID", color: "#d97706" },
  sent: { label: "UNPAID", color: BLUE },
  cancelled: { label: "CANCELLED", color: "#6b7280" },
  draft: { label: "DRAFT", color: "#6b7280" },
};

// A4 in points; 48pt margins leave a 499pt content area.
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const M = 48;
const RIGHT = PAGE_W - M;
const COL = { desc: M, qty: 300, price: 350, amount: 440 };
const COL_W = { desc: 244, qty: 44, price: 84, amount: RIGHT - 440 };
const BOTTOM = PAGE_H - 84; // keep room for the footer

const fontCache = new Map<string, Buffer>();
function font(file: string) {
  let buf = fontCache.get(file);
  if (!buf) {
    // /assets/fonts ships with the app (see outputFileTracingIncludes in next.config.mjs).
    buf = fs.readFileSync(path.join(process.cwd(), "assets", "fonts", file));
    fontCache.set(file, buf);
  }
  return buf;
}

/** Renders a professional A4 invoice. Inter is embedded so the Naira sign prints correctly. */
export function renderInvoicePdf(data: InvoicePdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      bufferPages: true,
      margins: { top: M, bottom: M, left: M, right: M },
      info: { Title: `Invoice ${data.invoice.number}`, Author: data.business.name, Producer: "SellPilot AI" },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    try {
      doc.registerFont("Regular", font("Inter-Regular.otf"));
      doc.registerFont("Bold", font("Inter-Bold.otf"));
      draw(doc, data);
      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}

function draw(doc: PDFKit.PDFDocument, data: InvoicePdfData) {
  const { business, customer, invoice, items } = data;
  const status = STATUS[invoice.status] ?? STATUS.sent;

  // ---- Header band
  doc.rect(0, 0, PAGE_W, 118).fill(NAVY);
  doc.rect(0, 118, PAGE_W, 3).fill(BLUE);

  doc.fillColor("#ffffff").font("Bold").fontSize(20).text(business.name, M, 38, { width: 300, lineBreak: true });
  const contact = [business.address, business.phone, business.email].filter(Boolean).join("  |  ");
  if (contact) doc.fillColor("#c3cfe6").font("Regular").fontSize(8.5).text(contact, M, doc.y + 4, { width: 320 });

  doc.fillColor("#ffffff").font("Bold").fontSize(26).text("INVOICE", 330, 36, { width: RIGHT - 330, align: "right" });
  doc.fillColor("#8ebaff").font("Regular").fontSize(10).text(invoice.number, 330, 70, { width: RIGHT - 330, align: "right" });

  // ---- Billed to / meta
  let y = 148;
  doc.fillColor(MUTED).font("Bold").fontSize(8).text("BILLED TO", M, y, { characterSpacing: 1 });
  doc.fillColor(INK).font("Bold").fontSize(12).text(customer?.name ?? "Customer", M, y + 14, { width: 250 });
  const cLines = [customer?.address, customer?.phone, customer?.email].filter(Boolean) as string[];
  doc.fillColor("#41609c").font("Regular").fontSize(9.5);
  for (const line of cLines) doc.text(line, M, doc.y + 2, { width: 250 });

  const meta: [string, string][] = [["Issue date", invoice.issueDate]];
  if (invoice.dueDate) meta.push(["Due date", invoice.dueDate]);
  let my = y;
  for (const [label, value] of meta) {
    doc.fillColor(MUTED).font("Regular").fontSize(9).text(label, 340, my, { width: 90 });
    doc.fillColor(INK).font("Bold").fontSize(10).text(value, 430, my, { width: RIGHT - 430, align: "right" });
    my += 18;
  }
  doc.roundedRect(RIGHT - 92, my + 4, 92, 24, 5).lineWidth(1.2).strokeColor(status.color).stroke();
  doc.fillColor(status.color).font("Bold").fontSize(10).text(status.label, RIGHT - 92, my + 11, { width: 92, align: "center", characterSpacing: 1 });

  y = Math.max(doc.y, my + 34) + 26;

  // ---- Items table
  const tableHeader = (top: number) => {
    doc.rect(M, top, RIGHT - M, 24).fill(SOFT);
    doc.fillColor(MUTED).font("Bold").fontSize(8);
    doc.text("DESCRIPTION", COL.desc + 8, top + 8, { width: COL_W.desc, characterSpacing: 0.8 });
    doc.text("QTY", COL.qty, top + 8, { width: COL_W.qty, align: "right", characterSpacing: 0.8 });
    doc.text("UNIT PRICE", COL.price, top + 8, { width: COL_W.price, align: "right", characterSpacing: 0.8 });
    doc.text("AMOUNT", COL.amount, top + 8, { width: COL_W.amount - 8, align: "right", characterSpacing: 0.8 });
    return top + 24;
  };

  y = tableHeader(y);
  for (const item of items) {
    doc.font("Regular").fontSize(10);
    const h = Math.max(doc.heightOfString(item.description, { width: COL_W.desc - 8 }), 12) + 18;
    if (y + h > BOTTOM) {
      doc.addPage();
      y = tableHeader(M);
    }
    doc.fillColor(INK).font("Regular").fontSize(10).text(item.description, COL.desc + 8, y + 9, { width: COL_W.desc - 8 });
    doc.fillColor("#41609c").text(String(item.quantity), COL.qty, y + 9, { width: COL_W.qty, align: "right" });
    doc.text(formatNairaExact(item.unitPrice), COL.price, y + 9, { width: COL_W.price, align: "right" });
    doc.fillColor(INK).font("Bold").text(formatNairaExact(item.lineTotal), COL.amount, y + 9, { width: COL_W.amount - 8, align: "right" });
    y += h;
    doc.moveTo(M, y).lineTo(RIGHT, y).lineWidth(0.6).strokeColor(LINE).stroke();
  }

  // ---- Totals (keep together; start a new page if there is not enough room)
  const balance = Math.max(invoice.total - invoice.paid, 0);
  const taxPct = invoice.subtotal > 0 ? Math.round((invoice.tax / invoice.subtotal) * 10000) / 100 : 0;
  const rows: { label: string; value: string; strong?: boolean }[] = [{ label: "Subtotal", value: formatNairaExact(invoice.subtotal) }];
  if (invoice.tax > 0) rows.push({ label: `VAT (${taxPct}%)`, value: formatNairaExact(invoice.tax) });
  rows.push({ label: "Total", value: formatNairaExact(invoice.total), strong: true });
  if (invoice.paid > 0) rows.push({ label: "Amount paid", value: `-${formatNairaExact(invoice.paid)}` });

  const totalsHeight = rows.length * 22 + 52;
  if (y + 20 + totalsHeight > BOTTOM) {
    doc.addPage();
    y = M - 14;
  }
  y += 20;
  const LX = 340;
  for (const r of rows) {
    doc.fillColor(r.strong ? INK : MUTED).font(r.strong ? "Bold" : "Regular").fontSize(r.strong ? 11 : 10).text(r.label, LX, y, { width: 110 });
    doc.fillColor(INK).font(r.strong ? "Bold" : "Regular").fontSize(r.strong ? 11 : 10).text(r.value, LX + 100, y, { width: RIGHT - LX - 100, align: "right" });
    y += 22;
  }
  const due = invoice.status === "cancelled" ? 0 : balance;
  doc.roundedRect(LX - 8, y + 2, RIGHT - LX + 8, 38, 6).fill(due > 0 ? NAVY : "#059669");
  doc.fillColor("#ffffff").font("Bold").fontSize(10).text(due > 0 ? "BALANCE DUE" : "BALANCE", LX + 4, y + 15, { width: 100, characterSpacing: 0.6 });
  doc.fontSize(14).text(formatNairaExact(due), LX + 80, y + 12, { width: RIGHT - LX - 88, align: "right" });
  y += 56;

  // ---- Notes
  if (invoice.notes) {
    const nh = doc.heightOfString(invoice.notes, { width: 300 }) + 30;
    if (y + nh > BOTTOM) {
      doc.addPage();
      y = M;
    }
    doc.fillColor(MUTED).font("Bold").fontSize(8).text("NOTES", M, y, { characterSpacing: 1 });
    doc.fillColor("#41609c").font("Regular").fontSize(9.5).text(invoice.notes, M, y + 14, { width: 300 });
  }

  // ---- Footer on every page (margins are zeroed while drawing so the footer never spawns a new page)
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    const prev = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.moveTo(M, PAGE_H - 62).lineTo(RIGHT, PAGE_H - 62).lineWidth(0.6).strokeColor(LINE).stroke();
    doc.fillColor(MUTED).font("Regular").fontSize(8).text("Generated by SellPilot AI", M, PAGE_H - 50, { width: 250, lineBreak: false });
    doc.text(`${invoice.number}  ·  Page ${i + 1} of ${range.count}`, RIGHT - 250, PAGE_H - 50, { width: 250, align: "right", lineBreak: false });
    doc.page.margins.bottom = prev;
  }
}
