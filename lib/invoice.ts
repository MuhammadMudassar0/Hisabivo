import { jsPDF, type TextOptionsLight } from "jspdf";
import autoTable, { type UserOptions } from "jspdf-autotable";
import { dateLabel, money } from "./ledger";
import { itemTotal, saleTotal, salePaid, saleRemaining, type Business, type Customer, type Sale, type SalePayment } from "./sales";
import { containsUrduText, embedFont, fetchPdfFont, PDF_FONT_FAMILY, pdfTextOptions, shapePdfText, type PdfFontData } from "./pdf-font";

function invoiceHasUrdu(sale: Sale, business: Business, customer: Customer) {
  return containsUrduText(JSON.stringify({ items: sale.items.map(i => i.name), notes: sale.notes, business: business.name, customer: customer.name }));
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
    autoTable(doc, { ...options, styles: { ...options.styles, font }, headStyles: { ...options.headStyles, font, fontStyle: "bold" },
      didParseCell: data => {
        data.cell.text = data.cell.text.map(text => shapePdfText(doc, text));
        const value = data.cell.text.join(" ");
        data.cell.styles.textOptions = pdfTextOptions(value);
        if (containsUrduText(value)) data.cell.styles.halign = "right";
      },
      willDrawCell: () => { doc.setR2L(false); },
    }); doc.setR2L(false); doc.setFont(font, "normal");
  }
  const total = saleTotal(sale.items);
  const paid = salePaid(sale.id, payments);
  const remaining = saleRemaining(sale, payments);

  doc.setFontSize(19); doc.setTextColor(40, 50, 70); write(business.name, 16, 20, {}, true);
  doc.setFontSize(9); doc.setTextColor(140, 148, 170); write("INVOICE", 194, 16, { align: "right" });
  doc.setFontSize(9); doc.setTextColor(90, 98, 120); write(`Date: ${dateLabel(sale.date)}`, 194, 22, { align: "right" });
  write(`Invoice #${sale.id.slice(0, 8).toUpperCase()}`, 194, 27, { align: "right" });

  doc.setDrawColor(222, 226, 240); doc.line(16, 32, 194, 32);
  doc.setFontSize(9); doc.setTextColor(140, 148, 170); write("BILL TO", 16, 40);
  doc.setFontSize(13); doc.setTextColor(30, 40, 60); write(customer.name, 16, 47, {}, true);
  doc.setFontSize(9); doc.setTextColor(120, 128, 150); if (customer.phone) write(customer.phone, 16, 53);

  table({
    startY: 60,
    head: [["Item", "Qty", "Price", "Amount"]],
    body: sale.items.map(item => [item.name, String(item.quantity), money(item.sale_price_paisa), money(itemTotal(item))]),
    headStyles: { fillColor: [60, 84, 176], textColor: [255, 255, 255] },
    columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } },
    margin: { left: 16, right: 16 },
  });
  let y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 12;
  doc.setFontSize(10); doc.setTextColor(90, 98, 120); write("Total", 140, y); doc.setTextColor(30, 40, 60); write(money(total), 194, y, { align: "right" }, true);
  if (paid > 0) { y += 7; doc.setTextColor(90, 98, 120); write("Paid", 140, y); doc.setTextColor(60, 130, 90); write(`- ${money(paid)}`, 194, y, { align: "right" }); }
  y += 9; doc.setDrawColor(222, 226, 240); doc.line(140, y - 4, 194, y - 4);
  doc.setFontSize(13);
  if (remaining > 0) { doc.setTextColor(161, 100, 47); write("Amount due", 140, y, {}, true); write(money(remaining), 194, y, { align: "right" }, true); }
  else { doc.setTextColor(35, 122, 78); write("Paid in full", 140, y, {}, true); write(money(total), 194, y, { align: "right" }, true); }
  if (sale.notes) { y += 14; doc.setFontSize(9); doc.setTextColor(120, 128, 150); write(doc.splitTextToSize(sale.notes, 178)[0] || "", 16, y); }

  doc.setFontSize(8); doc.setTextColor(150, 158, 175); write(`${business.name} · Generated with Hisabivo`, 16, 287);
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
