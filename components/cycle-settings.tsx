"use client";

import { useState } from "react";
import type { MonthState } from "@/lib/month-closing";
import { periodLabel, periodMonth } from "@/lib/reporting-period";
import { useLocale } from "./locale-provider";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";

type Props = {state:MonthState|null;day:string;ready:boolean;busy:boolean;canWrite:boolean;error:string;onSave:(day:number)=>Promise<void>;onRetry:()=>void};
export default function CycleSettings({state,day,ready,busy,canWrite,error,onSave,onRetry}:Props) {
  const {t,locale}=useLocale();
  const saved=state?.cycle_start_day||1;
  const [draft,setDraft]=useState<number|null>(null),[confirm,setConfirm]=useState(false),[saveError,setSaveError]=useState("");
  const selected=draft??saved;
  const preview=periodLabel(periodMonth(day,selected),selected,locale==='ur'?'ur-PK':'en-GB');
  async function save(){setSaveError("");try{await onSave(selected);setDraft(null);setConfirm(false);}catch(reason){setSaveError(reason instanceof Error?reason.message:"Could not save your spending cycle.");}}
  return <section className="ws-card cycle-settings">
    <div className="ws-section-header"><div><h2>{t("Your spending month","آپ کا خرچ کا ماہ")}</h2><p>{t("Match your monthly view to payday. This setting applies to everyone in this workspace.","ماہانہ حساب تنخواہ کے دن سے شروع کریں۔ یہ ترتیب اس ورک اسپیس کے سب افراد پر لاگو ہوتی ہے۔")}</p></div></div>
    <label>{t("My month starts on","میرا ماہ اس دن شروع ہوتا ہے")}<select aria-label={t("My month starts on","میرا ماہ اس دن شروع ہوتا ہے")} value={selected} disabled={!ready||busy||!canWrite} onChange={event=>setDraft(Number(event.target.value))}>{Array.from({length:31},(_,index)=><option key={index+1} value={index+1}>{index+1}{index===0?t(" · Calendar month"," · تقویمی ماہ"):''}</option>)}</select></label>
    <p aria-live="polite">{t("Current cycle:","موجودہ دور:")} <strong>{preview}</strong></p>
    <p>{t("For example, payday on 25 November means one spending cycle from 25 November to 24 December. Expenses in both months appear together.","مثلاً 25 نومبر کو تنخواہ ملنے پر خرچ کا ایک دور 25 نومبر سے 24 دسمبر تک ہو گا۔ دونوں مہینوں کے اخراجات ایک ساتھ نظر آئیں گے۔")}</p>
    <p>{t("Shorter months use their last day. The next cycle starts on your chosen day again. Reports also offer calendar months.","چھوٹے ماہ کا آخری دن استعمال ہو گا۔ اگلا دور دوبارہ منتخب دن سے شروع ہو گا۔ رپورٹس میں تقویمی ماہ بھی دستیاب ہیں۔")}</p>
    {error&&<p className="error-message" role="alert">{error}<br/><a href="/setup-reporting-cycle.sql" download>{t("Download spending cycle database update","خرچ کے دور کی ڈیٹابیس اپ ڈیٹ ڈاؤن لوڈ کریں")}</a> <Button variant="outline" onClick={onRetry}>{t("Try again","دوبارہ کوشش کریں")}</Button></p>}
    <Button disabled={!ready||busy||!canWrite||selected===saved} onClick={()=>{setSaveError("");setConfirm(true);}}>{t("Save spending cycle","خرچ کا دور محفوظ کریں")}</Button>
    <Dialog open={confirm} onOpenChange={open=>{if(!busy)setConfirm(open);}}><DialogContent onEscapeKeyDown={event=>{if(busy)event.preventDefault();}} onPointerDownOutside={event=>{if(busy)event.preventDefault();}}>
      <DialogTitle className="dialog-title">{t("Change your spending month?","خرچ کا ماہ تبدیل کریں؟")}</DialogTitle>
      <DialogDescription className="dialog-description">{t("Your dashboard and period closing will use the new cycle. Previous period review statuses will be cleared and the current cycle will open for review. Your transactions, payments, and balances are preserved.","ڈیش بورڈ اور حساب بند کرنا نئے دور کے مطابق ہو گا۔ سابقہ ادوار کی نظرثانی کی حالت صاف ہو گی اور موجودہ دور نظرثانی کے لیے کھلے گا۔ اندراجات، ادائیگیاں اور بیلنس محفوظ رہیں گے۔")}</DialogDescription>
      <p>{preview}</p>{saveError&&<p className="error-message" role="alert">{saveError} <a href="/setup-reporting-cycle.sql" download>{t("Download database update","ڈیٹابیس اپ ڈیٹ ڈاؤن لوڈ کریں")}</a></p>}
      <div className="dialog-actions"><Button variant="outline" disabled={busy} onClick={()=>setConfirm(false)}>{t("Cancel","منسوخ کریں")}</Button><Button disabled={busy} onClick={save}>{busy?t("Saving…","محفوظ ہو رہا ہے…"):t("Confirm cycle change","دور کی تبدیلی کی تصدیق")}</Button></div>
    </DialogContent></Dialog>
  </section>;
}
