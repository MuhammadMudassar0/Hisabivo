"use client";
import { useEffect, useRef, useState } from "react";
import { changeCycle, changeMonth, validateMonthState, type MonthAction, type MonthState } from "@/lib/month-closing";
import { fetchMonthState, saveMonthAction, saveCycleDay } from "@/lib/month-closing-store";
import { requestUuid } from "@/lib/ids";

type Props = {ownerId:string;workspaceId:string;demo:boolean;readOnly:boolean;initialMonth:string;ledgerReady:boolean;day:string};
export function useMonthClosing({ownerId,workspaceId,demo,readOnly,initialMonth,ledgerReady,day}: Props) {
  const [state,setState] = useState<MonthState|null>(null), [ready,setReady] = useState(false), [busy,setBusy] = useState(false), [error,setError] = useState(""), [attempt,setAttempt] = useState(0);
  const lock=useRef(false), current=useRef(state), seed=useRef(initialMonth), retryRequest=useRef<{key:string;id:string}|null>(null);
  current.current=state;seed.current=initialMonth;
  const key=`hisabivo.demo.months.v1:${encodeURIComponent(ownerId)}:${encodeURIComponent(workspaceId)}`;
  useEffect(()=>{
    if(!ledgerReady)return;
    let active=true;setReady(false);setError("");setState(null);
    (async()=>{try{
      let next:MonthState|null;
      if(demo){const raw=localStorage.getItem(key);next=raw?JSON.parse(raw):{open_month:seed.current,closed_months:[],version:0};validateMonthState(next);if(!raw&&!readOnly)localStorage.setItem(key,JSON.stringify(next));}
      else next=await fetchMonthState(ownerId,workspaceId,seed.current,readOnly);
      if(active){setState(next);setReady(true);}
    }catch(reason){if(active)setError(reason instanceof Error?reason.message:"Month settings could not be loaded.");}})();
    return()=>{active=false;};
  },[ownerId,workspaceId,demo,readOnly,ledgerReady,key,attempt]);
  async function mutate(month:string,action:MonthAction|"cycle",startDay?:number){
    if(readOnly)throw new Error("This workspace is read-only.");
    if(lock.current||!ready||!current.current)throw new Error("Wait for month settings to load, then try again.");
    const before=current.current;const next=action==="cycle"?changeCycle(before,startDay!,day):changeMonth(before,month,action,day);
    const requestKey=`${before.version}:${action}:${month}:${startDay||""}`;
    if(retryRequest.current?.key!==requestKey)retryRequest.current={key:requestKey,id:requestUuid()};
    lock.current=true;setBusy(true);
    try{
      let saved:MonthState;
      if(demo){const raw=localStorage.getItem(key);const stored=raw?JSON.parse(raw):before;validateMonthState(stored);if(stored.version!==before.version)throw new Error("Month settings changed in another tab. Refresh before trying again.");localStorage.setItem(key,JSON.stringify(next));saved=next;}
      else saved=action==="cycle"?await saveCycleDay(before,startDay!,retryRequest.current.id):await saveMonthAction(before,month,action,retryRequest.current.id);
      current.current=saved;setState(saved);retryRequest.current=null;return saved;
    }finally{lock.current=false;setBusy(false);}
  }
  function clearDemo(){if(!demo||readOnly||lock.current)return;const next={open_month:day.slice(0,7),closed_months:[],version:0};localStorage.setItem(key,JSON.stringify(next));current.current=next;setState(next);setReady(true);setError("");}
  return {state,ready,busy,error,apply:(month:string,action:MonthAction)=>mutate(month,action),setCycleDay:(startDay:number)=>mutate("", "cycle",startDay),retry:()=>setAttempt(value=>value+1),clearDemo};
}
