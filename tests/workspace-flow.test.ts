import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
test('workspace connects partial payments, expected receipts, recurrence, reminders, all transaction rows, and employee salaries',async()=>{
 const pdfApi=require('jspdf').jsPDF.API,originalPdfSave=pdfApi.save;
 const pdfDownloads:{filename:string;content:string}[]=[];let pdfFailure=false;
 pdfApi.save=function(filename:string){if(pdfFailure)throw new Error('Test PDF download failed');pdfDownloads.push({filename,content:this.output()});return this;};
 const {JSDOM}=require('jsdom');const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://localhost:3097/dashboard/?demo=1',pretendToBeVisual:true});const w=dom.window;
 for(const key of ['window','self','document','navigator','HTMLElement','HTMLInputElement','Event','MouseEvent','CustomEvent','Node','NodeFilter','KeyboardEvent','FocusEvent','HTMLSelectElement','HTMLTextAreaElement','SVGElement','HTMLButtonElement','FormData','HTMLFormElement','InputEvent','MutationObserver','Element','DocumentFragment','localStorage'])Object.defineProperty(globalThis,key,{configurable:true,value:key==='window'||key==='self'?w:w[key]});
 Object.defineProperty(globalThis,'getComputedStyle',{configurable:true,value:w.getComputedStyle.bind(w)});
 Object.defineProperty(globalThis,'requestAnimationFrame',{configurable:true,value:w.requestAnimationFrame.bind(w)});Object.defineProperty(globalThis,'cancelAnimationFrame',{configurable:true,value:w.cancelAnimationFrame.bind(w)});
 (globalThis as Record<string,unknown>).IS_REACT_ACT_ENVIRONMENT=true;
 (globalThis as Record<string,unknown>).ResizeObserver=class{observe(){}unobserve(){}disconnect(){}};
 w.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});
 w.HTMLElement.prototype.getBoundingClientRect=function(){return {width:800,height:300,top:0,left:0,right:800,bottom:300,x:0,y:0,toJSON(){return {};}};};w.HTMLElement.prototype.scrollIntoView=function(){};w.HTMLElement.prototype.hasPointerCapture=function(){return false;};w.HTMLElement.prototype.setPointerCapture=function(){};w.HTMLElement.prototype.releasePointerCapture=function(){};
 require.extensions['.css']=()=>{};
 const React=require('react');const {render,screen,within,waitFor,cleanup,fireEvent}=require('@testing-library/react');const user=require('@testing-library/user-event').default.setup({document:w.document});
 const Workspace=require('../components/workspace').default;
 const {today}=require('../lib/ledger');const {addDays}=require('../lib/planning');const current=today();
 const base={category:'Groceries',payment_method:'Cash',notes:'',date:current,created_at:current};
 const entries=[{...base,id:'salary',type:'income',description:'Received salary',amount_paisa:10000000},{...base,id:'school',type:'expense',expense_status:'expected',paid_date:null,description:'QA School fee',category:'Education',amount_paisa:2000000},...Array.from({length:25},(_,i)=>({...base,id:'expense'+i,type:'expense',description:'Everyday cost '+i,amount_paisa:10000,expense_status:'paid',paid_date:current}))];
 w.localStorage.setItem('hisabivo.demo.ledger.v1',JSON.stringify({entries,categories:[]}));w.localStorage.setItem('hisabivo.demo.planning.v1',JSON.stringify({schedules:[],occurrences:[],states:[]}));w.localStorage.setItem('hisabivo.demo.udhar.v1',JSON.stringify({loans:[{id:'ali',direction:'given',person:'QA Ali',amount_paisa:350000,date:current,due_date:current,payment_method:'Cash',notes:'',created_at:current}],payments:[]}));
 const profile={user_id:'demo',display_name:'Test',purpose:'personal',business_name:'',referral_source:'other',referral_details:'',goals:['save_more'],currency:'PKR'};
 const props={userId:'demo',email:'demo@test.invalid',profile,demo:true,onExit:()=>{},onProfileUpdate:()=>{}};
 const ledger=()=>JSON.parse(w.localStorage.getItem('hisabivo.demo.ledger.v1'));const plan=()=>JSON.parse(w.localStorage.getItem('hisabivo.demo.planning.v1'));
 let mounted=render(React.createElement(Workspace,props));
 const nav=async(name:string)=>{
  const navigation=within(screen.getByRole('navigation',{name:'Workspace navigation'}));
  if(!navigation.queryByRole('button',{name,exact:true}))await user.click(navigation.getByRole('button',{name:'More',exact:true}));
  await user.click(navigation.getByRole('button',{name,exact:true}));
 };
 try{
 await waitFor(()=>assert.equal(mounted.container.querySelector('.ws-stat-income>strong')?.textContent,'Rs 100,000'));
 const navigation=within(screen.getByRole('navigation',{name:'Workspace navigation'}));
 assert.equal(navigation.queryByRole('button',{name:'Cash forecast',exact:true}),null);
 assert.equal(navigation.getByRole('button',{name:'More',exact:true}).getAttribute('aria-expanded'),'false');
 const urgent=within(await screen.findByRole('region',{name:/^Needs attention/}));
 assert.ok(urgent.getByText('QA School fee',{exact:true}));assert.ok(urgent.getByText('QA Ali',{exact:true}));
 assert.equal(mounted.container.querySelector('.dashboard-overview')!.children[1].classList.contains('dashboard-urgent'),true);
 assert.ok(screen.getByRole('region',{name:'Make this dashboard yours'}));
 assert.equal(mounted.container.querySelectorAll('.tl-table tbody tr').length,5);
 assert.equal(mounted.container.querySelector('.tl-month-totals'),null);
 assert.equal(screen.queryByRole('button',{name:'Quick entry',exact:true}),null);
 assert.equal(mounted.container.querySelector('.oc-dashboard'),null);
 const comingUp=within(screen.getByRole('region',{name:'Coming up'}));
 assert.equal(comingUp.queryByText('QA School fee',{exact:true}),null);assert.equal(comingUp.queryByText('QA Ali',{exact:true}),null);
 // Historical monthly totals must never change today's balance.
 const balanceBefore=mounted.container.querySelector('.mb-total strong')?.textContent;
 await user.click(screen.getByRole('button',{name:'Previous month',exact:true}));
 assert.equal(mounted.container.querySelector('.ws-stat-income>strong')?.textContent,'Rs 0');
 assert.equal(mounted.container.querySelector('.mb-total strong')?.textContent,balanceBefore);
 await user.click(screen.getByRole('button',{name:'Next month',exact:true}));
 const balancePanel=within(screen.getByRole('region',{name:'Current money balances'}));await user.click(balancePanel.getByText('Balance details',{exact:true}));await waitFor(()=>assert.equal(balancePanel.getAllByText('Rs 94,000.00',{exact:true}).length,2));assert.ok(balancePanel.getByText('Unassigned balance',{exact:true}));assert.equal(balancePanel.getAllByText('Not set up',{exact:true}).length,3);
 await nav('Transactions');
 const pkDay=require('../lib/transaction-filters').pakistanToday();
 const daily=within(screen.getByRole('region',{name:"Today's spending"}));assert.ok(daily.getByText(pkDay===current?'Rs 2,500':'Rs 0',{exact:true}));
 await user.click(daily.getByRole('button',{name:"View today's expenses",exact:true}));assert.equal((screen.getByLabelText('Transaction date range') as HTMLSelectElement).value,'today');assert.equal(mounted.container.querySelector('.tl-total-income>strong')?.textContent,'Rs 0');
 await user.click(screen.getByRole('button',{name:'Clear filters',exact:true}));assert.equal((screen.getByLabelText('Transaction date range') as HTMLSelectElement).value,'all');await nav('Transactions');
 assert.equal(mounted.container.querySelectorAll('.tl-table tbody tr').length,27);assert.equal(screen.queryByRole('button',{name:'Next transactions page'}),null);
 const school=()=>Array.from(mounted.container.querySelectorAll('.tl-row')).find((el:any)=>el.textContent.includes('QA School fee')) as HTMLElement;
 await user.click(within(school()).getByRole('button',{name:'Mark as paid',exact:true}));let d=within(screen.getByRole('dialog'));
 await user.clear(d.getByLabelText('Payment amount (PKR)',{exact:true}));await user.type(d.getByLabelText('Payment amount (PKR)',{exact:true}),'7000');await user.click(d.getByRole('button',{name:'Record payment',exact:true}));
 await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));assert.equal(ledger().entries.find((e:any)=>e.id==='school').expense_status,'partial');assert.equal(mounted.container.querySelector('.tl-total-expense>strong')?.textContent,'Rs 9,500');
 await user.click(within(school()).getByRole('button',{name:'Record payment',exact:true}));d=within(screen.getByRole('dialog'));await user.clear(d.getByLabelText('Payment amount (PKR)',{exact:true}));await user.type(d.getByLabelText('Payment amount (PKR)',{exact:true}),'14000');await user.click(d.getByRole('button',{name:'Record payment',exact:true}));await d.findByRole('alert');assert.equal(ledger().entries.find((e:any)=>e.id==='school').payments.length,1);
 await user.click(d.getByRole('button',{name:`Undo payment ${current}`,exact:true}));await user.click(d.getByRole('button',{name:'Confirm undo',exact:true}));await waitFor(()=>assert.equal(ledger().entries.find((e:any)=>e.id==='school').payments.length,0));await user.click(d.getByRole('button',{name:'Pay remaining balance',exact:true}));await user.click(d.getByRole('button',{name:'Record payment',exact:true}));await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));assert.equal(ledger().entries.find((e:any)=>e.id==='school').expense_status,'paid');
 await user.click(screen.getByRole('button',{name:'Add income',exact:true}));d=within(screen.getByRole('dialog'));await user.click(within(d.getByRole('group',{name:'Income receipt status'})).getAllByRole('button')[1]);await user.type(d.getByLabelText(/^Amount/),'25000');await user.type(d.getByLabelText('Description',{exact:true}),'QA Future client');fireEvent.change(d.getByLabelText('Expected receipt date',{exact:true}),{target:{value:addDays(current,10)}});await user.click(d.getByRole('button',{name:'Add expected income',exact:true}));await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));assert.equal(ledger().entries.filter((e:any)=>e.type==='income').length,1);
 await nav('Recurring & upcoming');let upcoming=within(screen.getByRole('heading',{name:'Upcoming money'}).closest('section'));await user.click(upcoming.getByRole('button',{name:'Confirm received',exact:true}));d=within(screen.getByRole('dialog'));await user.click(d.getByRole('button',{name:'Confirm received',exact:true}));await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));assert.equal(ledger().entries.filter((e:any)=>e.description==='QA Future client').length,1);
 await user.click(screen.getByRole('button',{name:'New recurring entry',exact:true}));d=within(screen.getByRole('dialog'));await user.type(d.getByLabelText('Description',{exact:true}),'QA recurring internet');await user.type(d.getByLabelText('Amount (PKR)',{exact:true}),'1000');fireEvent.change(d.getByLabelText('End date (optional)',{exact:true}),{target:{value:current}});await user.click(d.getByRole('button',{name:'Save recurring entry',exact:true}));await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));assert.equal(ledger().entries.filter((e:any)=>e.description==='QA recurring internet').length,1);
 const rule=within(screen.getByRole('heading',{name:'Recurring bills & income'}).closest('section'));await user.click(rule.getByRole('button',{name:'Pause',exact:true}));await rule.findByRole('button',{name:'Resume',exact:true});await user.click(rule.getByRole('button',{name:'Resume',exact:true}));await rule.findByRole('button',{name:'Pause',exact:true});assert.equal(ledger().entries.filter((e:any)=>e.description==='QA recurring internet').length,1);
 await nav('Reminders');let reminder=Array.from(mounted.container.querySelectorAll('.plan-item-list li')).find((el:any)=>el.textContent.includes('QA recurring internet')) as HTMLElement;await user.click(within(reminder).getByRole('button',{name:'Snooze 1 day',exact:true}));await waitFor(()=>assert.equal(plan().states.filter((s:any)=>s.snoozed_until).length,1));await user.selectOptions(screen.getByLabelText('Filter reminders'),'snoozed');reminder=Array.from(mounted.container.querySelectorAll('.plan-item-list li'))[0] as HTMLElement;await user.click(within(reminder).getByRole('button',{name:'Restore',exact:true}));await user.selectOptions(screen.getByLabelText('Filter reminders'),'active');reminder=Array.from(mounted.container.querySelectorAll('.plan-item-list li')).find((el:any)=>el.textContent.includes('QA recurring internet')) as HTMLElement;await user.click(within(reminder).getByRole('button',{name:'Dismiss',exact:true}));await waitFor(()=>assert.equal(plan().states.filter((s:any)=>s.dismissed).length,1));
 const ali=Array.from(mounted.container.querySelectorAll('.plan-item-list li')).find((el:any)=>el.textContent.includes('QA Ali')) as HTMLElement;await user.click(within(ali).getByRole('button',{name:'Open Udhar',exact:true}));assert.ok(screen.getByRole('dialog').textContent.includes('QA Ali'));await user.keyboard('{Escape}');
 await nav('Salaries');await user.click(await screen.findByRole('button',{name:'Add employee',exact:true}));d=within(screen.getByRole('dialog'));await user.type(d.getByLabelText('Employee name',{exact:true}),'QA Employee');await user.type(d.getByLabelText('Base salary (PKR)',{exact:true}),'60000');await user.clear(d.getByLabelText('Allowances (PKR)',{exact:true}));await user.type(d.getByLabelText('Allowances (PKR)',{exact:true}),'5000');await user.clear(d.getByLabelText('Manual deductions (PKR)',{exact:true}));await user.type(d.getByLabelText('Manual deductions (PKR)',{exact:true}),'1000');await user.click(d.getByRole('button',{name:'Add employee',exact:true}));await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
 const employee=JSON.parse(w.localStorage.getItem('hisabivo.demo.salaries.v1'))[0];assert.equal(employee.name,'QA Employee');assert.equal(mounted.container.querySelector('.salary-stats article:first-child strong')?.textContent,'Rs 64,000');const salaryCount=ledger().entries.filter((e:any)=>e.category==='Payroll').length;await user.click(screen.getByRole('button',{name:'Prepare salary bills',exact:true}));await waitFor(()=>assert.ok(mounted.container.querySelector('.salary-notice')?.textContent.includes('salary bills are ready')));assert.equal(ledger().entries.filter((e:any)=>e.category==='Payroll').length,salaryCount);
 await user.click(screen.getByRole('button',{name:'Record salary payment',exact:true}));d=within(screen.getByRole('dialog'));await user.clear(d.getByLabelText('Payment amount (PKR)',{exact:true}));await user.type(d.getByLabelText('Payment amount (PKR)',{exact:true}),'10000');await user.click(d.getByRole('button',{name:'Record payment',exact:true}));await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));assert.equal(mounted.container.querySelector('.salary-stats article:nth-child(2) strong')?.textContent,'Rs 10,000');assert.equal(mounted.container.querySelector('.salary-stats article:nth-child(3) strong')?.textContent,'Rs 54,000');
 await user.click(screen.getByRole('button',{name:'Archive',exact:true}));d=within(screen.getByRole('dialog'));await user.click(d.getByRole('button',{name:'Archive employee',exact:true}));await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));assert.ok(JSON.parse(w.localStorage.getItem('hisabivo.demo.salaries.v1'))[0].archived_at);assert.equal(ledger().entries.filter((e:any)=>e.category==='Payroll').length,salaryCount);await nav('Transactions');assert.equal(mounted.container.querySelector('.tl-total-expense>strong')?.textContent,'Rs 32,500');
 cleanup();mounted=render(React.createElement(Workspace,props));await waitFor(()=>assert.equal(mounted.container.querySelector('.ws-stat-income>strong')?.textContent,'Rs 125,000'));assert.equal(ledger().entries.filter((e:any)=>e.description==='QA recurring internet').length,1);assert.equal(plan().occurrences.filter((o:any)=>o.description==='QA Future client'&&o.status==='created').length,1);
 // New account forms, transfers, draft review, receipt access and soft-delete recovery are wired through the real workspace.
 await nav('Accounts');
 for(const [name,balance] of [['QA Wallet','1000'],['QA Bank','0']]){
  await user.click(screen.getByRole('button',{name:'Add account',exact:true}));d=within(screen.getByRole('dialog'));await user.type(d.getByLabelText('Account name',{exact:true}),name);if(name==='QA Bank')await user.selectOptions(d.getByLabelText('Account type',{exact:true}),'bank');await user.clear(d.getByLabelText(/^Starting balance · PKR/));await user.type(d.getByLabelText(/^Starting balance · PKR/),balance);await user.click(d.getByRole('button',{name:'Add account',exact:true}));await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
 }
 const accounts=()=>JSON.parse(w.localStorage.getItem('hisabivo.demo.accounts.v1:demo-personal'));
 assert.equal(accounts().accounts.length,2);await user.click(screen.getByRole('button',{name:'Transfer money',exact:true}));d=within(screen.getByRole('dialog'));await user.type(d.getByLabelText('Transfer amount · PKR',{exact:true}),'250');await user.click(d.getByRole('button',{name:'Record transfer',exact:true}));await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));assert.equal(accounts().transfers.length,1);assert.equal(ledger().entries.filter((e:any)=>e.type==='income').length,2);
 assert.equal(screen.getByText('Cash in hand',{exact:true}).closest('.mb-group')?.querySelector('strong')?.textContent,'Rs 750.00');assert.equal(screen.getByText('In bank accounts',{exact:true}).closest('.mb-group')?.querySelector('strong')?.textContent,'Rs 250.00');
 await nav('Cash forecast');assert.ok(mounted.container.querySelector('.forecast-workspace'));await nav('Transactions');
 const beforeQuick=ledger().entries.length;await user.click(screen.getByRole('button',{name:'Add expense',exact:true}));await user.click(within(screen.getByRole('dialog')).getByRole('button',{name:/^Quick entry/}));d=within(screen.getByRole('dialog'));await user.type(d.getByLabelText('Write it in your own words',{exact:true}),'Petrol 1500');await user.click(d.getByRole('button',{name:'Preview entry',exact:true}));assert.equal(ledger().entries.length,beforeQuick);await user.click(d.getByRole('button',{name:'Open review form',exact:true}));d=within(screen.getByRole('dialog'));assert.equal((d.getByLabelText(/^Amount/) as HTMLInputElement).value,'1500.00');await user.selectOptions(d.getByLabelText('Money account',{exact:true}),accounts().accounts[0].id);await user.click(d.getByRole('button',{name:'Add expense',exact:true}));await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));assert.equal(ledger().entries.length,beforeQuick+1);assert.equal(ledger().entries.at(-1).account_id,accounts().accounts[0].id);
 const quickEntry=ledger().entries.at(-1);await user.click(screen.getAllByRole('button',{name:`Receipts for ${quickEntry.description}`,exact:true})[0]);d=within(screen.getByRole('dialog'));assert.ok(d.getByText(/Demo receipts stay in memory/));await user.keyboard('{Escape}');
 await user.click(screen.getAllByRole('button',{name:`Delete ${quickEntry.description}`,exact:true})[0]);d=within(screen.getByRole('dialog'));await user.click(d.getByRole('button',{name:'Delete transaction',exact:true}));await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));assert.equal(ledger().entries.length,beforeQuick);
 await nav('Data & recovery');const deleted=within(screen.getByRole('heading',{name:'Deleted records',exact:true}).closest('section'));await user.click(deleted.getByRole('button',{name:'Restore',exact:true}));d=within(screen.getByRole('dialog'));await user.click(d.getByRole('button',{name:'Restore record',exact:true}));await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));await waitFor(()=>assert.equal(ledger().entries.length,beforeQuick+1));assert.equal(ledger().entries.at(-1).id,quickEntry.id);
 // The core navigation and document direction are switchable without changing stored financial data.
 await user.selectOptions(screen.getByLabelText('Workspace language'),'ur');assert.equal(mounted.container.querySelector('.hisabivo-locale')?.getAttribute('dir'),'rtl');assert.ok(screen.getByRole('button',{name:'آمدن اور اخراجات',exact:true}));await user.selectOptions(screen.getByLabelText('ورک اسپیس کی زبان'),'en');
 // Full Transactions defaults to all time and category totals include older months.
 cleanup();const olderMonth=require('../lib/ledger').shiftMonth(current.slice(0,7),-2),olderDate=olderMonth+'-15';const saved=ledger();saved.entries.push({...base,id:'older-bike',type:'expense',description:'Bike service from an older month',category:'Bike maintenance',date:olderDate,paid_date:olderDate,expense_status:'paid',amount_paisa:100000});w.localStorage.setItem('hisabivo.demo.ledger.v1',JSON.stringify(saved));
 mounted=render(React.createElement(Workspace,{...props,initialView:'transactions'}));await waitFor(()=>assert.ok(mounted.container.querySelector('.tl-table')?.textContent?.includes('Bike service from an older month')));assert.equal((screen.getByLabelText('Transaction date range') as HTMLSelectElement).value,'all');
 await user.click(within(screen.getByRole('group',{name:'Quick expense categories'})).getByRole('button',{name:'Bike & fuel',exact:true}));assert.equal(mounted.container.querySelector('.tl-total-expense>strong')?.textContent,'Rs 2,500');assert.equal(mounted.container.querySelectorAll('.tl-table tbody tr').length,2);
 await user.selectOptions(screen.getByLabelText('Transaction date range'),'custom');fireEvent.change(screen.getByLabelText('Start date',{exact:true}),{target:{value:olderDate}});fireEvent.change(screen.getByLabelText('End date',{exact:true}),{target:{value:olderDate}});assert.equal(mounted.container.querySelector('.tl-total-expense>strong')?.textContent,'Rs 1,000');assert.equal(mounted.container.querySelectorAll('.tl-table tbody tr').length,1);
 fireEvent.change(screen.getByLabelText('End date',{exact:true}),{target:{value:require('../lib/planning').addDays(olderDate,-1)}});assert.ok(screen.getByRole('alert').textContent.includes('end date'));assert.equal(mounted.container.querySelector('.tl-total-expense>strong')?.textContent,'Rs 0');await user.click(screen.getByRole('button',{name:'Clear filters',exact:true}));assert.equal((screen.getByLabelText('Transaction date range') as HTMLSelectElement).value,'all');assert.ok(mounted.container.querySelectorAll('.tl-table tbody tr').length>2);
 // A calendar rollover keeps the last recorded month open; history remains reachable.
 cleanup();w.localStorage.clear();
 const previousMonth=require('../lib/ledger').shiftMonth(current.slice(0,7),-1),previousDate=previousMonth+'-28';
 const historicalEntry={...base,id:'last-month-fuel',type:'expense',description:'Last month fuel',date:previousDate,paid_date:previousDate,expense_status:'paid',amount_paisa:120000};
 w.localStorage.setItem('hisabivo.demo.ledger.v1',JSON.stringify({entries:[historicalEntry],categories:[]}));
 w.localStorage.setItem('hisabivo.demo.planning.v1',JSON.stringify({schedules:[],occurrences:[],states:[]}));w.localStorage.setItem('hisabivo.demo.udhar.v1',JSON.stringify({loans:[],payments:[]}));w.localStorage.setItem('hisabivo.demo.salaries.v1','[]');
 mounted=render(React.createElement(Workspace,props));
 await waitFor(()=>assert.equal((screen.getByLabelText('Choose reporting month') as HTMLInputElement).value,previousMonth));
 await waitFor(()=>assert.equal(mounted.container.querySelector('.ws-stat-expense>strong')?.textContent,'Rs 1,200'));
 const beforeClose=JSON.stringify(ledger().entries),balance=mounted.container.querySelector('.mb-total strong')?.textContent;
 // Explicit month shortcuts and a complete-history link never lose old entries.
 await user.click(screen.getByRole('button',{name:'This month',exact:true}));assert.equal(mounted.container.querySelector('.ws-stat-expense>strong')?.textContent,'Rs 0');
 await user.click(screen.getByRole('button',{name:'View all transactions',exact:true}));assert.equal((screen.getByLabelText('Transaction date range') as HTMLSelectElement).value,'all');assert.ok(mounted.container.querySelector('.tl-table')?.textContent?.includes('Last month fuel'));
 await nav('Dashboard');await user.click(screen.getByRole('button',{name:'Last month',exact:true}));await user.click(screen.getByRole('button',{name:'View all',exact:true}));
 assert.equal((screen.getByLabelText('Transaction date range') as HTMLSelectElement).value,'month');assert.equal((screen.getByLabelText('Transaction month') as HTMLInputElement).value,previousMonth);
 await nav('Dashboard');assert.equal((screen.getByRole('button',{name:'Start next month',exact:true}) as HTMLButtonElement).disabled,true);
 await user.click(screen.getByRole('button',{name:'Close month',exact:true}));d=within(screen.getByRole('dialog'));
 assert.ok(d.getByText('Balance carried forward',{exact:true}));assert.ok(d.getByText(/This is optional/));
 pdfFailure=true;await user.click(d.getByRole('button',{name:'Download PDF',exact:true}));await waitFor(()=>assert.match(d.getByRole('alert').textContent,/Test PDF download failed/));
 assert.equal((d.getByRole('button',{name:'Confirm close month',exact:true}) as HTMLButtonElement).disabled,false);
 pdfFailure=false;await user.click(d.getByRole('button',{name:'Download PDF',exact:true}));await waitFor(()=>assert.equal(pdfDownloads.length,1));
 assert.equal(pdfDownloads[0].filename,`hisabivo-${previousMonth}-demo.pdf`);assert.match(pdfDownloads[0].content,/Last month fuel/);assert.match(pdfDownloads[0].content,/Rs 1,200.00/);assert.equal(d.queryByRole('alert'),null);
 await user.click(d.getByRole('button',{name:'Cancel',exact:true}));
 assert.equal((screen.getByLabelText('Choose reporting month') as HTMLInputElement).value,previousMonth);assert.equal((screen.getByRole('button',{name:'Start next month',exact:true}) as HTMLButtonElement).disabled,true);
 await user.click(screen.getByRole('button',{name:'Close month',exact:true}));d=within(screen.getByRole('dialog'));await user.click(d.getByRole('button',{name:'Confirm close month',exact:true}));await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
 assert.equal((screen.getByLabelText('Choose reporting month') as HTMLInputElement).value,previousMonth);assert.equal(JSON.stringify(ledger().entries),beforeClose);assert.equal(mounted.container.querySelector('.mb-total strong')?.textContent,balance);
 const monthKey='hisabivo.demo.months.v1:demo:demo-personal',closedState=JSON.parse(w.localStorage.getItem(monthKey));
 assert.equal(closedState.open_month,current.slice(0,7));assert.deepEqual(closedState.closed_months,[previousMonth]);assert.equal(closedState.version,1);
 assert.equal((screen.getByRole('button',{name:'Start next month',exact:true}) as HTMLButtonElement).disabled,false);assert.equal(screen.queryByRole('button',{name:'Close month',exact:true}),null);
 await user.click(screen.getByRole('button',{name:'Download PDF',exact:true}));await waitFor(()=>assert.equal(pdfDownloads.length,2));assert.equal(pdfDownloads[1].filename,`hisabivo-${previousMonth}-demo.pdf`);assert.deepEqual(JSON.parse(w.localStorage.getItem(monthKey)),closedState);
 pdfFailure=true;await user.click(screen.getByRole('button',{name:'Download PDF',exact:true}));await waitFor(()=>assert.match(within(screen.getByRole('region',{name:'Period status'})).getByRole('alert').textContent,/Test PDF download failed/));
 assert.equal((screen.getByRole('button',{name:'Start next month',exact:true}) as HTMLButtonElement).disabled,false);pdfFailure=false;
 await user.click(screen.getByRole('button',{name:'Start next month',exact:true}));assert.deepEqual(JSON.parse(w.localStorage.getItem(monthKey)),closedState);
 assert.equal((screen.getByLabelText('Choose reporting month') as HTMLInputElement).value,current.slice(0,7));assert.equal(JSON.stringify(ledger().entries),beforeClose);assert.equal(mounted.container.querySelector('.mb-total strong')?.textContent,balance);
 await user.click(screen.getByRole('button',{name:'Last month',exact:true}));assert.ok(screen.getByRole('button',{name:'Reopen month',exact:true}));
 await user.click(screen.getByRole('button',{name:'Reopen month',exact:true}));d=within(screen.getByRole('dialog'));await user.click(d.getByRole('button',{name:'Reopen month',exact:true}));await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));assert.ok(screen.getByRole('button',{name:'Close month',exact:true}));assert.equal((screen.getByRole('button',{name:'Start next month',exact:true}) as HTMLButtonElement).disabled,true);
 cleanup();mounted=render(React.createElement(Workspace,props));await waitFor(()=>assert.equal((screen.getByLabelText('Choose reporting month') as HTMLInputElement).value,previousMonth));assert.equal(JSON.stringify(ledger().entries),beforeClose);
 // New users can complete both setup tasks without creating a separate setup state.
 cleanup();w.localStorage.clear();
 w.localStorage.setItem('hisabivo.demo.ledger.v1',JSON.stringify({entries:[],categories:[]}));
 w.localStorage.setItem('hisabivo.demo.planning.v1',JSON.stringify({schedules:[],occurrences:[],states:[]}));
 w.localStorage.setItem('hisabivo.demo.udhar.v1',JSON.stringify({loans:[],payments:[]}));
 w.localStorage.setItem('hisabivo.demo.salaries.v1','[]');
 mounted=render(React.createElement(Workspace,props));
 const setup=within(await screen.findByRole('region',{name:'Make this dashboard yours'}));
 assert.ok(setup.getByText('0 of 2 complete',{exact:true}));assert.equal(screen.queryByRole('region',{name:/^Needs attention/}),null);
 await user.click(setup.getByRole('button',{name:'Set up accounts',exact:true}));
 await user.click(await screen.findByRole('button',{name:'Add account',exact:true}));d=within(screen.getByRole('dialog'));
 await user.type(d.getByLabelText('Account name',{exact:true}),'Starter cash');assert.equal((d.getByLabelText(/^Starting balance · PKR/) as HTMLInputElement).value,'0');
 await user.click(d.getByRole('button',{name:'Add account',exact:true}));await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
 await nav('Dashboard');assert.ok(screen.getByText('1 of 2 complete',{exact:true}));
 await user.click(screen.getByRole('button',{name:'Add your first entry',exact:true}));d=within(screen.getByRole('dialog'));
 await user.type(d.getByLabelText(/^Amount/),'100');await user.type(d.getByLabelText('Description',{exact:true}),'First purchase');
 await user.selectOptions(d.getByLabelText('Money account',{exact:true}),JSON.parse(w.localStorage.getItem('hisabivo.demo.accounts.v1:demo-personal')).accounts[0].id);
 await user.click(d.getByRole('button',{name:'Add expense',exact:true}));await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
 assert.equal(screen.queryByRole('region',{name:'Make this dashboard yours'}),null);assert.equal(ledger().entries.length,1);
 // The same details and actions work from recent records, with no duplicate financial calculations.
 await user.click(screen.getAllByRole('button',{name:'View details for First purchase',exact:true})[0]);d=within(screen.getByRole('dialog'));
 assert.ok(d.getByRole('heading',{name:'Transaction details',exact:true}));assert.ok(d.getByText('Starter cash',{exact:true}));assert.ok(d.getByText('−Rs 100.00',{exact:true}));
 await user.click(d.getByRole('button',{name:'Edit First purchase',exact:true}));d=within(screen.getByRole('dialog'));
 assert.equal((d.getByLabelText('Description',{exact:true}) as HTMLInputElement).value,'First purchase');await user.click(d.getByRole('button',{name:'Cancel',exact:true}));
 await user.click(screen.getAllByRole('button',{name:'View details for First purchase',exact:true})[0]);d=within(screen.getByRole('dialog'));
 await user.click(d.getByRole('button',{name:'Receipts for First purchase',exact:true}));d=within(screen.getByRole('dialog'));assert.ok(d.getByText(/Demo receipts stay in memory/));await user.keyboard('{Escape}');assert.equal(ledger().entries.length,1);
 // A saved salary cycle controls the dashboard, persists after reload, and supports calendar reports.
 const beforeCycle=JSON.stringify(ledger().entries);
 await user.click(screen.getByRole('button',{name:'Set payday',exact:true}));await user.selectOptions(screen.getByLabelText('My month starts on'),'25');
 await user.click(screen.getByRole('button',{name:'Save spending cycle',exact:true}));d=within(screen.getByRole('dialog'));
 assert.ok(d.getByText(/Previous period review statuses will be cleared/));
 await user.click(d.getByRole('button',{name:'Confirm cycle change',exact:true}));await waitFor(()=>assert.equal(screen.queryByRole('dialog'),null));
 assert.equal(JSON.stringify(ledger().entries),beforeCycle);
 assert.ok(screen.getByRole('region',{name:'Monthly summary'}));assert.ok(screen.getByRole('button',{name:'Change payday',exact:true}));
 const {periodMonth,periodLabel}=require('../lib/reporting-period');const cycleMonth=periodMonth(current,25);
 await nav('Dashboard');assert.equal((screen.getByLabelText('Choose reporting month') as HTMLInputElement).value,cycleMonth);
 assert.ok(screen.getByText(periodLabel(cycleMonth,25),{exact:true}));
 await user.click(screen.getByRole('button',{name:'Close month',exact:true}));d=within(screen.getByRole('dialog'));await user.click(d.getByRole('button',{name:'Download PDF',exact:true}));await waitFor(()=>assert.equal(pdfDownloads.length,3));assert.equal(pdfDownloads[2].filename,`hisabivo-${cycleMonth}-cycle-25-demo.pdf`);assert.match(pdfDownloads[2].content,/First purchase/);await user.click(d.getByRole('button',{name:'Cancel',exact:true}));
 cleanup();mounted=render(React.createElement(Workspace,props));
 await waitFor(()=>assert.equal((screen.getByLabelText('Choose reporting month') as HTMLInputElement).value,cycleMonth));
 await nav('Settings');assert.equal((screen.getByLabelText('My month starts on') as HTMLSelectElement).value,'25');
 await nav('Reports');await user.selectOptions(screen.getByLabelText('Report period'),'calendar');
 assert.equal((screen.getByLabelText('Report period') as HTMLSelectElement).value,'calendar');
 await user.selectOptions(screen.getByLabelText('Report period'),'cycle');
 assert.ok(screen.getAllByText(periodLabel(cycleMonth,25),{exact:true}).length>0);
 await nav('Dashboard');
 // Read-only users can inspect details while financial changes remain disabled.
 cleanup();mounted=render(React.createElement(Workspace,{...props,readOnly:true}));
 await waitFor(()=>assert.ok(screen.getByRole('button',{name:'Close month',exact:true})));assert.equal((screen.getByRole('button',{name:'Close month',exact:true}) as HTMLButtonElement).disabled,true);
 await user.click((await screen.findAllByRole('button',{name:'View details for First purchase',exact:true}))[0]);d=within(screen.getByRole('dialog'));
 assert.equal((d.getByRole('button',{name:'Edit First purchase',exact:true}) as HTMLButtonElement).disabled,true);
 assert.equal((d.getByRole('button',{name:'Delete First purchase',exact:true}) as HTMLButtonElement).disabled,true);
 assert.equal(screen.queryByRole('region',{name:'Make this dashboard yours'}),null);assert.equal(screen.queryByRole('button',{name:'Change payday',exact:true}),null);await user.keyboard('{Escape}');
 await nav('Settings');assert.equal((screen.getByLabelText('My month starts on') as HTMLSelectElement).disabled,true);
 // Google authentication stays visibly unavailable on both entry points.
 cleanup();const AuthScreen=require('../components/auth-screen').default;
 for(const initialMode of ['login','signup']){
  render(React.createElement(AuthScreen,{initialMode,onDemo:()=>{}}));
  const google=screen.getByRole('button',{name:'Continue with Google — Coming soon',exact:true}) as HTMLButtonElement;
  assert.equal(google.disabled,true);await user.click(google);assert.equal(screen.queryByRole('alert'),null);
  cleanup();
 }
 }finally{if(originalPdfSave===undefined)delete pdfApi.save;else pdfApi.save=originalPdfSave;cleanup();dom.window.close();}
});
