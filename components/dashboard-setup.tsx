"use client";

import { Check, Plus, Wallet } from "lucide-react";
import { Button } from "./ui/button";
import { useLocale } from "./locale-provider";

type Props = {
  hasAccount: boolean;
  hasEntry: boolean;
  canWrite: boolean;
  onAccounts: () => void;
  onEntry: () => void;
};

export default function DashboardSetup({ hasAccount, hasEntry, canWrite, onAccounts, onEntry }: Props) {
  const { t } = useLocale();
  if (hasAccount && hasEntry) return null;
  const steps = [
    {done:hasAccount, icon:Wallet, title:t("Add an account and starting balance", "اکاؤنٹ اور ابتدائی بیلنس شامل کریں"), description:t("Start with cash, a bank, or a wallet. A zero starting balance is fine.", "نقد، بینک یا والٹ سے آغاز کریں۔ ابتدائی بیلنس صفر بھی ہو سکتا ہے۔"), action:t("Set up accounts", "اکاؤنٹس ترتیب دیں"), onClick:onAccounts},
    {done:hasEntry, icon:Plus, title:t("Record your first transaction", "اپنا پہلا اندراج کریں"), description:t("Add money you received or an expense you paid.", "موصولہ آمدنی یا ادا شدہ خرچ درج کریں۔"), action:t("Add your first entry", "پہلا اندراج کریں"), onClick:onEntry},
  ];
  return <section className="dashboard-setup" aria-labelledby="dashboard-setup-heading">
    <header><div><span className="ds-kicker">{t("GET STARTED", "آغاز کریں")}</span><h2 id="dashboard-setup-heading">{t("Make this dashboard yours", "اپنا ڈیش بورڈ تیار کریں")}</h2><p>{t("Two small steps to start keeping track.", "حساب رکھنے کے لیے دو چھوٹے قدم۔")}</p></div><span className="ds-progress">{t(`${Number(hasAccount) + Number(hasEntry)} of 2 complete`, `${Number(hasAccount) + Number(hasEntry)} از ۲ مکمل`)}</span></header>
    <ul>{steps.map(step => <li key={step.action} data-complete={step.done}>
      <span className="ds-icon" aria-hidden="true">{step.done ? <Check size={20} /> : <step.icon size={20} />}</span><div><h3>{step.title}</h3><p>{step.description}</p></div>
      {step.done ? <span className="ds-complete"><Check size={15} />{t("Complete", "مکمل")}</span> : <Button variant="outline" disabled={!canWrite} onClick={step.onClick}>{step.action}</Button>}
    </li>)}</ul>
  </section>;
}
