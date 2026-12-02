"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Activity, BookOpen, CalendarClock, CalendarDays, Check, CircleAlert, CircleCheck, Clock3, FileDown, Flag, Focus, History, NotebookPen, Pause, Pencil, Play, Plus, RotateCcw, Square, Target, Timer, Trash2 } from "lucide-react";
import {
  actualLabel, addDays, allAgenda, allTopics, applyAction, mockTaskSchema, dateAt, dayActual, dayLimit, dayLoad, elapsedTimer, formatDay, getPractice, isActionable, lessonById, lessonMarks, minutesLabel, monday, pendingReviews, practiceSubjects, reviewQueue, studyPlan, studyProgress, sumSeconds, timerLabel, topicReady, trackNames, transferAction, type AgendaItem, type MockResult, type MockTaskScore, type PracticeSubject, type StudySession, type WeakTopic,
} from "../lib/ignat-core";
import { masteryQueue } from "../lib/ignat-knowledge";
import { PlanView } from "./ignat-plan";
import { ForecastSummary, WeeklyOverview, ChatIntegrationCard } from "./ignat-adaptive";
import { MockAnalysis, MockTaskInputs, MasteryQueue } from "./ignat-knowledge";
import { BackupPanel } from "./ignat-backup";
import { classifyKnowledge, knowledgeDefinitions } from "../lib/ignat-knowledge-data";
import { DateToolbar, Empty, IconButton, SectionTitle, Select, SubjectIcon, SubjectOptions, WeekChart, WeekToolbar, downloadFile, openItem, useNow, type DateNav, type Shared, type Sheet } from "./ignat-ui";

export function TimerReadout({timer,large=false}:{timer:NonNullable<Shared["state"]["timer"]>;large?:boolean}){
  const now=useNow();
  return <span className={"timer-readout"+(large?" large":"")}>{timerLabel(elapsedTimer(timer,now||timer.startedAt))}</span>;
}
export function TimerButtons({shared,full=false,close}:{shared:Shared;full?:boolean;close?:()=>void}){
  const {state,locked,save,items}=shared;
  const timer=state.timer;
  if(!timer)return null;
  const entry=items.find(i=>i.id===timer.entryId);
  const paused=timer.runningSince===null;
  async function stop(complete=false){if(await save({type:"timerControl",id:timer!.id,command:"stop",complete}))close?.()}
  return <div className={"timer-buttons"+(full?" full":"")}>
    <button className="button subtle" disabled={locked} onClick={()=>void save({type:"timerControl",id:timer.id,command:paused?"resume":"pause"})}>{paused?<Play size={17}/>:<Pause size={17}/>}<span>{paused?"Продолжить":"Пауза"}</span></button>
    <button className="button primary" disabled={locked} onClick={()=>void stop()}><Square size={15}/><span>Сохранить время</span></button>
    {full&&entry&&isActionable(entry)&&<button className="button primary complete-timer" disabled={locked} onClick={()=>void stop(true)}><Check size={18}/> Сохранить и завершить блок</button>}
    {full&&<button className="text-button danger-text" disabled={locked} onClick={async()=>{if(window.confirm("Остановить таймер без сохранения времени?")&&await save({type:"timerControl",id:timer.id,command:"cancel"}))close?.()}}>Сбросить сессию</button>}
  </div>;
}
export function TimerCard({shared}:{shared:Shared}){
  const {state,locked,open}=shared;
  return <section className="panel timer-card">
    <div className="small-head"><span className="card-icon"><Timer size={19}/></span><h2>Учебный таймер</h2>{state.timer&&<span className={"live-pill"+(state.timer.runningSince===null?" paused":"")}>{state.timer.runningSince===null?"Пауза":"В работе"}</span>}</div>
    {state.timer?<><p className="timer-title">{state.timer.title}</p><div className="timer-center"><TimerReadout timer={state.timer} large/></div><TimerButtons shared={shared}/><button className="text-button" onClick={()=>open({type:"focus"})}><Focus size={16}/> Режим фокуса</button></>:
      <><p className="quiet">Записывай реальное время, а не длительность записи курса.</p><button className="button primary stretch" disabled={locked} onClick={()=>open({type:"startTimer"})}><Play size={17}/> Свободное занятие</button></>}
  </section>;
}
export function ActiveDock({shared}:{shared:Shared}){
  const {state,locked,save,open}=shared;
  const t=state.timer;if(!t)return null;
  const paused=t.runningSince===null;
  return <div className="active-dock" role="region" aria-label="Активный учебный таймер">
    <button className="dock-main" onClick={()=>open({type:"focus"})}><span className="dock-dot"><Timer size={19}/></span><div><strong>{t.title}</strong><span>{paused?"На паузе":"Учебная сессия"} · открыть фокус</span></div><TimerReadout timer={t}/></button>
    <IconButton label={paused?"Продолжить таймер":"Пауза таймера"} disabled={locked} onClick={()=>void save({type:"timerControl",id:t.id,command:paused?"resume":"pause"})}>{paused?<Play size={19}/>:<Pause size={19}/>}</IconButton>
    <button className="button primary dock-save" disabled={locked} onClick={()=>open({type:"focus"})}><Square size={15}/><span>Завершить</span></button>
  </div>
}
export function FocusView({shared,close}:{shared:Shared;close:()=>void}){
  const timer=shared.state.timer;
  if(!timer)return <Empty icon={Timer} title="Нет активного занятия" text="Запусти новое занятие из плана дня." children={<button className="button primary" onClick={()=>shared.open({type:"startTimer"})}>Начать</button>}/>;
  return <div className="focus-view"><div className="focus-subject"><SubjectIcon subject={timer.subject} size={22}/><strong>{trackNames[timer.subject]}</strong><span className={"live-pill"+(timer.runningSince===null?" paused":"")}>{timer.runningSince===null?"Пауза":"Идёт занятие"}</span></div>
    <h3>{timer.title}</h3><div className="focus-clock"><TimerReadout timer={timer} large/></div>
    <TimerButtons shared={shared} full close={close}/>
    <p className="quiet center">Время сохранится на твоём аккаунте. Таймер продолжает идти, когда ты открываешь вебинар в другой вкладке. Отметка блока меняется только по твоей команде.</p>
  </div>;
}
export function StudyTimeView({shared,day,maxDay,choose}:{shared:Shared;day:string;maxDay:string;choose:(d:string)=>void}){
  const {state,items,today,locked,open,save}=shared;
  const start=monday(day), dates=Array.from({length:7},(_,i)=>addDays(start,i));
  const totals=dayActual(state,day);
  const actual=sumSeconds(totals), plan=dayLoad(items.filter(i=>i.day===day)).required;
  const week=dates.map(d=>dayActual(state,d));
  const weekActual=week.reduce((n,t)=>n+sumSeconds(t),0);
  const sessions=Object.values(state.sessions??{}).filter(s=>s.day===day||!!s.parts?.[day]).sort((a,b)=>b.id.localeCompare(a.id));
  const ypt=state.yptTotals?.[day];
  const logged=practiceSubjects.filter(s=>totals[s]>0);
  function exportCsv(){
    const rows=new Set([...Object.values(state.sessions??{}).flatMap(s=>s.parts?Object.keys(s.parts):[s.day]),...Object.keys(state.yptTotals??{})]);
    const csv=["Дата;Математика (мин);Физика (мин);Русский (мин);Смешанное (мин);Всего (мин)",...[...rows].sort().map(d=>{const t=dayActual(state,d);return [d,...practiceSubjects.map(s=>Math.round(t[s]/60*100)/100),Math.round(sumSeconds(t)/60*100)/100].join(";")})].join("\r\n");
    downloadFile("ignat-study-time.csv","\uFEFF"+csv,"text/csv;charset=utf-8");
  }
  return <div className="work-stack">
    <div className="toolbar-spread"><DateToolbar {...{day,today,maxDay,choose}}/><div className="button-group"><button className="button subtle" onClick={exportCsv}><FileDown size={17}/> CSV</button><button className="button primary" disabled={locked||day>today} onClick={()=>open({type:"logTime",day})}><Plus size={18}/> Записать время</button></div></div>
    <div className="metrics-grid">
      <div className="panel metric"><span><Clock3 size={16}/> Факт за день</span><strong>{actualLabel(actual)}</strong><small>{actual===0?"Нет записанного времени":"Сумма сохранённых записей"}</small></div>
      <div className="panel metric"><span><CalendarDays size={16}/> План основы</span><strong>{minutesLabel(plan)}</strong><small>{dayLimit(day)===0?"Выходной":"Лимит "+minutesLabel(dayLimit(day))}</small></div>
      <div className="panel metric"><span><Activity size={16}/> Факт за неделю</span><strong>{actualLabel(weekActual)}</strong><small>{formatDay(start)} – {formatDay(addDays(start,6))}</small></div>
    </div>
    <div className="two-col">
      <section className="panel padded">
        <SectionTitle title="Распределение по предметам" sub={formatDay(day)}/>
        <div className="subject-breakdown">{practiceSubjects.map(s=><div key={s}><div><SubjectIcon subject={s}/><strong>{trackNames[s]}</strong><b>{actualLabel(totals[s])}</b></div><progress className={"subject-progress "+s} value={totals[s]} max={actual||1}/></div>)}</div>
        {!logged.length&&<p className="quiet">После сохранения первой сессии здесь появится статистика.</p>}
        {ypt&&<p className="hint">Для предметов с итогом YPT показаны числа из YPT вместо сессий сайта.</p>}
      </section>
      <TimerCard shared={shared}/>
    </div>
    <section className="panel padded"><SectionTitle title="Ритм недели" sub="Сохранённый факт и обязательная часть плана"><span className="pill">{formatDay(start)} – {formatDay(addDays(start,6))}</span></SectionTitle><WeekChart state={state} items={items} start={start} today={today} choose={choose}/></section>
    <section className="panel padded ypt-panel">
      <div className="feature-top"><span className="ypt-icon"><Play size={25} fill="currentColor"/></span><div><h2>YPT · учёт учебного времени</h2><p>Перенеси итог дня из Yeolpumta в «Игнат». Это ручной ввод, а не автоматическая синхронизация.</p></div><button className="button subtle" disabled={locked||day>today} onClick={()=>open({type:"ypt",day})}>{ypt?"Изменить итог":"Занести итог"}</button></div>
      {ypt&&<div className="ypt-totals">{practiceSubjects.filter(s=>ypt[s]!==undefined).map(s=><span key={s} className="pill">{trackNames[s]}: {minutesLabel(ypt[s]!)}</span>)}</div>}
      <p className="quiet">Итог YPT заменяет сумму сессий по этому предмету на выбранную дату, чтобы не прибавлять одно и то же время дважды.</p>
    </section>
    <section><SectionTitle title="История сессий" sub={formatDay(day)}><span className="quiet">{sessions.length} записей</span></SectionTitle><div className="panel rows">{sessions.length?sessions.map(s=>{
      const covered=ypt?.[s.subject]!==undefined;
      return <article className="session-row" key={s.id}><SubjectIcon subject={s.subject}/><div className="session-copy"><strong>{s.title}</strong><small>{trackNames[s.subject]} · {s.source==="timer"?"Таймер":"Вручную"}{covered?" · учтено итогом YPT":""}</small></div><b>{actualLabel(s.parts?s.parts[day]??0:s.seconds)}</b>{(!s.parts||Object.keys(s.parts).length===1)&&<IconButton label={"Исправить запись "+s.title} disabled={locked} onClick={()=>open({type:"logTime",day,id:s.id})}><Pencil size={16}/></IconButton>}<IconButton label={"Удалить запись "+s.title} disabled={locked} onClick={()=>{if(window.confirm("Удалить эту запись времени?"))void save({type:"removeSession",id:s.id})}}><Trash2 size={16}/></IconButton></article>
    }):<Empty icon={History} title="Журнал пока пуст" text="Запусти таймер или занеси время после занятия."/>}</div></section>
  </div>;
}
function WeakCard({topic,shared}:{topic:WeakTopic;shared:Shared}){
  const {state,today,items,locked,open,save}=shared;
  const due=topic.due&&topic.due<=today;
  const entry=items.find(i=>i.id===topic.entryId);
  return <article className="weak-card"><div className="weak-head"><SubjectIcon subject={topic.subject}/><div><small className="quiet">{trackNames[topic.subject]}</small><h3>{topic.title}</h3></div><IconButton label={"Изменить "+topic.title} disabled={locked} onClick={()=>open({type:"weak",id:topic.id})}><Pencil size={16}/></IconButton></div>
    {topic.note&&<p className="weak-note">{topic.note}</p>}
    <div className="weak-status"><span className={"pill"+(due?" attention":!topic.due?" positive":"")}>{topic.due?(due?"Пора повторить":"Повтор "+formatDay(topic.due)):"Закреплено"}</span><span className="review-steps" aria-label={"Успешных этапов: "+topic.stage}>{[1,2,3,4].map(n=><i className={n<=topic.stage?" done":""} key={n}/>)}</span>{entry&&<button className="text-button" onClick={()=>openItem(entry,open)}>Исходный блок</button>}</div>
    <div className="detail-actions">{topic.due?<><button className="button subtle" disabled={locked} onClick={()=>void save({type:"weakReview",id:topic.id,result:"clean"})}><Check size={16}/> Получилось</button><button className="button subtle" disabled={locked} onClick={()=>void save({type:"weakReview",id:topic.id,result:"error"})}><RotateCcw size={16}/> Ошибка</button><button className="text-button" disabled={locked} onClick={()=>void save({type:"weakReview",id:topic.id,result:"snooze"})}>На завтра</button><button className="text-button muted" disabled={locked} onClick={()=>void save({type:"weakReview",id:topic.id,result:"archive"})}>Закрыть тему</button><button className="button subtle" disabled={locked} onClick={()=>open({type:"custom",day:today,title:("Повторение · "+topic.title).slice(0,210),subject:topic.subject,minutes:20,detail:(topic.note?topic.note+"\n":"")+"Реши свежую задачу курса по этой теме и проверь способ решения."})}><CalendarDays size={16}/> В календарь</button></>:<button className="button subtle" disabled={locked} onClick={()=>void save({type:"weakReview",id:topic.id,result:"reopen"})}><RotateCcw size={16}/> Вернуть на повторение</button>}</div>
    {topic.log.length>0&&<small className="quiet">Последняя проверка: {formatDay(topic.log.at(-1)!.day)}</small>}
  </article>
}
export function JournalView({shared}:{shared:Shared}){
  const {state,items,today,locked,open,save}=shared;
  const [filter,setFilter]=useState("all");
  const [showArchived,setShowArchived]=useState(false);
  const topics=Object.values(state.weakTopics??{}).filter(t=>filter==="all"||t.subject===filter).sort((a,b)=>(a.due??"9999").localeCompare(b.due??"9999"));
  const mastery=masteryQueue(state).filter(r=>filter==="all"||r.lesson.subject===filter);
  const due=topics.filter(t=>t.due&&t.due<=today);
  const future=topics.filter(t=>t.due&&t.due>today);
  const archived=topics.filter(t=>!t.due);
  const legacy=reviewQueue(state).filter(q=>topicReady(state,q.topic)&&(filter==="all"||q.topic.subject===filter));
  const notes=Object.entries(state.notes??{}).map(([id,note])=>{
    const entry=items.find(i=>i.id===id)||items.find(i=>i.lessonId===id&&i.kind==="webinar");
    const lesson=lessonById(state,id.replace(/^(web|hw)-/,""));
    return {id,entry,lesson,title:entry?.title??lesson?.title??getPractice(state,id)?.title??id,subject:entry?.subject??lesson?.subject??"mixed",note:note.text,day:note.day};
  }).filter(n=>filter==="all"||n.subject===filter).sort((a,b)=>b.day.localeCompare(a.day));
  const history=allTopics(state).flatMap(t=>t.tasks.flatMap(task=>state.attempts[task.id]?.note?[{id:task.id,title:t.title,subject:t.subject,note:state.attempts[task.id].note!,day:state.attempts[task.id].errorAt??state.attempts[task.id].at}]:[])).filter(n=>filter==="all"||n.subject===filter);
  const reference=allTopics(state).filter(t=>topicReady(state,t)&&(filter==="all"||t.subject===filter));
  return <div className="work-stack">
    <div className="panel journal-hero"><div><span className="eyebrow">ЗАКРЕПЛЕНИЕ</span><h2>Ошибки превращаются в план повторений</h2><p>Запиши, что именно не получилось. Следующие проверки — через 1, 3, 7 и 14 дней; новая ошибка возвращает тему на первый этап.</p></div><button className="button primary" disabled={locked} onClick={()=>open({type:"weak"})}><Plus size={18}/> Добавить слабую тему</button></div>
    <div className="metrics-grid"><div className="panel metric"><span>Пора повторить</span><strong>{due.length+legacy.filter(r=>r.due<=today).length+mastery.filter(r=>r.due&&r.due<=today).length}</strong><small>Сегодня или ранее</small></div><div className="panel metric"><span>В очереди</span><strong>{future.length+legacy.filter(r=>r.due>today).length+mastery.filter(r=>r.due&&r.due>today).length}</strong><small>Будущие повторения</small></div><div className="panel metric"><span>Закреплено</span><strong>{archived.length}</strong><small>Личные темы</small></div></div>
    <div className="toolbar-spread"><Select label="Фильтр предмета" value={filter} change={setFilter}><option value="all">Все предметы</option><SubjectOptions/></Select><button className="button subtle" aria-pressed={showArchived} onClick={()=>setShowArchived(!showArchived)}>{showArchived?"Скрыть закреплённые":"Показать закреплённые"}</button></div>
    <MasteryQueue shared={shared} filter={filter}/>{due.length>0&&<section><SectionTitle title="Повторить сейчас"/><div className="weak-grid">{due.map(t=><WeakCard topic={t} shared={shared} key={t.id}/>)}</div></section>}
    {future.length>0&&<section><SectionTitle title="Следующие повторения"/><div className="weak-grid">{future.map(t=><WeakCard topic={t} shared={shared} key={t.id}/>)}</div></section>}
    {!due.length&&!future.length&&!legacy.length&&!mastery.length&&<div className="panel"><Empty icon={NotebookPen} title="Очередь пока свободна" text="Добавляй только темы, где действительно есть пробел. Это не новый банк заданий."/></div>}
    {showArchived&&<section><SectionTitle title="Закреплённые темы"/><div className="weak-grid">{archived.map(t=><WeakCard topic={t} shared={shared} key={t.id}/>)}{!archived.length&&<p className="quiet">Пока нет закрытых тем.</p>}</div></section>}
    {legacy.length>0&&<section className="panel padded"><SectionTitle title="Повторения из прежних карточек"/>{legacy.map(({topic,due,repeat})=><article className="legacy-review" key={topic.id}><SubjectIcon subject={topic.subject}/><div><strong>{topic.title}</strong><small>{formatDay(due)}{repeat.note?" · "+repeat.note:""}</small></div><button className="button subtle" disabled={locked||due>today} onClick={()=>void save({type:"review",topicId:topic.id,result:"clean"})}>Получилось</button><button className="button subtle" disabled={locked||due>today} onClick={()=>void save({type:"review",topicId:topic.id,result:"error"})}>Ошибка</button></article>)}</section>}
    <section><SectionTitle title="Заметки к занятиям" sub="Старые отметки и ошибки остаются здесь."/><div className="panel rows">{notes.length?notes.map(n=><article className="note-row" key={n.id}><div><small className="quiet">{trackNames[n.subject]} · {formatDay(n.day)}</small><strong>{n.title}</strong><p>{n.note}</p></div><div className="detail-actions"><button className="button subtle" onClick={()=>open({type:"weak",entryId:n.entry?.id??n.id})}><RotateCcw size={16}/> В повторение</button>{n.entry?<button className="text-button" onClick={()=>openItem(n.entry!,open)}>Открыть</button>:n.lesson?<button className="text-button" onClick={()=>open({type:"lessonDetail",id:n.lesson!.id})}>Открыть</button>:null}</div></article>):<Empty icon={NotebookPen} title="Нет заметок" text="В любом вебинаре или практикуме можно оставить ошибку или наблюдение."/>}{history.map(n=><article className="note-row" key={n.id}><div><small>{trackNames[n.subject]} · {formatDay(n.day)}</small><strong>{n.title}</strong><p>{n.note}</p></div></article>)}</div></section>
    <details className="panel disclosure"><summary><BookOpen size={19}/> Формулы и типичные ошибки по уже пройденному <span className="pill">{reference.length}</span></summary><div className="reference-grid">{reference.map(t=><details className="reference-card" key={t.id}><summary><SubjectIcon subject={t.subject}/><strong>{t.title}</strong></summary><p>{t.summary}</p><ul className="formulas">{t.formulas.map(f=><li key={f}>{f}</li>)}</ul><h4>Проверить ошибки</h4><ul>{t.mistakes.map(m=><li key={m}>{m}</li>)}</ul></details>)}</div></details>
  </div>;
}
export function ResultsView({shared,onPlanner,onJournal}:{shared:Shared;onPlanner?:()=>void;onJournal?:()=>void}){
  const {state,items,today,locked,open,save}=shared;
  const [subject,setSubject]=useState("all");
  const plannedProbes=items.filter(i=>i.kind==="practice"&&!i.skipped&&/пробник|полный вариант/i.test(i.title)&&!/разбор/i.test(i.title));
  const all=Object.values(state.mockResults??{}).filter(r=>subject==="all"||r.subject===subject).sort((a,b)=>b.day.localeCompare(a.day));
  const p=studyProgress(items);
  const before=items.filter(i=>i.day<=today);
  const pace=studyProgress(before);
  const weeks=Object.values(state.sessions??{}).flatMap(s=>s.parts?Object.keys(s.parts):[s.day]);
  const days=[...new Set([...weeks,...Object.keys(state.yptTotals??{})])];
  const total=days.reduce((n,d)=>n+sumSeconds(dayActual(state,d)),0);
  const phase=studyPlan.theoryEnd;
  const left=Math.max(0,Math.round((Date.parse(phase)-Date.parse(today))/86400000));
  const trackProgress=["math","physics"].map(s=>{
    const webinars=items.filter(i=>i.subject===s&&i.kind==="webinar"&&i.priority==="required"&&!i.skipped);
    const hws=items.filter(i=>i.subject===s&&i.kind==="homework"&&i.priority==="required"&&!i.skipped);
    return {subject:s as PracticeSubject,total:webinars.length,done:webinars.filter(i=>i.checked).length,hw:hws.filter(i=>i.checked).length,hwTotal:hws.length};
  });
  return <div className="work-stack">
    <div className="metrics-grid"><div className="panel metric"><span><Flag size={17}/> До конца теории</span><strong>{left} дн.</strong><small>{formatDay(phase)} · личный рубеж</small></div><div className="panel metric"><span><Activity size={17}/> Обязательные блоки</span><strong>{p.done} / {p.total}</strong><small>{pace.done} из {pace.total} по плану до сегодня</small></div><div className="panel metric"><span><Clock3 size={17}/> Учебное время</span><strong>{actualLabel(total)}</strong><small>Только записанный факт</small></div></div>
    <ForecastSummary shared={shared} onOpen={onPlanner}/>
    <WeeklyOverview shared={shared} onPlanner={onPlanner} onJournal={onJournal}/>
    <div className="two-col">{trackProgress.map(t=><section className="panel padded track-progress" key={t.subject}><div className="feature-top"><SubjectIcon subject={t.subject} size={22}/><h2>{trackNames[t.subject]}</h2><strong>{t.total?Math.round(t.done/t.total*100):0}%</strong></div><div><div className="progress-caption"><span>Основные вебинары в календаре</span><b>{t.done} / {t.total}</b></div><progress className={"subject-progress "+t.subject} value={t.done} max={t.total||1}/><div className="progress-caption"><span>Домашние задания</span><b>{t.hw} / {t.hwTotal}</b></div><progress className={"subject-progress "+t.subject} value={t.hw} max={t.hwTotal||1}/></div><p className="quiet">Будущие неназванные записи считаются резервом, а не готовой теорией.</p></section>)}</div>
    <section><SectionTitle title="Пробники и результаты" sub="Фиксируй реальный результат, независимо от календарной даты."><button className="button primary" disabled={locked} onClick={()=>open({type:"mock"})}><Plus size={17}/> Результат</button></SectionTitle><div className="goal-grid">{(["math","physics","russian"] as const).map(s=>{
      const full=Object.values(state.mockResults??{}).filter(r=>r.subject===s&&r.kind==="full"&&r.score!==undefined).sort((a,b)=>b.day.localeCompare(a.day));
      const goal=s==="russian"?70:100;
      return <div className="panel goal-card" key={s}><SubjectIcon subject={s}/><div><small>{trackNames[s]}</small><strong>{full[0]?.score??"—"} <span>/ 100</span></strong><small>{full.length?"Последний полный вариант":"Нет полного результата"} · цель {goal}{goal===70?"+":""}</small></div></div>
    })}</div>
    {(["math","physics","russian"] as const).some(s=>Object.values(state.mockResults??{}).filter(r=>r.subject===s&&r.kind==="full"&&r.score!==undefined).length>1)&&<section className="panel padded"><SectionTitle title="Динамика полных пробников" sub="Последние шесть сохранённых результатов каждого предмета"/><div className="score-trends">{(["math","physics","russian"] as const).map(s=>{
      const records=Object.values(state.mockResults??{}).filter(r=>r.subject===s&&r.kind==="full"&&r.score!==undefined).sort((a,b)=>a.day.localeCompare(b.day)).slice(-6);
      return records.length>1?<div key={s} className="score-trend"><div className="trend-head"><SubjectIcon subject={s}/><strong>{trackNames[s]}</strong><span className="quiet">{records.at(-1)!.score!-(records[0].score??0)>=0?"+":""}{records.at(-1)!.score!-(records[0].score??0)} баллов</span></div><div className="score-bars" aria-label={"Результаты "+trackNames[s]}>{records.map(r=><div className="score-bar" key={r.id}><b>{r.score}</b><div><i style={{height:r.score+"%"}} className={s}/></div><small>{formatDay(r.day,{day:"numeric",month:"numeric"})}</small></div>)}</div></div>:null;
    })}</div></section>}
    <div className="panel padded mock-history"><div className="toolbar-spread"><h2>История результатов</h2><Select label="Предмет пробников" value={subject} change={setSubject}><option value="all">Все предметы</option><SubjectOptions mixed={false}/></Select></div>
      {all.length?all.map(r=><article className="result-row" key={r.id}><SubjectIcon subject={r.subject}/><div className="result-copy"><small>{formatDay(r.day)} · {trackNames[r.subject]} · {r.kind==="full"?"Полный":"Тематический"}</small><strong>{r.title}</strong>{r.points&&<p>{r.points}</p>}{!!r.taskScores?.length&&<span className="quiet">Разбор по номерам: {r.taskScores.length} записей</span>}{r.note&&<p className="quiet">{r.note}</p>}{r.score!==undefined&&r.kind==="full"&&<progress className={"subject-progress "+r.subject} value={r.score} max={100}/>}</div>{r.score!==undefined&&<b className="result-score">{r.score}<small> / 100</small></b>}<IconButton label={"Изменить результат "+r.title} disabled={locked} onClick={()=>open({type:"mock",id:r.id})}><Pencil size={16}/></IconButton><IconButton label={"Удалить результат "+r.title} disabled={locked} onClick={()=>{if(window.confirm("Удалить этот результат пробника?"))void save({type:"removeMock",id:r.id})}}><Trash2 size={16}/></IconButton></article>):<Empty icon={Target} title="Пробники ещё не записаны" text="Стартовой диагностики здесь нет. Добавь результат, когда самостоятельно решишь вариант курса."/>}</div></section>
    <section className="panel padded"><SectionTitle title="Пробники в календаре" sub="Их даты и длительность из текущего личного плана, без обещания баллов."/>
      <p className="quiet">{plannedProbes.filter(r=>r.checked).length} / {plannedProbes.length} выполнено по отметкам календаря. Результаты самостоятельного решения вносятся отдельно.</p>
      <div className="table-scroll"><table className="change-table"><thead><tr><th>Дата</th><th>Предмет / вариант</th><th>Статус</th></tr></thead><tbody>{plannedProbes.map(r=><tr key={r.id}><td>{formatDay(r.day)}</td><td><button className="text-button" onClick={()=>openItem(r,open)}>{r.title}</button><small className="quiet" style={{display:"block"}}>{trackNames[r.subject]} · {minutesLabel(r.minutes)}</small></td><td>{r.checked?"Выполнен":r.day<today?"Осталось":"Запланирован"}</td></tr>)}</tbody></table></div>
      {!plannedProbes.length&&<p className="quiet">Нет блоков пробников в текущем календаре.</p>}
    </section>
    <MockAnalysis shared={shared}/>
    <ChatIntegrationCard/>
    <details className="panel disclosure"><summary><CalendarDays size={19}/> Текущий план, дедлайны и аудит нагрузки</summary><div className="disclosure-body"><PlanView items={items} state={state} today={today} onPlanner={onPlanner}/></div></details>
    <BackupPanel shared={shared}/>
  </div>
}
function Form({label,locked,submit,close,children}:{label:string;locked:boolean;submit:(data:FormData)=>Promise<boolean>;close:()=>void;children:ReactNode}){
  async function onSubmit(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!locked&&await submit(new FormData(e.currentTarget)))close()}
  return <form className="editor tool-editor" onSubmit={onSubmit}>{children}<div className="detail-actions"><button type="submit" className="button primary" disabled={locked}>{label}</button><button type="button" className="button subtle" onClick={close}>Отмена</button></div></form>;
}
const value=(data:FormData,key:string)=>String(data.get(key)??"").trim();
const subjectValue=(data:FormData)=>value(data,"subject") as PracticeSubject;
function SubjectField({initial="mixed",mixed=true}:{initial?:PracticeSubject;mixed?:boolean}){
  return <label>Предмет<span className="native-select"><select name="subject" defaultValue={initial}><SubjectOptions mixed={mixed}/></select></span></label>;
}
function entryFor(shared:Shared,id?:string){return shared.items.find(i=>i.id===id)||shared.items.find(i=>i.lessonId===id&&i.kind==="webinar")}
function titleOf(entry?:AgendaItem){return entry?(entry.kind==="homework"?"ДЗ · ":"")+entry.title:""}
function TimerEditor({shared,mode,close}:{shared:Shared;mode:Extract<Sheet,{type:"startTimer"}>;close:()=>void}){
  const entry=entryFor(shared,mode.entryId);
  return <Form label="Запустить таймер" locked={shared.locked} close={close} submit={data=>shared.save({type:"timerStart",id:crypto.randomUUID(),entryId:entry?.id,subject:subjectValue(data),title:value(data,"title")})}>
    <SubjectField initial={entry?.subject}/><label>Чем занимаешься<input name="title" required maxLength={240} defaultValue={titleOf(entry)} placeholder="Например: задачи на планиметрию"/></label>
    <p className="hint">Можно закрыть вкладку или переключиться на запись курса. Останови таймер, когда закончишь.</p>
  </Form>
}
function TimeEditor({shared,mode,close}:{shared:Shared;mode:Extract<Sheet,{type:"logTime"}>;close:()=>void}){
  const old=mode.id?shared.state.sessions?.[mode.id]:undefined;
  const entry=entryFor(shared,mode.entryId??old?.entryId);
  return <Form label={old?"Сохранить исправление":"Записать время"} locked={shared.locked} close={close} submit={data=>shared.save({type:"logTime",id:old?.id??crypto.randomUUID(),entryId:entry?.id,subject:subjectValue(data),title:value(data,"title"),day:value(data,"date"),minutes:Number(value(data,"minutes"))})}>
    <SubjectField initial={old?.subject??entry?.subject}/><label>Название занятия<input name="title" required maxLength={240} defaultValue={old?.title??titleOf(entry)} placeholder="Например: ДЗ по баллистике"/></label>
    <div className="editor-row"><label>Дата<input type="date" name="date" max={shared.today} required defaultValue={old?.day??(mode.day<=shared.today?mode.day:shared.today)}/></label><label>Факт, минут<input type="number" name="minutes" required min={1} max={1440} defaultValue={old?Math.max(1,Math.round(old.seconds/60)):entry?.minutes??30}/></label></div>
    <p className="quiet">Это фактическая длительность. Она не меняет расчётную длительность вебинара.{old?.source==="timer"?" После исправления запись станет ручной.":""}</p>
  </Form>
}
function parseDuration(s:string){
  if(!s.trim())return undefined;
  if(/^\d{1,2}:\d{2}$/.test(s)){const [h,m]=s.split(":").map(Number);if(m<60&&h*60+m<=1440)return h*60+m}
  if(/^\d{1,4}$/.test(s)&&Number(s)<=1440)return Number(s);
  return NaN;
}
function YptEditor({shared,mode,close}:{shared:Shared;mode:Extract<Sheet,{type:"ypt"}>;close:()=>void}){
  const [day,setDay]=useState(mode.day<=shared.today?mode.day:shared.today);
  const old=shared.state.yptTotals?.[day];
  const [error,setError]=useState("");
  return <Form key={day} label="Сохранить итог YPT" locked={shared.locked} close={close} submit={async data=>{
    const totals:Partial<Record<PracticeSubject,number>>={};for(const s of practiceSubjects){const n=parseDuration(value(data,s));if(n!==undefined){if(!Number.isFinite(n)){setError("Введи время как 2:35 или число минут, например 155.");return false}totals[s]=n;}}
    setError("");return shared.save({type:"yptTotal",day,totals});
  }}>
    <p>Открой дневную статистику YPT и перенеси время по предметам. Пустое поле — учитывать обычные сессии «Игната». Ноль — итог YPT равен нулю.</p>
    <label>Дата<input type="date" required max={shared.today} value={day} onChange={e=>{if(e.target.value){setDay(e.target.value);setError("")}}}/></label>
    {practiceSubjects.map(s=><label key={s}>{trackNames[s]}<input name={s} inputMode="text" placeholder="ч:мм или минуты" defaultValue={old?.[s]===undefined?"":Math.floor(old[s]!/60)+":"+String(old[s]!%60).padStart(2,"0")}/></label>)}
    {error&&<p className="notice" role="alert">{error}</p>}
    <p className="hint">Итог заменяет, а не суммирует сессии сайта за тот же предмет и день. Чтобы убрать итог, очисти поле и сохрани.</p>
  </Form>
}
function WeakEditor({shared,mode,close}:{shared:Shared;mode:Extract<Sheet,{type:"weak"}>;close:()=>void}){
  const old=mode.id?shared.state.weakTopics?.[mode.id]:undefined;
  const e=entryFor(shared,mode.entryId??old?.entryId);
  const lesson=lessonById(shared.state,(mode.entryId??"").replace(/^(web|hw)-/,""));
  const note=shared.state.notes?.[e?.id??mode.entryId??""]??shared.state.notes?.[e?.lessonId??""];
  const initialSubject=old?.subject??mode.subject??e?.subject??lesson?.subject??"mixed";
  const [subject,setSubject]=useState<PracticeSubject>(initialSubject);
  const [knowledgeKey,setKnowledgeKey]=useState(old?.knowledgeKey??mode.knowledgeKey??(initialSubject!=="mixed"&&(e||lesson)?classifyKnowledge(initialSubject,e?.title??lesson!.title,e?.lessonId??lesson?.id):""));
  return <Form label={old?"Сохранить изменения":"Добавить в повторение"} locked={shared.locked} close={close} submit={data=>shared.save({type:"weakTopic",id:old?.id??crypto.randomUUID(),entryId:e?.id??old?.entryId,subject,title:value(data,"title"),note:value(data,"note"),knowledgeKey:knowledgeKey||null})}>
    <label>Предмет<span className="native-select"><select name="subject" value={subject} onChange={e=>{setSubject(e.target.value as PracticeSubject);setKnowledgeKey("")}}><SubjectOptions/></select></span></label>
    {subject!=="mixed"&&<label>Раздел карты знаний<span className="native-select"><select value={knowledgeKey} onChange={e=>setKnowledgeKey(e.target.value)}><option value="">Без ручной привязки</option>{knowledgeDefinitions.filter(k=>k.subject===subject).map(k=><option value={k.id} key={k.id}>{k.title}</option>)}</select></span></label>}
    <label>Какой навык повторить?<input name="title" maxLength={210} required defaultValue={old?.title??mode.title??e?.title??lesson?.title??""} placeholder="Например: время полёта через vᵧ"/></label>
    <label>Что не получилось / что проверить<textarea name="note" rows={4} maxLength={650} defaultValue={old?.note??mode.note??note?.text??""} placeholder="Коротко запиши причину ошибки."/></label>
    <p className="hint">Новая тема попадёт в очередь на следующий учебный день. Она также будет видна в карте знаний.</p>
  </Form>
}
function MockEditor({shared,mode,close}:{shared:Shared;mode:Extract<Sheet,{type:"mock"}>;close:()=>void}){
  const old=mode.id?shared.state.mockResults?.[mode.id]:undefined;
  const entry=entryFor(shared,mode.entryId);
  const initialSubject=old?.subject??mode.subject??(entry?.subject==="mixed"?"math":entry?.subject??"math");
  const [subject,setSubject]=useState<MockResult["subject"]>(initialSubject);
  const [tasks,setTasks]=useState<MockTaskScore[]>(old?.taskScores??[]);
  const [taskError,setTaskError]=useState("");
  return <Form label="Сохранить результат" locked={shared.locked} close={close} submit={data=>{
    const score=value(data,"score");
    if(tasks.some(t=>!mockTaskSchema.safeParse(t).success)||new Set(tasks.map(t=>t.number)).size!==tasks.length){setTaskError("Проверь уникальные номера заданий, полученные и максимальные баллы. Для неизученных получено 0.");return Promise.resolve(false)}
    setTaskError("");
    const r:MockResult={id:old?.id??crypto.randomUUID(),title:value(data,"title"),day:value(data,"day"),subject,kind:value(data,"kind") as MockResult["kind"],score:score===""?undefined:Number(score),points:value(data,"points"),note:value(data,"note"),taskScores:tasks.length?tasks:undefined};
    return shared.save({type:"mockResult",result:r});
  }}>
    <label>Предмет<span className="native-select"><select name="subject" value={subject} onChange={e=>{setSubject(e.target.value as MockResult["subject"]);setTasks(tasks.map(t=>({...t,topicKey:undefined})))}}><SubjectOptions mixed={false}/></select></span></label><label>Название пробника<input name="title" required maxLength={160} placeholder="Вариант курса №…" defaultValue={old?.title??entry?.title??""}/></label>
    <div className="editor-row"><label>Дата<input type="date" name="day" required max={shared.today} defaultValue={old?.day??shared.today}/></label><label>Тип<span className="native-select"><select name="kind" defaultValue={old?.kind??(/тематическ|освоенным разделам|по готовности/i.test(entry?.title??"")?"thematic":"full")}><option value="full">Полный</option><option value="thematic">Тематический</option></select></span></label></div>
    <div className="editor-row"><label>Тестовый балл, 0–100<input type="number" name="score" min={0} max={100} defaultValue={old?.score??""} placeholder="Если известен"/></label><label>Первичные баллы / итог<input name="points" maxLength={80} defaultValue={old?.points??""} placeholder="Например: 20 из 32"/></label></div>
    <label>Ошибки и выводы<textarea name="note" rows={3} maxLength={650} defaultValue={old?.note??""} placeholder="Что стоит отработать перед следующим вариантом?"/></label>
    <MockTaskInputs rows={tasks} setRows={setTasks} subject={subject}/>
    {taskError&&<p className="notice" role="alert">{taskError}</p>}
    <p className="quiet">Отмечай «Полный» только для полностью решённого варианта экзамена. Тематические пробники не заменяют полный результат при сравнении с целью. Разбор по номерам учитывает только фактически указанные баллы.</p>
  </Form>
}
function CustomEditor({shared,mode,close}:{shared:Shared;mode:Extract<Sheet,{type:"custom"}>;close:()=>void}){
  const old=mode.id?shared.state.customPractice?.[mode.id]:undefined;
  let defaultDay=mode.day;while(dayLimit(defaultDay)===0)defaultDay=addDays(defaultDay,1);
  return <Form label="Сохранить практикум" locked={shared.locked} close={close} submit={data=>shared.save({type:"customPractice",block:{id:old?.id??"own-"+crypto.randomUUID(),day:value(data,"day"),title:value(data,"title"),minutes:Number(value(data,"minutes")),subject:subjectValue(data),detail:value(data,"detail"),optional:value(data,"priority")==="optional"}})}>
    <SubjectField initial={old?.subject??mode.subject}/><label>Название блока<input name="title" required maxLength={210} defaultValue={old?.title??mode.title??""} placeholder="Например: нарешка №13 по тригонометрии"/></label>
    <div className="editor-row"><label>Дата<input type="date" name="day" required min={studyPlan.start} defaultValue={old?shared.state.blockDates?.[old.id]??old.day:defaultDay}/></label><label>Минуты<input type="number" name="minutes" min={5} max={480} required defaultValue={old?.minutes??mode.minutes??30}/></label></div>
    <label>Приоритет<span className="native-select"><select name="priority" defaultValue={old?.optional===false?"required":"optional"}><option value="optional">Дополнительный</option><option value="required">Обязательный</option></select></span></label>
    <label>Что конкретно делать<textarea name="detail" rows={3} maxLength={650} defaultValue={old?.detail??mode.detail??""} placeholder="Запиши задания или тему из уже пройденного курса."/></label><p className="hint">Дневной лимит проверяется при сохранении. На выходной блок добавить нельзя.</p>
  </Form>
}
function simulate(shared:Shared,entry:AgendaItem,day:string){
  try{
    const action=transferAction(entry,day);if(!action)return {error:"Этот блок нельзя переносить отдельно."} as const;
    const next=applyAction(shared.state,action,shared.today);
    const items=allAgenda(next);
    const before=new Map(shared.items.map(i=>[i.id,i.day]));
    const moved=items.filter(i=>before.has(i.id)&&before.get(i.id)!==i.day);
    const dates=[...new Set([day,...moved.map(i=>i.day)])].sort();
    const affected=dates.map(d=>({day:d,load:dayLoad(items.filter(i=>i.day===d)),limit:dayLimit(d)}));
    return {action,moved,affected} as const;
  }catch(e){return {error:e instanceof Error?e.message:"День не подходит."} as const}
}
function MoveEditor({shared,mode,close}:{shared:Shared;mode:Extract<Sheet,{type:"move"}>;close:()=>void}){
  const entry=shared.items.find(i=>i.id===mode.id);
  const base=entry?.day??shared.today;
  const first=base<shared.today?shared.today:addDays(base,1);
  const suggested=useMemo(()=>{
    if(!entry)return [];
    const dates:{day:string;load:number;rank:number}[]=[];
    for(let n=0;n<45;n++){
      const d=addDays(first,n);if(d>studyPlan.finish)break;if(dayLimit(d)===0||d===entry.day)continue;
      const preview=simulate(shared,entry,d);
      if(!("error" in preview)){
        const maximum=Math.max(...preview.affected.map(a=>a.load.total));
        const load=preview.affected.find(a=>a.day===d)?.load.total??0;
        dates.push({day:d,load,rank:n+Math.max(0,(maximum-480)/60)*1.8});
      }
      if(n>=20&&dates.length>=4)break;
    }
    return dates.sort((a,b)=>a.rank-b.rank||a.day.localeCompare(b.day)).slice(0,4);
  },[shared.state,entry?.id,entry?.day,first]);
  const [day,setDay]=useState(()=>suggested[0]?.day??first);
  const preview=useMemo(()=>entry&&day?simulate(shared,entry,day):undefined,[shared.state,entry?.id,day]);
  if(!entry)return <p>Блок не найден.</p>;
  const error=preview&&"error" in preview?preview.error:undefined;
  return <div className="detail-stack"><div className="detail-meta"><SubjectIcon subject={entry.subject}/><strong>{trackNames[entry.subject]}</strong><span className="pill">{minutesLabel(entry.minutes)}</span></div><p><strong>{titleOf(entry)}</strong></p><p className="quiet">Сейчас запланирован на {formatDay(entry.day)}.</p>
    {entry.kind==="webinar"&&<p className="hint">Вебинар переносится целиком, его ДЗ — на следующий учебный день. Зависимые практикумы сохраняют дату и останутся закрыты до выполнения ДЗ.</p>}
    {entry.kind==="practice"&&/пробник/i.test(entry.title)&&<p className="hint">Если разбор оказался раньше пробника, он перенесётся на следующий учебный день.</p>}
    <div><h3>Подходящие окна</h3>{suggested.length?<div className="suggestions">{suggested.map((option,index)=><button key={option.day} className={"date-suggestion"+(option.day===day?" selected":"")} onClick={()=>setDay(option.day)}><strong>{formatDay(option.day,{day:"numeric",month:"short"})}</strong><small>{index===0?"Рекомендуем":"Подходит"}</small><small>{minutesLabel(option.load)} в плане</small></button>)}</div>:<p className="quiet">В ближайших 45 днях нет подходящего окна до конца плана. Выбери дату вручную или освободи дополнительный блок.</p>}</div>
    <label className="editor-label">Дата переноса<input type="date" min={studyPlan.start} value={day} onChange={e=>setDay(e.target.value)}/></label>
    {error&&<p className="notice" role="status">{error}</p>}
    {preview&&!("error" in preview)&&<div className="transfer-preview"><strong>После переноса</strong>{preview.moved.map(i=><div className="transfer-row" key={i.id}><span>{i.kind==="homework"?"ДЗ":i.kind==="webinar"?"Вебинар":"Практикум"}</span><b>{formatDay(i.day)}</b></div>)}{preview.affected.map(({day:d,load,limit})=><div key={d}><div className="progress-caption"><span>{formatDay(d)} · вся нагрузка</span><b>{minutesLabel(load.total)} из {minutesLabel(limit)}</b></div><progress value={load.total} max={limit||1}/></div>)}</div>}
    {day>studyPlan.finish&&<p className="hint">Дата за пределами первоначального плана (19 июня).</p>}
    <div className="detail-actions"><button className="button primary" disabled={shared.locked||!preview||"error" in preview||day===entry.day} onClick={async()=>{if(preview&&!("error" in preview)&&await shared.save(preview.action))close()}}>Перенести блок</button><button className="button subtle" onClick={close}>Отмена</button></div>
  </div>;
}
export function ToolEditor({mode,shared,close}:{mode:Sheet;shared:Shared;close:()=>void}){
  switch(mode.type){
    case "startTimer": return <TimerEditor mode={mode} shared={shared} close={close}/>;
    case "logTime": return <TimeEditor mode={mode} shared={shared} close={close}/>;
    case "ypt": return <YptEditor mode={mode} shared={shared} close={close}/>;
    case "weak": return <WeakEditor mode={mode} shared={shared} close={close}/>;
    case "mock": return <MockEditor mode={mode} shared={shared} close={close}/>;
    case "custom": return <CustomEditor mode={mode} shared={shared} close={close}/>;
    case "move": return <MoveEditor mode={mode} shared={shared} close={close}/>;
    case "focus": return <FocusView shared={shared} close={close}/>;
    default: return null;
  }
}
