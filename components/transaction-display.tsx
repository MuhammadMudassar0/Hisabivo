"use client";

import { Check, CircleMinus, CirclePlus, Clock3 } from "lucide-react";
import { useLocale } from "./locale-provider";
import { displayDate } from "@/lib/urdu-labels";
import { expensePaid, expenseRemaining, isExpectedExpense, money, transactionDate, type Transaction } from "@/lib/ledger";
import type { DatePreset, DateRange } from "@/lib/transaction-filters";
import "@/app/transaction-list.css";
import "@/app/expense-status.css";

export function TypeBadge({ type }: { type: Transaction["type"] }) { const {t}=useLocale(); return <span className={`tl-type-badge ${type}`}>{type === "income" ? <CirclePlus size={14} aria-hidden="true" /> : <CircleMinus size={14} aria-hidden="true" />}{type === "income" ? t("Income", "آمدنی") : t("Expense", "خرچ")}</span>; }

export function PaymentBadge({ entry }: { entry: Transaction }) {
  const {t}=useLocale();
  if (entry.type !== "expense") return null;
  const expected = isExpectedExpense(entry);
  return <span className={`es-status-badge ${expected ? "expected" : entry.expense_status === "partial" ? "partial" : "paid"}`}>{expected ? <Clock3 /> : <Check />}{expected ? t("Expected", "متوقع") : entry.expense_status === "partial" ? t("Partially paid", "جزوی ادائیگی") : t("Paid", "ادا شدہ")}</span>;
}
export function Amount({entry,period}:{entry:Transaction;period:{range:DateRange;asOf:string;preset:DatePreset}}) {
  const {t}=useLocale();
  const expected = isExpectedExpense(entry);
  if(entry.payment_tracking){
    const paid=expensePaid(entry),remaining=expenseRemaining(entry);
    const payments=entry.payments||[];
    const advanceCredit=payments.filter(payment=>payment.advance_id).reduce((sum,payment)=>sum+payment.amount_paisa,0);
    const cashPaid=paid-advanceCredit;
    const cashThisMonth=payments.filter(payment=>!payment.advance_id&&payment.date>=period.range.start&&payment.date<=period.range.end&&payment.date<=period.asOf).reduce((sum,payment)=>sum+payment.amount_paisa,0);
    return <div className="tl-amount-stack">
      <span className="tl-amount-caption">{t("Bill total", "بل کی کل رقم")}</span>
      <span className="tl-amount-value"><bdi>{money(entry.amount_paisa,true)}</bdi></span>
      {remaining===0?<span className="tl-payment-settled"><Check size={13}/>{advanceCredit?t("Settled", "حساب مکمل"):t("Paid in full", "مکمل ادائیگی")}</span>:paid===0?<span className="tl-payment-waiting">{t("Awaiting payment", "ادائیگی باقی ہے")}</span>:null}
      {(paid>0&&remaining>0||advanceCredit>0||cashPaid>0&&cashThisMonth!==cashPaid)&&<dl className="tl-payment-summary">
        {cashPaid>0&&remaining>0&&<div><dt>{advanceCredit?t("Cash paid", "ادا شدہ نقد رقم"):t("Paid", "ادا شدہ")}</dt><dd><bdi>{money(cashPaid,true)}</bdi></dd></div>}
        {advanceCredit>0&&<div><dt>{t("Advance applied", "شامل شدہ ایڈوانس")}</dt><dd><bdi>{money(advanceCredit,true)}</bdi></dd></div>}
        {remaining>0&&paid>0&&<div className="tl-payment-remaining"><dt>{t("Remaining", "باقی رقم")}</dt><dd><bdi>{money(remaining,true)}</bdi></dd></div>}
        {cashPaid>0&&cashThisMonth!==cashPaid&&<div><dt>{period.preset==='today'?t("Cash today","آج ادا شدہ نقد"):period.preset==='month'?t("Cash this month", "اس ماہ ادا شدہ نقد"):t("Cash in period","منتخب مدت میں ادا شدہ نقد")}</dt><dd><bdi>{money(cashThisMonth,true)}</bdi></dd></div>}
      </dl>}
    </div>;
  }
  return <div className="tl-amount-stack">{expected&&<span className="tl-amount-caption">{t("Planned", "متوقع")}</span>}<span className="tl-amount-value"><bdi>{entry.type==="income"?"+":expected?"":"−"}{money(entry.amount_paisa,true)}</bdi></span></div>;
}
export function DateCell({ entry }: { entry: Transaction }) {
  const {t,locale}=useLocale();
  const date = transactionDate(entry);
  return <span className="tl-date-stack"><time dateTime={date}>{entry.type==="expense"&&entry.paid_date&&entry.paid_date!==entry.date&&<span className="tl-date-prefix">{entry.payments?.some(payment=>payment.advance_id)?t("Settled", "حساب مکمل"):t("Paid", "ادا شدہ")} </span>}{displayDate(date, locale)}</time>{entry.type === "expense" && !isExpectedExpense(entry) && entry.paid_date && entry.paid_date !== entry.date && <small>{t("Planned", "متوقع")} {displayDate(entry.date, locale)}</small>}</span>;
}
