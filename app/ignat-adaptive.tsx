"use client";

import {useEffect,useMemo,useRef,useState} from "react";
import {Activity,CalendarClock,CalendarDays,Check,ChevronLeft,ChevronRight,CircleAlert,CircleCheck,Clock3,FileDown,Flag,LockKeyhole,MessageSquare,Quote,RefreshCw,RotateCcw,SlidersHorizontal,Sparkles,Target} from "lucide-react";
import {actualLabel,addDays,formatDay,minutesLabel,monday,studyPlan,trackNames,weekLabel,videoLoad} from "../lib/ignat-core";
import {AuthorQuote} from "./ignat-assistant";
import {durationEvidence,plannerDefaults,previewReplan,routeSummary,weeklyReport,type Projection,type ReplanPreview} from "../lib/ignat-planner";
import {type PlannerSettings, type PlanMove} from "../lib/ignat-planner-types";
import {downloadFile, Empty, IconButton, SectionTitle, Select, SubjectIcon, type Shared} from "./ignat-ui";

const presets = [
  {id:"light",title:"48 часов",dailyMinutes:540,weeklyMinutes:2880,subtitle:"До 9 ч · 48 ч/нед."},
  {id:"steady",title:"50 часов",dailyMinutes:540,weeklyMinutes:3000,subtitle:"До 9 ч · 50 ч/нед."},
  {id:"flex",title:"52 часа",dailyMinutes:540,weeklyMinutes:3120,subtitle:"До 9 ч · 52 ч/нед."},
] as const;
const phaseTitles={theory:"Теория и закрепление",final:"«Щелчок» и финальная практика"} as const;
const dateText=(d:string|null)=>d?formatDay(d,{day:"numeric",month:"long",...(d.slice(0,4)!=="2027"?{year:"numeric"}:{})}):"Не рассчитано";
const range=(a:string,b:string)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)+1;
function requiredRhythm(projection:Projection,from:string){
  if(!projection.remainingMinutes)return 0;
  const days=range(from,projection.deadline);
  return days>0?Math.ceil(projection.remainingMinutes*7/days):null;
}
function statusText(p:Projection){
  if(!p.count)return "Этап закрыт";
  if(p.unplaced||!p.estimatedEnd)return "Есть неразмещённые блоки";
  return p.lateDays?("Позже срока на "+p.lateDays+" дн."):p.bufferDays===0?"В срок · без запаса":("Запас "+p.bufferDays+" дн.");
}
function tone(p:Projection){return p.unplaced||!p.estimatedEnd||!!p.lateDays?"warn":p.bufferDays===0&&p.count?"neutral":"good"}
function PhaseProjection({p,start,compact=false}:{p:Projection;start:string;compact?:boolean}){
  const rhythm=requiredRhythm(p,start);
  return <article className={"panel projection-card "+tone(p)}>
    <div className="projection-heading"><span className="phase-number">{p.phase==="theory"?"01":"02"}</span><div><h3>{phaseTitles[p.phase]}</h3><p>Рубеж · {formatDay(p.deadline)}</p></div></div>
    <div className="projection-value"><small>{p.count?"Расчётное завершение":"Оставшиеся занятия"}</small><strong>{p.count?dateText(p.estimatedEnd):"Готово"}</strong><span className={"forecast-pill "+tone(p)}>{tone(p)==="good"?<CircleCheck size={15}/>:tone(p)==="warn"?<CircleAlert size={15}/>:<Clock3 size={15}/>} {statusText(p)}</span></div>
    {!compact&&<><div className="projection-breakdown"><div><span>Именованные блоки</span><b>{minutesLabel(p.namedMinutes)}</b></div><div><span>Прогнозные окна</span><b>{minutesLabel(p.reservedMinutes)}</b></div><div className="projection-total"><span>Осталось по плану</span><b>{minutesLabel(p.remainingMinutes)}</b></div><div><span>Нужный средний темп</span><b>{rhythm===null?"Срок прошёл":minutesLabel(rhythm)+" / нед."}</b></div></div><div className="reserve-meter" role="img" aria-label={"Резерв: "+minutesLabel(p.reservedMinutes)+" из "+minutesLabel(p.remainingMinutes)}><i style={{width:(p.remainingMinutes?p.namedMinutes/p.remainingMinutes*100:0)+"%"}}/><b style={{width:(p.remainingMinutes?p.reservedMinutes/p.remainingMinutes*100:0)+"%"}}/></div><p className="quiet">Основа + резерв. Дополнительные записи по необходимости не входят в прогноз и не занимают даты.</p></>}
  </article>
}
function ForecastPair({preview,compact=false}:{preview:ReplanPreview;compact?:boolean}){
  const finalStart=[preview.settings.start,addDays(studyPlan.theoryEnd,1)].sort().at(-1)!;
  return <><div className="projection-grid"><PhaseProjection p={preview.theory} start={preview.settings.start} compact={compact}/><PhaseProjection p={preview.final} start={finalStart} compact={compact}/></div>
    <section className="panel padded subject-forecast"><SectionTitle title="Прогноз по предметам" sub="С учётом ДЗ и ещё не опубликованных записей. Формат резервов — предположение."/>
      <div className="table-scroll"><table className="change-table"><thead><tr><th>Предмет</th><th>Новая теория</th><th>Основная программа</th><th>«Щелчок»</th></tr></thead><tbody>{(["math","physics"] as const).map(subject=>{const r=preview.subjects[subject];return <tr key={subject}><th scope="row">{trackNames[subject]}</th><td>{dateText(r.newTheoryEnd)}</td><td><b>{dateText(r.coreEnd)}</b>{r.forecastCount>0&&<small className="quiet" style={{display:"block"}}>{r.forecastCount} окон ({r.forecastPracticeCount} — предп. практика)</small>}</td><td>{r.clickCount?dateText(r.clickEnd):"Закрыто"}{r.clickCount>0&&<small className="quiet" style={{display:"block"}}>{r.clickCount} окон</small>}</td></tr>})}</tbody></table></div>
      <p className="quiet">Если неизвестная запись окажется новой теорией, поменяй формат при заполнении окна и пересчитай. Даты «Щелчка» не являются официальной программой.</p>
    </section></>
}
export function QuoteCard({day}:{day:string}){
  return <AuthorQuote day={day}/>
}
export function RouteQuick({shared,navigate}:{shared:Shared;navigate:(view:"planner"|"knowledge")=>void}){
  const route=useMemo(()=>routeSummary(shared.state,shared.today,shared.items),[shared.state,shared.today,shared.items]);
  const overdue=route.theory.past+route.final.past;
  const late=route.theory.late+route.final.late;
  const tight=route.theory.last===route.theory.deadline||route.final.last===route.final.deadline;
  return <section className="panel route-quick"><div className="small-head"><span className="card-icon"><Flag size={18}/></span><h2>Рубежи подготовки</h2></div><div className="route-quick-status"><span className={"forecast-pill "+(late||overdue?"warn":tight?"neutral":"good")}>{late||overdue?<CircleAlert size={15}/>:tight?<Clock3 size={15}/>:<CircleCheck size={15}/>} {late?"Есть переносы за срок":overdue?"Есть незакрытые даты":tight?"В срок · без запаса":"По текущему календарю в срок"}</span></div><div className="route-quick-line"><span>Теория · до {formatDay(studyPlan.theoryEnd)}</span><strong>{route.theory.last?formatDay(route.theory.last):"Закрыто"}</strong></div><div className="route-quick-line"><span>Финал · до {formatDay(studyPlan.finish)}</span><strong>{route.final.last?formatDay(route.final.last):"Закрыто"}</strong></div><button className="button subtle stretch" onClick={()=>navigate("planner")}><CalendarClock size={17}/> Пересчитать график</button><button className="text-button stretch" onClick={()=>navigate("knowledge")}>Моя карта знаний</button></section>
}
export function ForecastSummary({shared,onOpen}:{shared:Shared;onOpen?:()=>void}){
  const scenario=useMemo(()=>previewReplan(shared.state,shared.today,plannerDefaults(shared.state,shared.today)),[shared.state,shared.today]);
  return <section className="work-stack forecast-section"><SectionTitle title="Прогноз сроков" sub={"Сценарий: до "+minutesLabel(scenario.settings.dailyMinutes)+" в день и "+minutesLabel(scenario.settings.weeklyMinutes)+" в неделю."}>{onOpen&&<button className="button subtle" onClick={onOpen}><CalendarClock size={17}/> Пересчёт плана</button>}</SectionTitle><ForecastPair preview={scenario} compact/><p className="quiet forecast-caption">Расчёт делается по оставшимся занятиям и условным длительностям резервов. Это сценарий, не обещание результата и не прогноз баллов.{scenario.issues.length?" Есть блоки, которые требуют согласования.":""}</p></section>
}
function ScenarioComparison({shared,start,includePastOptional,onPreset}:{shared:Shared;start:string;includePastOptional:boolean;onPreset:(daily:number,weekly:number)=>void}){
  const scenarios=useMemo(()=>presets.flatMap(p=>{
    try{return [{preset:p,result:previewReplan(shared.state,shared.today,{start,dailyMinutes:p.dailyMinutes,weeklyMinutes:p.weeklyMinutes,includePastOptional})}]}catch{return []}
  }),[shared.state,shared.today,start,includePastOptional]);
  return <section className="panel padded scenario-panel"><SectionTitle title="Сравнить сценарии" sub="Каждый вариант сохраняет выходные, порядок тем и даты доступности. Пересчёт не сдвигает занятия раньше текущего плана."/><div className="scenario-grid">{scenarios.map(({preset,result})=><article className={"scenario-card "+(preset.id==="steady"?"recommended":"")} key={preset.id}><div className="scenario-title"><h3>{preset.title}</h3>{preset.id==="steady"&&<span className="pill positive">Базовый темп</span>}</div><p className="quiet">{preset.subtitle}</p><div className="scenario-dates"><div><small>Теория</small><b>{result.theory.count?dateText(result.theory.estimatedEnd):"Готово"}</b></div><div><small>Финальный этап</small><b>{result.final.count?dateText(result.final.estimatedEnd):"Готово"}</b></div></div><span className={"forecast-pill "+(result.issues.length||result.theory.lateDays||result.final.lateDays?"warn":"good")}>{result.issues.length?"Есть ограничения":result.theory.lateDays||result.final.lateDays?"Риск срока":"В пределах сроков"}</span><button className="button subtle stretch" onClick={()=>onPreset(preset.dailyMinutes,preset.weeklyMinutes)}>Выбрать</button></article>)}</div><p className="quiet">11 часов — потолок, а не ежедневная цель. Расчёт учитывает гибкий облегчённый день и каникулы.</p></section>
}
const rowKinds:Record<string,string>={webinar:"Вебинар",homework:"ДЗ",practice:"Практикум",reserve:"Резерв", "reserve-homework":"ДЗ к резерву"};
function ChangesTable({preview}:{preview:ReplanPreview}){
  const [filter,setFilter]=useState("all"),[query,setQuery]=useState(""),[count,setCount]=useState(20);
  const filtered=preview.changes.filter(c=>(filter==="all"||c.priority===filter)&&(c.title+" "+c.id).toLowerCase().includes(query.trim().toLowerCase()));
  const csv=()=>{
    const field=(v:string)=>'"'+(/^[=+@\-\t\r]/.test(v)?"'"+v:v).replaceAll('"','""')+'"';
    const rows=[["ID","Блок","Предмет","Приоритет","Старая дата","Новая дата","Минуты"],...preview.changes.map(c=>[c.id,c.title,trackNames[c.subject as keyof typeof trackNames]??c.subject,c.priority,c.from,c.to,String(c.minutes)])];
    downloadFile("ignat-replan-"+preview.today+".csv","\uFEFF"+rows.map(r=>r.map(field).join(";")).join("\r\n"),"text/csv;charset=utf-8")
  };
  return <section className="panel padded"><SectionTitle title="Что изменится" sub="Все изменения доступны до подтверждения: ни один блок не исчезнет."><button className="button subtle" onClick={csv}><FileDown size={17}/> CSV</button></SectionTitle>
    <div className="toolbar-spread change-filters"><label className="search-field"><input value={query} type="search" aria-label="Поиск в переносах" placeholder="Название или ID" onChange={e=>{setQuery(e.target.value);setCount(20)}}/></label><Select label="Приоритет переноса" value={filter} change={v=>{setFilter(v);setCount(20)}}><option value="all">Все: {preview.changes.length}</option><option value="required">Основное: {preview.changes.filter(c=>c.priority==="required").length}</option><option value="reserved">Резерв: {preview.changes.filter(c=>c.priority==="reserved").length}</option><option value="optional">Доп.: {preview.changes.filter(c=>c.priority==="optional").length}</option></Select></div>
    <div className="table-scroll" role="region" aria-label="Предлагаемые переносы" tabIndex={0}><table className="change-table"><thead><tr><th scope="col">Занятие</th><th scope="col">Было</th><th scope="col">Станет</th></tr></thead><tbody>{filtered.slice(0,count).map(c=><tr key={c.id}><td><div className="change-title"><SubjectIcon subject={c.subject as keyof typeof trackNames} size={15}/><div><small>{rowKinds[c.kind]??c.kind} · {c.priority==="required"?"Основное":c.priority==="reserved"?"Резерв":"Дополнительно"}</small><strong>{c.title}</strong><span className="quiet">{minutesLabel(c.minutes)}</span></div></div></td><td>{formatDay(c.from,{day:"numeric",month:"short",year:"numeric"})}</td><td><b>{formatDay(c.to,{day:"numeric",month:"short",year:"numeric"})}</b></td></tr>)}</tbody></table></div>
    {!filtered.length&&<p className="quiet small-pad">Нет переносов по выбранному фильтру.</p>}{filtered.length>count&&<button className="button subtle more" onClick={()=>setCount(n=>n+30)}>Показать ещё · {filtered.length-count}</button>}
  </section>
}
function WeekComparison({preview}:{preview:ReplanPreview}){
  const max=Math.max(1,...preview.weeks.flatMap(w=>[w.before,w.after]));
  return <details className="panel disclosure week-compare"><summary><Activity size={19}/> Нагрузка всех недель до и после</summary><div className="table-scroll disclosure-body"><table className="change-table week-comparison-table"><thead><tr><th>Неделя</th><th>Было</th><th>Будет</th><th>Основное + резерв</th><th>Переносы</th></tr></thead><tbody>{preview.weeks.map(w=><tr key={w.start}><td><strong>{weekLabel(w.start,false)}</strong></td><td><span>{minutesLabel(w.before)}</span><div className="compare-meter"><i style={{width:w.before/max*100+"%"}}/></div></td><td><b>{minutesLabel(w.after)}</b><div className="compare-meter after"><i style={{width:w.after/max*100+"%"}}/></div></td><td>{minutesLabel(w.required+w.reserved)}</td><td>{w.datesChanged}</td></tr>)}</tbody></table></div></details>
}
export function PlannerView({shared}:{shared:Shared}){
  const {state,today,revision,locked,save}=shared;
  const defaults=plannerDefaults(state,today);
  const [start,setStart]=useState(defaults.start);
  const [daily,setDaily]=useState(String(defaults.dailyMinutes/60));
  const [weekly,setWeekly]=useState(String(defaults.weeklyMinutes/60));
  const [includePastOptional,setIncludePastOptional]=useState(defaults.includePastOptional);
  const [draft,setDraft]=useState<{preview:ReplanPreview;revision:number}|null>(null);
  const [confirm,setConfirm]=useState(false);
  const [undoConfirm,setUndoConfirm]=useState(false);
  const [localError,setLocalError]=useState("");
  const startField=useRef<HTMLInputElement>(null);
  const dailyField=useRef<HTMLInputElement>(null);
  const weeklyField=useRef<HTMLInputElement>(null);
  const optionalField=useRef<HTMLInputElement>(null);
  const previewRef=useRef<HTMLElement>(null);
  useEffect(()=>{if(draft)previewRef.current?.scrollIntoView({behavior:"smooth",block:"start"})},[draft]);
  const route=useMemo(()=>routeSummary(state,today,shared.items),[state,today,shared.items]);
  const overloadDays=useMemo(()=>[...new Set(shared.items.filter(i=>i.day>=today).map(i=>i.day))].filter(d=>videoLoad(shared.items.filter(i=>i.day===d)).overloaded).length,[shared.items,today]);
  const futureMax=addDays(defaults.start,90);
  const invalidate=()=>{setDraft(null);setConfirm(false);setLocalError("")};
  const chosen:PlannerSettings={start,dailyMinutes:Math.round(Number(daily)*60),weeklyMinutes:Math.round(Number(weekly)*60),includePastOptional};
  const live=useMemo(()=>{
    try{return previewReplan(state,today,chosen)}catch{return null}
  },[state,today,start,daily,weekly,includePastOptional]);
  const stale=!!draft&&draft.revision!==revision;
  const preview=draft?.preview;
  const late=preview&&(!!preview.theory.lateDays||!!preview.final.lateDays);
  function calculate(){
    try{
      const values={start:startField.current?.value??start,dailyMinutes:Math.round(Number(dailyField.current?.value??daily)*60),weeklyMinutes:Math.round(Number(weeklyField.current?.value??weekly)*60),includePastOptional:optionalField.current?.checked??includePastOptional};
      const p=previewReplan(state,today,values);setStart(values.start);setDaily(String(values.dailyMinutes/60));setWeekly(String(values.weeklyMinutes/60));setIncludePastOptional(values.includePastOptional);
      setDraft({preview:p,revision});setConfirm(false);setLocalError("")
    }
    catch(e){setLocalError(e instanceof Error?"Проверь дату и выбранные пределы.":"Не получилось рассчитать график.")}
  }
  async function apply(){
    if(!draft||stale||draft.preview.issues.length||state.timer)return;
    if(await save({type:"replan",settings:draft.preview.settings,expectedRevision:draft.revision,signature:draft.preview.signature})){setDraft(null);setConfirm(false);setLocalError("")}
  }
  return <div className="work-stack planner-page">
    <div className="panel planner-hero"><div><span className="hero-label"><Sparkles size={17}/> АДАПТИВНЫЙ РЕЖИМ</span><h2>Пересобери маршрут, не теряя прогресс.</h2><p>Если планы изменились, «Игнат» найдёт новые даты для оставшихся занятий. Не тронет выполненные блоки, не разделит вебинары и сохранит ДЗ, резервы и зависимости.</p></div><div className="planner-hero-number"><small>Незакрыто до сегодня</small><strong>{route.theory.past+route.final.past}</strong><span>обязательных блоков</span></div></div>
    <div className="panel padded planner-config"><SectionTitle title="Сценарий пересчёта" sub="Выбери, с какого дня продолжить и сколько времени реально выделять."/><div className="planner-fields">
      <label>Возобновить подготовку<input ref={startField} type="date" min={defaults.start} max={futureMax} value={start} onInput={e=>{setStart(e.currentTarget.value);invalidate()}} onChange={e=>{setStart(e.currentTarget.value);invalidate()}}/></label>
      <label>Рабочий предел, ч/день<input ref={dailyField} type="number" min={4} max={11} step={0.5} value={daily} onChange={e=>{setDaily(e.target.value);invalidate()}}/></label>
      <label>Рабочий предел, ч/нед.<input ref={weeklyField} type="number" min={20} max={70} step={0.5} value={weekly} onChange={e=>{setWeekly(e.target.value);invalidate()}}/></label>
      </div><div className="planner-pills"><span className="pill"><LockKeyhole size={14}/> ≤ 2 теории + 1 практика</span><span className="pill"><LockKeyhole size={14}/> ≤ 1 теория на предмет</span><span className="pill"><LockKeyhole size={14}/> Гибкий облегчённый день</span><span className="pill"><LockKeyhole size={14}/> 27.12–08.01 ≤ 6 ч</span><span className="pill"><LockKeyhole size={14}/> 31.12 и 01.01 — отдых</span></div>
      {overloadDays>0&&<p className="planner-warning"><CircleAlert size={18}/> В текущем календаре {overloadDays} дней с перегрузом по вебинарам. Пересчёт разрешает третьим только один вебинар-практикум после двух теорий разных предметов. При двух теориях вместо него можно самостоятельную нарешку.</p>}
      <label className="check-label"><input ref={optionalField} type="checkbox" checked={includePastOptional} onChange={e=>{setIncludePastOptional(e.target.checked);invalidate()}}/><span>Вернуть в график также пропущенную необязательную практику <small>По умолчанию старые дополнительные блоки не являются долгом.</small></span></label>
      <div className="toolbar-spread"><span className="quiet">Смены ПВЗ 2/2 сохранены. ДЗ не считается отдельным вебинаром. 11 ч — потолок, не цель.</span><button className="button primary" disabled={locked||!live} onClick={calculate}><RefreshCw size={17}/> Рассчитать переносы</button></div>{localError&&<p role="alert" className="notice">{localError}</p>}
    </div>
    {live&&<><SectionTitle title="Прогноз при выбранной нагрузке" sub="Расчёт по именованным занятиям и резервам. Не является гарантией доступности записей."/><ForecastPair preview={live}/></>}
    {start>=defaults.start&&start<=futureMax&&<ScenarioComparison shared={shared} start={start} includePastOptional={includePastOptional} onPreset={(d,w)=>{setDaily(String(d/60));setWeekly(String(w/60));invalidate()}}/>}
    {preview&&<section ref={previewRef} className="work-stack adaptive-preview"><div className="panel padded preview-summary"><SectionTitle title="Предварительный просмотр" sub="Даты ещё не изменены. Проверь новый маршрут."/><div className="metrics-grid plan-metrics">
      <div className="panel metric"><span><CalendarClock size={16}/> Переносы</span><strong>{preview.changes.length}</strong><small>{preview.changes.filter(c=>c.priority==="required").length} обязательных, {preview.changes.filter(c=>c.priority==="reserved").length} резервных</small></div>
      <div className="panel metric"><span><Clock3 size={16}/> Пик дня после</span><strong>{minutesLabel(preview.peak)}</strong><small>До: {minutesLabel(preview.beforePeak)}</small></div>
      <div className="panel metric"><span><Activity size={16}/> Пик недели после</span><strong>{minutesLabel(preview.weekPeak)}</strong><small>До: {minutesLabel(preview.beforeWeekPeak)}</small></div></div>
      <div className="preview-result"><b>{preview.beforeBacklog} незакрытых до старта · {preview.remainingBacklog} останется без размещения</b><p>Сохранены все {shared.items.length} календарных позиций, включая выполненные, резервы и необязательные.</p></div>
      {preview.warnings.map(w=><p className="planner-warning" key={w}><CircleAlert size={18}/>{w}</p>)}
      {preview.issues.length>0&&<div className="notice preview-issues" role="alert"><strong>Нельзя применить: {preview.issues.length} несогласованных блоков.</strong><ul>{preview.issues.slice(0,8).map(i=><li key={i.id}><b>{i.id}</b> · {i.reason}</li>)}</ul>{preview.issues.length>8&&<p>И ещё {preview.issues.length-8}. Попробуй другой рабочий предел или уточни зависимости.</p>}</div>}
      {stale&&<p className="notice">Данные изменились на сайте или в другом устройстве. Рассчитай заново.</p>}
      {state.timer&&<p className="notice">Таймер ещё активен. Сохрани его время перед применением.</p>}
      {!preview.issues.length&&!stale&&(!state.timer)&&<>{confirm?<div className="confirm-plan"><div><strong>Подтвердить изменения?</strong><p>{preview.changes.length?("Будет изменено "+preview.changes.length+" дат. "):"Будут сохранены только настройки прогноза. "}{late?"Часть обязательной подготовки выйдет за твой целевой срок. ":""}Отметки, заметки и время останутся на месте.</p></div><div className="detail-actions"><button className="button primary" disabled={locked} onClick={()=>void apply()}><Check size={17}/> Да, применить</button><button className="button subtle" onClick={()=>setConfirm(false)}>Отмена</button></div></div>:<button className="button primary" disabled={locked} onClick={()=>setConfirm(true)}><Check size={17}/>{preview.changes.length?"Применить новый график":"Сохранить настройки прогноза"}</button>}</>}
    </div>{preview.changes.length>0&&<ChangesTable key={preview.signature} preview={preview}/>}<WeekComparison preview={preview}/></section>}
    {state.replanUndo&&<section className="panel padded undo-plan"><div><h2>Последний применённый пересчёт</h2><p>{formatDay(state.replanUndo.day)} · {state.replanUndo.changes.length} изменённых дат. Отмена доступна только пока это не затрёт более новые даты или отметки.</p></div>{undoConfirm?<div className="detail-actions"><button className="button subtle danger-text" disabled={locked||!!state.timer} onClick={async()=>{if(await save({type:"undoReplan",id:state.replanUndo!.id,expectedRevision:revision}))setUndoConfirm(false)}}>Да, вернуть прежние даты</button><button className="button subtle" onClick={()=>setUndoConfirm(false)}>Оставить</button></div>:<button className="button subtle" disabled={locked||!!state.timer} onClick={()=>setUndoConfirm(true)}><RotateCcw size={17}/> Отменить пересчёт</button>}</section>}
    <DurationCheck shared={shared}/>
    <ChatIntegrationCard/>
  </div>
}
function DurationCheck({shared}:{shared:Shared}){
  const evidence=useMemo(()=>durationEvidence(shared.state,shared.items),[shared.state,shared.items]);
  const hard=Object.values(shared.state.lessonDifficulty??{}).filter(r=>r.level==="hard").length;
  return <details className="panel disclosure duration-check"><summary><Clock3 size={19}/> Сверка длительности и сложности <span className="pill">{hard} сложных</span></summary><div className="detail-stack disclosure-body"><p className="quiet">Когда по выполненным вебинарам и ДЗ накопятся привязанные сессии таймера, сравнивай фактическую запись времени с плановой оценкой. Если сессии были записаны не полностью, сравнение приблизительное. Изменяй оценку длительности только вручную.</p>{evidence.length?<div className="table-scroll"><table className="change-table"><thead><tr><th>Тип</th><th>Блоки</th><th>План</th><th>Записано</th></tr></thead><tbody>{evidence.map(r=><tr key={r.subject+r.kind}><td>{trackNames[r.subject]} · {r.kind==="webinar"?"вебинары":"ДЗ"}</td><td>{r.count}</td><td>{minutesLabel(r.planned)}</td><td>{minutesLabel(r.recorded)}{r.count>=3?" · "+Math.round(r.medianRatio*100)+"% оценки":""}</td></tr>)}</tbody></table></div>:<p className="hint">Пока нет выполненных блоков с привязанными сессиями. Начинай таймер непосредственно из карточки вебинара.</p>}</div></details>
}
export function ChatIntegrationCard(){
  return <section className="panel padded chat-integration"><div className="feature-top"><span className="card-icon"><MessageSquare size={23}/></span><div><h2>Игнат в ChatGPT</h2><p>Личное приложение Игнат связано с ChatGPT. В разделе «Помощник» можно подготовить запрос с контекстом расписания и продолжить в ChatGPT. Пересчёт требует отдельного подтверждения.</p></div></div><a className="button primary fit" href="#assistant"><MessageSquare size={17}/> Открыть помощника</a><div className="example-commands"><span>«Что у меня сегодня по плану?»</span><span>«Какие темы пора повторить?»</span><span>«Рассчитай график с понедельника»</span><span>«Запиши 90 минут по математике»</span></div><p className="quiet">Подключение выполняется в ChatGPT через личные плагины. Сайт и данные остаются привязаны к твоему аккаунту.</p><details className="install-tip"><summary>Игнат на рабочем столе телефона</summary><p>Открой адрес сайта в Chrome или другом поддерживающем браузере на Android и в меню выбери «Добавить на главный экран» / «Установить приложение», если этот пункт доступен. Иконка ведёт в онлайн-версию; вход выполняется через твой аккаунт ChatGPT. Личные данные не кэшируются для офлайн-работы.</p></details></section>
}
export function WeeklyOverview({shared,onPlanner,onJournal}:{shared:Shared;onPlanner?:()=>void;onJournal?:()=>void}){
  const current=monday(shared.today);
  const [start,setStart]=useState(current);
  const data=useMemo(()=>weeklyReport(shared.state,shared.today,start,shared.items),[shared.state,shared.today,start,shared.items]);
  return <section className="panel padded weekly-report"><SectionTitle title="Недельный итог" sub="Автоматическая сводка по данным трекера, без новых обязательных занятий."><div className="pager"><IconButton label="Предыдущая неделя отчёта" disabled={start<=monday(studyPlan.start)} onClick={()=>setStart(addDays(start,-7))}><ChevronLeft size={17}/></IconButton><strong>{weekLabel(start,false)}</strong><IconButton label="Следующая неделя отчёта" disabled={start>=current} onClick={()=>setStart(addDays(start,7))}><ChevronRight size={17}/></IconButton></div></SectionTitle><div className="weekly-metrics">
    <div><small>Блоки по календарю</small><strong>{data.done}/{data.total}</strong><progress value={data.done} max={data.total||1}/></div><div><small>Записанный факт</small><strong>{actualLabel(data.recorded)}</strong><p>План {minutesLabel(data.planned)}</p></div><div><small>Дней с учётом времени</small><strong>{data.activeDays}</strong><p>Отметок по дате выполнения: {data.doneByDate}</p></div><div><small>Пробники</small><strong>{data.mocks.length}</strong><p>Резервов ожидается: {data.reserves}</p></div></div><div className="weekly-next"><div><strong>На что обратить внимание</strong><p>{data.overdue?("Незакрытых по датам этой недели: "+data.overdue+"."): "Обязательные занятия прошедших дней этой недели закрыты."}{data.due?" В очереди повторений есть темы к проверке.":""}</p></div>{data.overdue>0&&onPlanner&&<button className="button subtle" onClick={onPlanner}>В пересчёт</button>}{data.due>0&&onJournal&&<button className="button subtle" onClick={onJournal}>В журнал</button>}</div></section>
}
