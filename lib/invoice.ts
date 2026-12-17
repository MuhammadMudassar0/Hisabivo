import { jsPDF, type TextOptionsLight } from "jspdf";
import autoTable, { type UserOptions } from "jspdf-autotable";
import { dateLabel, money } from "./ledger";
import { itemTotal, saleTotal, salePaid, saleRemaining, type Business, type Customer, type Sale, type SalePayment } from "./sales";
import { containsUrduText, embedFont, fetchPdfFont, PDF_FONT_FAMILY, pdfTextOptions, shapePdfText, type PdfFontData } from "./pdf-font";

const BRAND: [number, number, number] = [58, 82, 176];
const BRAND_TINT: [number, number, number] = [213, 219, 245];
const INK: [number, number, number] = [32, 40, 62];
const MUTED: [number, number, number] = [122, 130, 152];
const PAID_GREEN: [number, number, number] = [32, 122, 80];
const DUE_AMBER: [number, number, number] = [176, 98, 30];

function invoiceHasUrdu(sale: Sale, business: Business, customer: Customer) {
  return containsUrduText(JSON.stringify({ items: sale.items.map(i => i.name), notes: sale.notes, business: business.name, customer: customer.name }));
}
function paymentHistory(sale: Sale, payments: SalePayment[]) {
  return payments.filter(p => p.sale_id === sale.id && !p.deleted_at).sort((a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at));
}

/** Shows only what the customer was charged. Cost price and profit never appear here. */
export function createInvoicePdf(sale: Sale, business: Business, customer: Customer, payments: SalePayment[], fonts?: PdfFontData) {
  const hasUrdu = invoiceHasUrdu(sale, business, customer);
  if (hasUrdu && !fonts) throw new Error("Urdu text needs an embedded PDF font. Use downloadInvoicePdf or pass PdfFontData to createInvoicePdf.");
  const doc = new jsPDF();
  if (fonts) embedFont(doc, fonts.regular, fonts.bold);
  const font = fonts ? PDF_FONT_FAMILY : "helvetica";
  function write(value: string, x: number, y: number, options: TextOptionsLight = {}, bold = false) {
    doc.setFont(font, bold ? "bold" : "normal"); doc.setR2L(false);
    doc.text(shapePdfText(doc, value), x, y, { ...pdfTextOptions(value), ...options });
  }
  function table(options: UserOptions) {
    autoTable(doc, { ...options, styles: { font, ...options.styles }, headStyles: { font, fontStyle: "bold", ...options.headStyles },
      didParseCell: data => {
        data.cell.text = data.cell.text.map(text => shapePdfText(doc, text));
        const value = data.cell.text.join(" ");
        data.cell.styles.textOptions = pdfTextOptions(value);
        if (containsUrduText(value)) data.cell.styles.halign = "right";
      },
      willDrawCell: () => { doc.setR2L(false); },
    }); doc.setR2L(false); doc.setFont(font, "normal");
  }
  function badge(label: string, color: [number, number, number], x: number, y: number) {
    doc.setFont(font, "bold"); doc.setFontSize(9.5);
    const textW = doc.getTextWidth(label); const w = textW + 12, h = 9;
    doc.setFillColor(...color); doc.roundedRect(x - w, y, w, h, 2, 2, "F");
    doc.setTextColor(255, 255, 255); write(label, x - w / 2, y + 6.2, { align: "center" }, true);
    doc.setTextColor(...INK);
  }

  const total = saleTotal(sale.items);
  const paid = salePaid(sale.id, payments);
  const remaining = saleRemaining(sale, payments);
  const history = paymentHistory(sale, payments);
  const pageW = doc.internal.pageSize.getWidth();

  doc.setFillColor(...BRAND); doc.rect(0, 0, pageW, 38, "F");
  doc.setFontSize(20); doc.setTextColor(255, 255, 255); write(business.name, 16, 20, {}, true);
  if (business.notes) { doc.setFontSize(9.5); doc.setTextColor(...BRAND_TINT); write(doc.splitTextToSize(business.notes, 110)[0] || "", 16, 28); }
  doc.setFontSize(10); doc.setTextColor(255, 255, 255); write("INVOICE", 194, 15, { align: "right" }, true);
  doc.setFontSize(8.5); doc.setTextColor(...BRAND_TINT);
  write(`#${sale.id.slice(0, 8).toUpperCase()}`, 194, 21, { align: "right" });
  write(dateLabel(sale.date), 194, 26, { align: "right" });

  doc.setTextColor(...INK);
  doc.setFontSize(8.5); doc.setTextColor(...MUTED); write("BILL TO", 16, 50);
  doc.setFontSize(13.5); doc.setTextColor(...INK); write(customer.name, 16, 57, {}, true);
  if (customer.phone) { doc.setFontSize(9.5); doc.setTextColor(...MUTED); write(customer.phone, 16, 63); }

  const statusLabel = remaining <= 0 ? "PAID" : paid > 0 ? "PARTIALLY PAID" : "UNPAID";
  badge(statusLabel, remaining <= 0 ? PAID_GREEN : DUE_AMBER, 194, 48);

  table({
    startY: 73,
    head: [["Item", "Qty", "Price", "Amount"]],
    body: sale.items.map(item => [item.name, String(item.quantity), money(item.sale_price_paisa), money(itemTotal(item))]),
    styles: { fontSize: 10, textColor: INK, cellPadding: { top: 5, right: 4, bottom: 5, left: 4 } },
    headStyles: { fillColor: BRAND, textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [245, 247, 252] },
    columnStyles: { 1: { halign: "right", cellWidth: 20 }, 2: { halign: "right", cellWidth: 32 }, 3: { halign: "right", cellWidth: 32 } },
    margin: { left: 16, right: 16 },
  });
  let y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;

  doc.setFontSize(10); doc.setTextColor(...MUTED); write("Subtotal", 140, y); doc.setTextColor(...INK); write(money(total), 194, y, { align: "right" });
  if (paid > 0) { y += 7; doc.setTextColor(...MUTED); write("Paid", 140, y); doc.setTextColor(...PAID_GREEN); write(`- ${money(paid)}`, 194, y, { align: "right" }); }
  y += 5; doc.setDrawColor(222, 226, 240); doc.line(120, y, 194, y); y += 9;
  doc.setFontSize(13);
  if (remaining > 0) { doc.setTextColor(...DUE_AMBER); write("Balance due", 140, y, {}, true); write(money(remaining), 194, y, { align: "right" }, true); }
  else { doc.setTextColor(...PAID_GREEN); write("Paid in full", 140, y, {}, true); write(money(total), 194, y, { align: "right" }, true); }
  doc.setTextColor(...INK);

  if (history.length) {
    y += 14;
    table({
      startY: y,
      head: [["Payment received", "Method", "Amount"]],
      body: history.map(p => [dateLabel(p.date), p.payment_method, money(p.amount_paisa)]),
      styles: { fontSize: 9, textColor: MUTED, cellPadding: { top: 3.5, right: 4, bottom: 3.5, left: 4 } },
      headStyles: { fillColor: [237, 240, 249], textColor: MUTED, fontStyle: "bold" },
      columnStyles: { 2: { halign: "right" } },
      margin: { left: 16, right: 16 },
    });
    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  }
  if (sale.notes) {
    y += 14; doc.setFontSize(8.5); doc.setTextColor(...MUTED); write("NOTES", 16, y);
    y += 6; doc.setFontSize(9.5); doc.setTextColor(...INK); write(doc.splitTextToSize(sale.notes, 178)[0] || "", 16, y);
  }

  const pageH = doc.internal.pageSize.getHeight();
  doc.setDrawColor(230, 233, 244); doc.line(16, pageH - 18, 194, pageH - 18);
  doc.setFontSize(9); doc.setTextColor(...INK); write("Thank you for your business!", 16, pageH - 12, {}, true);
  doc.setFontSize(7.5); doc.setTextColor(...MUTED); write(`${business.name} · issued with Hisabivo`, 194, pageH - 12, { align: "right" });
  return doc;
}
export async function downloadInvoicePdf(sale: Sale, business: Business, customer: Customer, payments: SalePayment[], fonts?: PdfFontData) {
  const embedded = fonts || (invoiceHasUrdu(sale, business, customer) ? await fetchPdfFont() : undefined);
  const doc = createInvoicePdf(sale, business, customer, payments, embedded);
  doc.save(`invoice-${sale.id.slice(0, 8)}.pdf`);
  return doc;
}

/** A plain-text summary for sharing in a chat message. Charged prices only. */
export function buildInvoiceMessage(sale: Sale, business: Business, customer: Customer, payments: SalePayment[]) {
  const total = saleTotal(sale.items);
  const paid = salePaid(sale.id, payments);
  const remaining = saleRemaining(sale, payments);
  const lines = [
    `*${business.name}*`,
    `Invoice for ${customer.name} · ${dateLabel(sale.date)}`,
    "",
    ...sale.items.map(item => `${item.name} x${item.quantity} — ${money(itemTotal(item))}`),
    "",
    `Total: ${money(total)}`,
  ];
  if (paid > 0) lines.push(`Paid: ${money(paid)}`);
  lines.push(remaining > 0 ? `Amount due: ${money(remaining)}` : "Paid in full");
  if (sale.notes) lines.push("", sale.notes);
  lines.push("", "Thank you for your business!");
  return lines.join("\n");
}

/** Converts a Pakistani-style local number (03xx..., +92..., 0092...) to WhatsApp's digits-only international form. */
export function normalizeWhatsappPhone(phone: string): string | null {
  const digits = phone.replace(/[^\d+]/g, "");
  if (!digits) return null;
  if (digits.startsWith("+")) return digits.slice(1).replace(/\D/g, "") || null;
  if (digits.startsWith("0092")) return digits.slice(2);
  if (digits.startsWith("92") && digits.length >= 11) return digits;
  if (digits.startsWith("0")) return `92${digits.slice(1)}`;
  return digits.length >= 10 ? digits : null;
}
export function whatsappShareUrl(phone: string, message: string): string | null {
  const normalized = normalizeWhatsappPhone(phone);
  if (!normalized) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

/**
 * Builds the invoice PDF and hands it to WhatsApp. Where the browser supports sharing
 * files (most phones), the native share sheet opens with the PDF attached and WhatsApp
 * selectable directly. Elsewhere (most desktops) the PDF downloads and a WhatsApp chat
 * opens with the invoice text, ready for the file to be attached by hand.
 */
export async function sharePdfOnWhatsapp(sale: Sale, business: Business, customer: Customer, payments: SalePayment[], fonts?: PdfFontData): Promise<{ shared: boolean }> {
  const embedded = fonts || (invoiceHasUrdu(sale, business, customer) ? await fetchPdfFont() : undefined);
  const doc = createInvoicePdf(sale, business, customer, payments, embedded);
  const fileName = `invoice-${sale.id.slice(0, 8)}.pdf`;
  const message = buildInvoiceMessage(sale, business, customer, payments);
  const blob: Blob = doc.output("blob");

  if (typeof navigator !== "undefined" && typeof File !== "undefined" && typeof navigator.canShare === "function") {
    const file = new File([blob], fileName, { type: "application/pdf" });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: `Invoice from ${business.name}`, text: message });
        return { shared: true };
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return { shared: false };
        throw err;
      }
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = fileName; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  const waUrl = whatsappShareUrl(customer.phone, message);
  if (waUrl) window.open(waUrl, "_blank", "noopener,noreferrer");
  return { shared: false };
}
