"use client";

import { Check, Paperclip, Pencil, Trash2 } from "lucide-react";
import { expenseRemaining, type Transaction } from "@/lib/ledger";
import { useLocale } from "./locale-provider";
import { Button } from "./ui/button";

type Props = {
  entry: Transaction;
  canWrite: boolean;
  loading?: boolean;
  showLabels?: boolean;
  onEdit: (entry: Transaction) => void;
  onDelete: (entry: Transaction) => void;
  onReceipts?: (entry: Transaction) => void;
  onMarkPaid?: (entry: Transaction) => void;
};

export default function TransactionActions({ entry, canWrite, loading = false, showLabels = false, onEdit, onDelete, onReceipts, onMarkPaid }: Props) {
  const { t } = useLocale();
  const size = showLabels ? "sm" : "icon";
  return <div className={showLabels ? "td-actions" : "tl-actions"}>
    {onReceipts && <Button variant="ghost" size={size} disabled={loading} aria-label={t(`Receipts for ${entry.description}`, `${entry.description} کی رسیدیں`)} onClick={() => onReceipts(entry)}><Paperclip size={16} />{showLabels && t("Receipts", "رسیدیں")}</Button>}
    {entry.type === "expense" && expenseRemaining(entry) > 0 && onMarkPaid && <Button variant="outline" size="sm" className="tl-mark-paid" disabled={!canWrite || loading} onClick={() => onMarkPaid(entry)}><Check size={14} />{entry.expense_status === "partial" ? t("Record payment", "ادائیگی درج کریں") : t("Mark as paid", "ادا شدہ نشان لگائیں")}</Button>}
    {entry.payment_tracking && onMarkPaid && <Button variant="outline" size="sm" className="tl-payment-history" disabled={loading} onClick={() => onMarkPaid(entry)}>{t("Payments", "ادائیگیاں")}</Button>}
    <Button variant="ghost" size={size} aria-label={t(`Edit ${entry.description}`, `${entry.description} میں تبدیلی`)} disabled={!canWrite || loading} onClick={() => onEdit(entry)}><Pencil size={16} />{showLabels && t("Edit", "تبدیل کریں")}</Button>
    <Button variant="ghost" size={size} className="tl-delete" aria-label={t(`Delete ${entry.description}`, `${entry.description} حذف کریں`)} disabled={!canWrite || loading} onClick={() => onDelete(entry)}><Trash2 size={16} />{showLabels && t("Delete", "حذف کریں")}</Button>
  </div>;
}
