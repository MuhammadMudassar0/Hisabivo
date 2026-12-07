"use client";

import { CalendarDays, ChevronLeft, ChevronRight, LoaderCircle } from "lucide-react";
import { periodLabel, periodMonth } from "@/lib/reporting-period";
import { shiftMonth } from "@/lib/ledger";
import { useLocale } from "./locale-provider";
import { usePakistanDate } from "./use-pakistan-date";

type Props = {
  month: string;
  startDay?: number;
  onChange: (month: string) => void;
  loading?: boolean;
  count: number;
};

export default function MonthPicker({ month, onChange, loading, count, startDay = 1 }: Props) {
  const { t, locale } = useLocale();
  const currentMonth = periodMonth(usePakistanDate(), startDay);
  const lastMonth = shiftMonth(currentMonth, -1);
  return <div className="ws-period-row">
    <div className="ws-period-picker">
      <CalendarDays size={18} aria-hidden="true" /><span className="ws-period-label">{startDay===1?t("Month", "ماہ"):t("Cycle starts in", "دور کا ابتدائی ماہ")}</span>
      <input aria-label={t("Choose reporting month", "رپورٹ کا ماہ منتخب کریں")} type="month" min="1900-01" max="9998-12" value={month} onChange={event => {
        const next = event.target.value;
        if (/^\d{4}-(0[1-9]|1[0-2])$/.test(next) && next >= "1900-01" && next <= "9998-12") onChange(next);
      }} />
      <div>
        <button type="button" aria-label={t("Previous month", "پچھلا ماہ")} disabled={month <= "1900-01"} onClick={() => onChange(shiftMonth(month, -1))}><ChevronLeft size={16} /></button>
        <button type="button" aria-label={t("Next month", "اگلا ماہ")} disabled={month >= "9998-12"} onClick={() => onChange(shiftMonth(month, 1))}><ChevronRight size={16} /></button>
      </div>
    </div>
    <div className="ws-month-shortcuts" role="group" aria-label={t("Quick month selection", "ماہ کا فوری انتخاب")}>
      <button type="button" aria-pressed={month === lastMonth} onClick={() => onChange(lastMonth)}>{startDay===1?t("Last month", "پچھلا ماہ"):t("Last cycle", "پچھلا دور")}</button>
      <button type="button" aria-pressed={month === currentMonth} onClick={() => onChange(currentMonth)}>{startDay===1?t("This month", "یہ ماہ"):t("This cycle", "موجودہ دور")}</button>
    </div>
    {startDay!==1&&<strong className="ws-period-range">{periodLabel(month,startDay,locale==="ur"?"ur-PK":"en-GB")}</strong>}
    <span>{loading ? <><LoaderCircle size={14} className="animate-spin" />{t("Loading your records", "اندراجات لوڈ ہو رہے ہیں")}</> : <><span className="ws-currency-note">{t("All amounts in PKR", "تمام رقوم پاکستانی روپے میں ہیں")}</span><span className="ws-period-separator" aria-hidden="true">·</span>{count} {t(count === 1 ? "transaction" : "transactions", "اندراجات")}</>}</span>
  </div>;
}
