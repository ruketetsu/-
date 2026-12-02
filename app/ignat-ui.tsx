"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Activity, BookOpen, Bookmark, CalendarClock, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, FunctionSquare, ListChecks, LockKeyhole, Play, X } from "lucide-react";
import {
  addDays, actualLabel, dayActual, dateAt, dayLimit, dayLoad, formatDay, isActionable, minutesLabel, monday, shifted, studyPlan, studyProgress, sumSeconds, trackNames, transferAction, weekLabel, completionAction, videoLoad, videoMode,
  type AgendaItem, type MockResult, type PracticeSubject, type StudyAction, type Workspace,
} from "../lib/ignat-core";
import type { EditorType } from "./ignat-editors";

export type View = "today"|"calendar"|"planner"|"webinars"|"practice"|"time"|"journal"|"knowledge"|"plan"|"assistant";
export type Sheet = EditorType |
  {type:"lessonDetail";id:string;entryId?:string} | {type:"blockDetail";id:string} |
  {type:"move";id:string} | {type:"logTime";day:string;entryId?:string;id?:string} |
  {type:"startTimer";entryId?:string} | {type:"focus"} |
  {type:"ypt";day:string} | {type:"weak";entryId?:string;id?:string;knowledgeKey?:string;title?:string;note?:string;subject?:PracticeSubject} |
  {type:"mock";entryId?:string;id?:string;subject?:MockResult["subject"]} |
  {type:"custom";day:string;id?:string;title?:string;detail?:string;subject?:PracticeSubject;minutes?:number} | {type:"search"} | {type:"knowledgeDetail";id:string};
export type Save = (action:StudyAction)=>Promise<boolean>;
export type Open = (sheet:Sheet)=>void;
export type Shared = {state:Workspace;items:AgendaItem[];today:string;revision:number;locked:boolean;save:Save;open:Open;begin:(entry?:AgendaItem)=>void};
export const priorityNames={required:"Обязательно",optional:"Дополнительно",reserved:"Резерв"} as const;

export function subjectIcon(subject:PracticeSubject){return subject==="math"?FunctionSquare:subject==="physics"?Activity:subject==="russian"?BookOpen:ListChecks;}
export function SubjectIcon({subject,size=18}:{subject:PracticeSubject;size?:number}){
  const Icon=subjectIcon(subject);
  return <span className={"subject-icon "+subject}><Icon size={size} aria-hidden="true"/></span>;
}
export function entryTag(entry:AgendaItem){
  return entry.kind==="webinar" ? (entry.webinarPractice?"Вебинар-практикум":"Вебинар · теория") : entry.kind==="homework" ? "Домашнее задание" : entry.kind==="practice" ? (/пробник|пробного варианта/i.test(entry.title)?"Пробник / разбор":"Практикум") : entry.kind==="reserve-homework"?"Резерв ДЗ":videoMode(entry)==="practice"?"Прогноз · практика":"Прогноз · теория";
}
export function openItem(entry:AgendaItem,open:Open){
  if(entry.slotId)open({type:"reserve",id:entry.slotId});
  else if(entry.lessonId)open({type:"lessonDetail",id:entry.lessonId,entryId:entry.id});
  else open({type:"blockDetail",id:entry.id});
}
export function IconButton({label,children,onClick,disabled,className="",pressed}:{label:string;children:ReactNode;onClick:()=>void;disabled?:boolean;className?:string;pressed?:boolean}){
  return <button type="button" className={"icon-button "+className} title={label} aria-label={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>{children}</button>;
}
export function Select({label,value,change,children}:{label:string;value:string;change:(value:string)=>void;children:ReactNode}){
  return <label className="select-wrap"><span className="sr-only">{label}</span><select aria-label={label} value={value} onChange={e=>change(e.target.value)}>{children}</select><ChevronDown size={16} aria-hidden="true"/></label>;
}
export function SubjectOptions({mixed=true}:{mixed?:boolean}){
  return <>{Object.entries(trackNames).filter(([s])=>mixed||s!=="mixed").map(([s,name])=><option value={s} key={s}>{name}</option>)}</>;
}
export function SectionTitle({title,sub,children}:{title:string;sub?:string;children?:ReactNode}){
  return <div className="section-title"><div><h2>{title}</h2>{sub&&<p>{sub}</p>}</div>{children}</div>;
}
export function Empty({icon:Icon=CalendarDays,title,text,children}:{icon?:typeof CalendarDays;title:string;text?:string;children?:ReactNode}){
  return <div className="empty"><span className="empty-icon"><Icon size={23}/></span><strong>{title}</strong>{text&&<p>{text}</p>}{children}</div>;
}
export function SheetDialog({title,close,children,wide=false}:{title:string;close:()=>void;children:ReactNode;wide?:boolean}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{ref.current?.showModal()},[]);
  return <dialog ref={ref} className={"sheet"+(wide?" wide":"")} aria-labelledby="dialog-title" onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <div className="sheet-inner"><header className="sheet-head"><h2 id="dialog-title">{title}</h2><IconButton label="Закрыть" onClick={close}><X size={21}/></IconButton></header><div className="sheet-body">{children}</div></div>
  </dialog>;
}
export type DateNav={day:string;today:string;maxDay:string;choose:(day:string)=>void};
export const plannedRest=(day:string,entries:AgendaItem[])=>!entries.some(i=>i.day===day&&!i.skipped);
export const matchesSubject=(entry:AgendaItem,filter:string)=>filter==="all"||entry.subject===filter||entry.subject==="mixed"&&(filter==="math"||filter==="physics");
export function DateToolbar({day,today,maxDay,choose}:DateNav){
  return <div className="date-nav">
    <div className="pager"><IconButton label="Предыдущий день" disabled={day<=studyPlan.start} onClick={()=>choose(addDays(day,-1))}><ChevronLeft size={19}/></IconButton>
      <label className="date-field"><input aria-label="Выбрать день" type="date" value={day} min={studyPlan.start} max={maxDay} onInput={e=>choose(e.currentTarget.value)} onChange={e=>choose(e.currentTarget.value)}/></label>
      <IconButton label="Следующий день" disabled={day>=maxDay} onClick={()=>choose(addDays(day,1))}><ChevronRight size={19}/></IconButton>
    </div>
    {day!==today&&<button className="button subtle" onClick={()=>choose(today)}>Сегодня</button>}
  </div>;
}
export function WeekToolbar({start,day,today,maxDay,choose}:DateNav&{start:string}){
  return <div className="date-nav week-nav"><div className="pager"><IconButton label="Предыдущая неделя" disabled={start<=monday(studyPlan.start)} onClick={()=>choose(addDays(start,-7))}><ChevronLeft size={19}/></IconButton><strong>{weekLabel(start,false)}</strong><IconButton label="Следующая неделя" disabled={addDays(start,7)>maxDay} onClick={()=>choose(addDays(start,7))}><ChevronRight size={19}/></IconButton></div>
    <label className="date-field"><input aria-label="Перейти к дате" type="date" value={day} min={studyPlan.start} max={maxDay} onInput={e=>choose(e.currentTarget.value)} onChange={e=>choose(e.currentTarget.value)}/></label>
    {monday(today)!==start&&<button className="button subtle" onClick={()=>choose(today)}>Текущая неделя</button>}
  </div>;
}
export function WeekStrip({start,day,today,maxDay,choose,items}:DateNav&{start:string;items:AgendaItem[]}){
  return <><div className="week-strip" aria-label="Дни недели, всё запланированное время">
    {Array.from({length:7},(_,i)=>addDays(start,i)).map(date=>{
      const entries=items.filter(i=>i.day===date);
      const load=dayLoad(entries);
      const p=studyProgress(entries);
      const rest=plannedRest(date,entries);
      const finished=p.total>0&&p.total===p.done;
      return <button className={"date-tile"+(day===date?" selected":"")+(rest?" rest":"")} key={date} aria-current={date===day?"date":undefined} aria-label={formatDay(date,{weekday:"long",day:"numeric",month:"long"})+(date===today?", сегодня":"")+(rest?", отдых":", всего "+minutesLabel(load.total)+", основное "+minutesLabel(load.required))} disabled={date<studyPlan.start||date>maxDay} onClick={()=>choose(date)}>
        <small>{formatDay(date,{weekday:"short"})}{date===today&&<i className="today-dot"/>}</small>
        <b>{Number(date.slice(-2))}{finished&&<Check size={13}/>}</b>
        <span>{rest?"Отдых":Math.floor(load.total/60)+":"+String(load.total%60).padStart(2,"0")}</span>
        {p.total>0&&<div className="tile-meter"><i style={{width:(p.done/p.total*100)+"%"}}/></div>}
      </button>
    })}
  </div><p className="quiet week-strip-note">Время в днях включает основу, резерв и дополнительные блоки.</p></>;
}
export function LoadLabels({load}:{load:ReturnType<typeof dayLoad>}){
  return <div className="load-labels"><span><b>{minutesLabel(load.total)}</b> всего</span><span><b>{minutesLabel(load.required)}</b> основное</span>{load.reserved>0&&<span><b>{minutesLabel(load.reserved)}</b> резерв</span>}{load.optional>0&&<span><b>{minutesLabel(load.optional)}</b> дополнительно</span>}</div>;
}
export function DayBadge({day,entries}:{day:string;entries?:AgendaItem[]}){
  const rest=entries?plannedRest(day,entries):dayLimit(day)===0;
  return <span className={"day-badge"+(rest?" rest":"")}><CalendarDays size={15}/>{rest?(dayLimit(day)===0?"Выходной":"Свободный день")+(shifted(day)?" · ПВЗ":""):dayLimit(day)===360?"До 6 ч"+(shifted(day)?" · ПВЗ":""):entries&&dayLoad(entries).total<=360?"Облегчённый по плану"+(shifted(day)?" · ПВЗ":""):shifted(day)?"Смена 10:00–20:00":"Учебный день"}</span>;
}
export function AgendaRow({entry,shared,showDate=false,compact=false}:{entry:AgendaItem;shared:Shared;showDate?:boolean;compact?:boolean}){
  const {state,locked,save,open,begin}=shared;
  const note=state.notes?.[entry.id]??(entry.lessonId?state.notes?.[entry.lessonId]:undefined);
  const canMark=!entry.slotId||(entry.kind==="reserve-homework"&&state.reserveOutcome?.[entry.slotId]==="practiced");
  const active=state.timer?.entryId===entry.id;
  const canMove=!!transferAction(entry,entry.day);
  const status=entry.skipped?"Подтверждённый повтор":entry.checked?"Готово":entry.blocked?"После предыдущего блока":active?"В работе":null;
  return <article className={"agenda-row"+(entry.checked?" is-done":"")+(entry.skipped?" is-skipped":"")+(active?" is-active":"")+(compact?" compact":"")}>
    <button className="row-open" onClick={()=>openItem(entry,open)}>
      <SubjectIcon subject={entry.subject}/>
      <span className="row-copy">
        <span className="row-meta"><span>{entryTag(entry)}</span><span className={"subject-text "+entry.subject}>{trackNames[entry.subject]}</span>{entry.lessonId&&<span className="code">{entry.lessonId}</span>}{state.bookmarks?.[entry.lessonId??""]&&<Bookmark size={12} fill="currentColor"/>}{entry.lessonId&&state.lessonDifficulty?.[entry.lessonId]?.level==="hard"&&<span className="difficulty-tag">Сложно</span>}</span>
        <strong>{entry.title}</strong>
        <span className="row-bottom"><Clock3 size={13}/> {minutesLabel(entry.minutes)}{showDate&&" · "+formatDay(entry.day)}{entry.priority==="optional"&&" · по желанию"}{note&&" · заметка"}{status&&<span className={"row-status"+(entry.blocked&&!entry.checked?" blocked":"")}>{status}</span>}</span>
      </span>
    </button>
    <div className="row-actions">
      {!compact&&(active||isActionable(entry))&&<IconButton className="row-secondary play-action" label={active?"Открыть текущий таймер":"Запустить таймер: "+entry.title} disabled={locked} onClick={()=>begin(entry)}><Play size={16}/></IconButton>}
      {!compact&&canMove&&<IconButton className="row-secondary" label={"Перенести: "+entry.title} disabled={locked} onClick={()=>open({type:"move",id:entry.id})}><CalendarClock size={17}/></IconButton>}
      {canMark&&!entry.skipped?<button className="check-button" role="checkbox" aria-checked={entry.checked} aria-label={(entry.checked?"Снять отметку: ":"Готово: ")+entryTag(entry)+" · "+entry.title} title={entry.blocked&&!entry.checked?"Сначала заверши предыдущий блок":entry.checked?"Снять отметку":"Отметить выполнение"} disabled={locked||!!entry.blocked&&!entry.checked} onClick={()=>{
        if(entry.kind==="webinar"&&entry.checked&&entry.lessonId&&state.marks[entry.lessonId]?.homework&&!window.confirm("Снять отметку просмотра? Отметка ДЗ тоже будет снята."))return;
        void save(completionAction(entry,!entry.checked));
      }}>{entry.checked?<Check size={19}/>:entry.blocked?<LockKeyhole size={15}/>:null}</button>:<IconButton label={"Открыть "+entry.title} onClick={()=>openItem(entry,open)}><ChevronRight size={18}/></IconButton>}
    </div>
  </article>;
}
export function DayBlocks({entries,day,shared,filter="all"}:{entries:AgendaItem[];day:string;shared:Shared;filter?:string}){
  const rows=entries.filter(i=>matchesSubject(i,filter));
  const mandatory=rows.filter(i=>i.priority==="required"&&!i.checked&&!i.skipped);
  const reserve=rows.filter(i=>i.priority==="reserved"&&!i.checked&&!i.skipped);
  const optional=rows.filter(i=>i.priority==="optional"&&!i.checked&&!i.skipped);
  const done=rows.filter(i=>i.checked||i.skipped);
  if(!rows.length)return <div className="panel"><Empty title={plannedRest(day,entries)?"Свободный день по плану":"Нет блоков по этому фильтру"} text={plannedRest(day,entries)?"На эту дату ничего не назначено.":"Выбери другой день или предмет."}/></div>;
  const grouped=[{title:"Резерв под новые занятия",rows:reserve},{title:"Дополнительная практика",rows:optional},{title:"Завершённые и пропущенные",rows:done}];
  const cognitive=videoLoad(entries);
  return <div className="day-groups">
    {cognitive.overloaded?<div className="notice"><span>{cognitive.reason}. Рекомендуется пересчёт плана.</span></div>:cognitive.total>1&&<div className="quiet" style={{padding:"0 0.2rem"}}>Вебинары: {cognitive.theoryCount} теор. + {cognitive.practiceVideos} практ.{cognitive.independentPractice?(" · самостоятельная практика: "+cognitive.independentPractice):""}</div>}
    {mandatory.length>0?<section><SectionTitle title="Обязательные блоки"><span className="quiet">{mandatory.length} · {minutesLabel(dayLoad(mandatory).required)}</span></SectionTitle><div className="panel rows">{mandatory.map(entry=><AgendaRow key={entry.id} entry={entry} shared={shared}/>)}</div></section>:<div className="panel clear-day"><span className="empty-icon"><Check size={20}/></span><div><strong>{rows.some(i=>i.priority==="required"&&!i.skipped)?"Основное закрыто":"Обязательных блоков нет"}</strong><p>Дополнительные занятия — по желанию.</p></div></div>}
    {grouped.filter(g=>g.rows.length).map(g=><details className="panel rows group" key={g.title}><summary><span>{g.title}</span><small>{g.rows.length} · {minutesLabel(dayLoad(g.rows).total)}</small><ChevronDown size={18}/></summary>{g.rows.map(entry=><AgendaRow key={entry.id} entry={entry} shared={shared}/>)}</details>)}
  </div>;
}
export function Ring({done,total}:{done:number;total:number}){
  const pct=total?Math.round(done/total*100):0;
  return <div className="ring" role="img" aria-label={total?pct+" процентов":"Обязательных блоков нет"} style={{"--pct":pct+"%"} as React.CSSProperties}><span>{total?<>{pct}<small>%</small></>:"—"}</span></div>;
}
export function WeekChart({state,items,start,today,choose}:{state:Workspace;items:AgendaItem[];start:string;today:string;choose?:(day:string)=>void}){
  const rows=Array.from({length:7},(_,i)=>addDays(start,i)).map(day=>{
    const planned=dayLoad(items.filter(i=>i.day===day)).required*60;
    const actual=sumSeconds(dayActual(state,day));
    return {day,planned,actual};
  });
  const max=Math.max(3600,...rows.flatMap(r=>[r.planned,r.actual]));
  return <div className="week-chart"><div className="chart-legend"><span><i className="legend-plan"/>План основы</span><span><i className="legend-fact"/>Факт</span></div>
    <div className="week-bars" aria-label="План и фактическое время по дням недели">{rows.map(r=>{
      const title=formatDay(r.day)+": обязательный план "+actualLabel(r.planned)+", факт "+actualLabel(r.actual);
      return <button type="button" key={r.day} className={"bar-day"+(r.day===today?" current":"")} title={title} aria-label={title} onClick={()=>choose?.(r.day)} disabled={!choose}><div className="bar-pair"><i className="plan-bar" style={{height:(r.planned/max*100)+"%"}}/><i className="fact-bar" style={{height:(r.actual/max*100)+"%"}}/></div><span>{formatDay(r.day,{weekday:"short"})}</span></button>
    })}</div>
    <div className="chart-totals"><div><small>План основы</small><b>{actualLabel(rows.reduce((n,r)=>n+r.planned,0))}</b></div><div><small>Записано</small><b>{actualLabel(rows.reduce((n,r)=>n+r.actual,0))}</b></div></div>
  </div>;
}
export function downloadFile(name:string,content:string,type:string){
  const url=URL.createObjectURL(new Blob([content],{type}));const link=document.createElement("a");link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function useNow(){
  const [now,setNow]=useState(0);
  useEffect(()=>{setNow(Date.now());const id=window.setInterval(()=>setNow(Date.now()),1000);return ()=>window.clearInterval(id)},[]);
  return now;
}
