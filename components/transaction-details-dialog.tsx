"use client";

import { useRef } from "react";
import { isExpectedExpense, transactionDate, type Transaction } from "@/lib/ledger";
import type { Account } from "@/lib/accounts";
import { displayCategory, displayPaymentMethod } from "@/lib/urdu-labels";
import { useLocale } from "./locale-provider";
import { usePakistanDate } from "./use-pakistan-date";
import { Amount, DateCell, PaymentBadge, TypeBadge } from "./transaction-display";
import TransactionActions from "./transaction-actions";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";

type Props = {
  entry: Transaction;
  accounts: Account[];
  accountsReady: boolean;
  canWrite: boolean;
  onClose: () => void;
  onEdit: (entry: Transaction) => void;
  onDelete: (entry: Transaction) => void;
  onReceipts: (entry: Transaction) => void;
  onMarkPaid: (entry: Transaction) => void;
};

export default function TransactionDetailsDialog({ entry, accounts, accountsReady, canWrite, onClose, ...actions }: Props) {
  const { t, locale } = useLocale();
  const day = usePakistanDate();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const returningFocus = useRef<HTMLElement | null>(typeof document !== "undefined" && document.activeElement instanceof HTMLElement ? document.activeElement : null);
  const switchingDialog = useRef(false);
  const account = accounts.find(item => item.id === entry.account_id);
  const planned = isExpectedExpense(entry) || Boolean(entry.payment_tracking);
  const openAction = (action: (entry: Transaction) => void) => (selected: Transaction) => { switchingDialog.current = true; onClose(); action(selected); };
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}><DialogContent className="transaction-details" onOpenAutoFocus={event => { event.preventDefault(); titleRef.current?.focus({preventScroll:true}); }} onCloseAutoFocus={event => {
      event.preventDefault();
      if (!switchingDialog.current && returningFocus.current?.isConnected) returningFocus.current.focus({preventScroll:true});
    }}>
    <DialogTitle ref={titleRef} tabIndex={-1} className="dialog-title">{t("Transaction details", "اندراج کی تفصیل")}</DialogTitle>
    <DialogDescription className="dialog-description">{entry.description}</DialogDescription>
    <div className="td-badges"><TypeBadge type={entry.type} /><PaymentBadge entry={entry} /></div>
    <div className={`td-amount tl-amount ${entry.type}${isExpectedExpense(entry) ? " tl-amount-expected" : ""}`}>
      <Amount entry={entry} period={{range:{start:"1900-01-01",end:day},asOf:day,preset:"all"}} />
    </div>
    {transactionDate(entry) > day && <p className="td-note">{t("This entry is dated in the future. It is excluded from today's cash balance.", "اس اندراج کی تاریخ مستقبل کی ہے۔ یہ آج کے نقد بیلنس میں شامل نہیں۔")}</p>}
    <dl className="td-fields">
      <div><dt>{entry.type === "income" ? t("Income source", "آمدنی کا ذریعہ") : t("Category", "زمرہ")}</dt><dd>{displayCategory(entry.category, locale)}</dd></div>
      <div><dt>{t("Date", "تاریخ")}</dt><dd><DateCell entry={entry} /></dd></div>
      <div><dt>{planned ? t("Planned payment method", "متوقع طریقۂ ادائیگی") : t("Payment method", "طریقۂ ادائیگی")}</dt><dd>{displayPaymentMethod(entry.payment_method, locale)}</dd></div>
      <div><dt>{planned ? t("Planned account", "متوقع اکاؤنٹ") : t("Money account", "رقم کا اکاؤنٹ")}</dt><dd>{!accountsReady ? t("Account details unavailable", "اکاؤنٹ کی تفصیل دستیاب نہیں") : account ? `${account.name}${account.archived ? t(" (archived)", " (محفوظ شدہ)") : ""}` : entry.account_id ? t("Account unavailable", "اکاؤنٹ دستیاب نہیں") : t("Not assigned", "اکاؤنٹ منتخب نہیں")}</dd></div>
    </dl>
    {entry.notes && <section className="td-notes"><h3>{t("Notes", "یادداشت")}</h3><p>{entry.notes}</p></section>}
    {entry.payment_tracking && <p className="td-note">{t("Each payment has its own date and account. Open Payments to review installments and salary advance credits.", "ہر ادائیگی کی اپنی تاریخ اور اکاؤنٹ ہے۔ قسطیں اور تنخواہ کے ایڈوانس دیکھنے کے لیے ادائیگیاں کھولیں۔")}</p>}
    {!canWrite && <p className="td-note">{t("Changes are unavailable while the workspace is read-only or busy.", "ورک اسپیس صرف دیکھنے کے لیے ہے یا مصروف ہے، اس لیے تبدیلی دستیاب نہیں۔")}</p>}
    <div className="td-footer"><TransactionActions entry={entry} canWrite={canWrite} showLabels onEdit={openAction(actions.onEdit)} onDelete={openAction(actions.onDelete)} onReceipts={openAction(actions.onReceipts)} onMarkPaid={openAction(actions.onMarkPaid)} /><Button variant="outline" onClick={onClose}>{t("Done", "مکمل")}</Button></div>
  </DialogContent></Dialog>;
}
