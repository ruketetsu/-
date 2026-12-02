"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Activity, BookOpen, Bookmark, Map as MapIcon, CalendarClock, CalendarDays, CalendarPlus, Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Clock3, CloudCheck, Ellipsis, ExternalLink, Flag, History, Link2, ListChecks, Palette, MessageSquare, NotebookPen, Play, Plus, RotateCcw, Search, SlidersHorizontal, Timer, Trash2, X,
} from "lucide-react";
import {
  actualLabel, addDays, allAgenda, allLessons, allTopics, dateAt, dayActual, dayLimit, dayLoad, emptyWorkspace, formatDay, getPractice, homeworkDay, isActionable, lessonById, lessonClass, lessonMarks, minutesLabel, monday, pendingReviews, reserveById, reviewQueue, scheduledLessons, shifted, studyPlan, studyProgress, subjectNames, sumSeconds, topicReady, trackNames, transferAction,
  type AgendaItem, type StudyAction, type StudySnapshot, type Workspace,
} from "../lib/ignat-core";
import { Editors } from "./ignat-editors";
import {AppearanceSettings} from "./ignat-appearance";
import {DEFAULT_THEME, THEME_KEY, PENDING_THEME_KEY, isTheme, resolveTheme, themeInfo, type Theme} from "../lib/ignat-themes";
import { PlannerView, RouteQuick } from "./ignat-adaptive";
import {AssistantView,AuthorQuote} from "./ignat-assistant";
import { KnowledgeView, KnowledgeDetail, MasteryEditor } from "./ignat-knowledge";
import { masteryQueue } from "../lib/ignat-knowledge";
import { ActiveDock, JournalView, ResultsView, StudyTimeView, TimerCard, ToolEditor } from "./ignat-tools";
import { AgendaRow, DateToolbar, DayBadge, DayBlocks, Empty, IconButton, LoadLabels, Ring, SectionTitle, Select, SheetDialog, SubjectIcon, SubjectOptions, WeekChart, WeekStrip, WeekToolbar, entryTag, openItem, priorityNames, plannedRest, matchesSubject, type DateNav, type Open, type Save, type Shared, type Sheet, type View } from "./ignat-ui";

const tabs = [
  {id:"today",label:"Сегодня",icon:ListChecks,group:"plan"},
  {id:"calendar",label:"Календарь",icon:CalendarDays,group:"plan"},
  {id:"planner",label:"Пересчёт плана",icon:CalendarClock,group:"plan"},
  {id:"webinars",label:"Вебинары",icon:Play,group:"plan"},
  {id:"practice",label:"Практикумы",icon:BookOpen,group:"plan"},
  {id:"time",label:"Учебное время",icon:Timer,group:"track"},
  {id:"journal",label:"Ошибки и повторы",icon:NotebookPen,group:"track"},
  {id:"knowledge",label:"Карта знаний",icon:MapIcon,group:"track"},
  {id:"plan",label:"Прогресс и пробники",icon:Activity,group:"track"},
  {id:"assistant",label:"Помощник",icon:MessageSquare,group:"track"},
] as const;
type CalendarMode="day"|"week"|"month"|"backlog";
type Toast={text:string;undo?:StudyAction};
const viewTitle:Record<View,string>={today:"Сегодня",calendar:"Календарь",planner:"Пересчёт плана",knowledge:"Карта знаний",webinars:"Вебинары",practice:"Практикумы",time:"Учебное время",journal:"Ошибки и повторы",plan:"Прогресс и пробники",assistant:"Помощник"};
const dateLong=(date:string)=>formatDay(date,{weekday:"long",day:"numeric",month:"long",year:"numeric"});
const futureDay=(day:string)=>day<studyPlan.start?studyPlan.start:day;

export default function Ignat({initialDay}:{initialDay:string}){
  const [today,setToday]=useState(initialDay);
  const [activeDay,setActiveDay]=useState(()=>futureDay(initialDay));
  const [view,setView]=useState<View>("today");
  const [calendarMode,setCalendarMode]=useState<CalendarMode>("day");
  const [snapshot,setSnapshot]=useState<StudySnapshot>(()=>({revision:0,state:emptyWorkspace()}));
  const [status,setStatus]=useState<"loading"|"ready"|"error">("loading");
  const [hasSnapshot,setHasSnapshot]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [toast,setToast]=useState<Toast|null>(null);
  const [sheet,setSheet]=useState<Sheet|null>(null);
  const [theme,setTheme]=useState<Theme>(DEFAULT_THEME);
  const [themeLoaded,setThemeLoaded]=useState(false);
  const [pendingTheme,setPendingTheme]=useState<{theme:Theme;onlyIfUnset?:boolean}|null>(null);
  const [themeSyncError,setThemeSyncError]=useState(false);
  const cachedTheme=useRef<Theme|null>(null);
  const migrationTried=useRef(false);
  const [appearanceOpen,setAppearanceOpen]=useState(false);
  const [mobileMore,setMobileMore]=useState(false);
  const inFlight=useRef(false);
  const snapshotAvailable=useRef(false);
  const lastToday=useRef(initialDay);
  const state=snapshot.state;
  const items=useMemo(()=>hasSnapshot?allAgenda(state):[],[state,hasSnapshot]);
  const pastItems=useMemo(()=>items.filter(i=>i.day<today&&i.priority==="required"&&!i.checked&&!i.skipped),[items,today]);
  const maxDay=[studyPlan.finish,today,items.at(-1)?.day??""].sort().at(-1)!;
  const locked=status!=="ready"||saving;
  const due=masteryQueue(state).filter(r=>r.due&&r.due<=today).length+pendingReviews(state,today).length+reviewQueue(state).filter(q=>q.due<=today&&topicReady(state,q.topic)).length;
  const accept=useCallback((next:StudySnapshot)=>{
    if(!next||!Number.isSafeInteger(next.revision)||next.revision<0||!next.state||typeof next.state!=="object"||!next.state.marks||!next.state.schedule)throw new Error("Некорректный ответ сервера.");
    setSnapshot(current=>next.revision>=current.revision?next:current);
    snapshotAvailable.current=true;setHasSnapshot(true);
  },[]);

  const refresh=useCallback(async()=>{
    if(inFlight.current)return;
    try{
      const result=await fetch("/api/study",{cache:"no-store"});
      if(!result.ok)throw new Error("load");
      accept(await result.json() as StudySnapshot);
      setStatus("ready");setThemeSyncError(false);
    }catch{setStatus("error")}
  },[accept]);
  useEffect(()=>{
    const onHash=()=>{const candidate=window.location.hash.slice(1);if(tabs.some(t=>t.id===candidate))setView(candidate as View);else if(!candidate||candidate==="week")setView("today")};
    const onFocus=()=>{if(document.visibilityState!=="visible")return;const current=dateAt(),previous=lastToday.current;if(current!==previous){lastToday.current=current;setToday(current);setActiveDay(day=>day===futureDay(previous)?futureDay(current):day)}void refresh()};
    const onKey=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();if(!snapshotAvailable.current||document.querySelector("dialog[open]"))return;setError("");setSheet({type:"search"});setMobileMore(false)}};
    const setStoredTheme=(value:unknown)=>setTheme(resolveTheme(value));
    try{
      const cached=localStorage.getItem(THEME_KEY),pending=localStorage.getItem(PENDING_THEME_KEY);
      if(isTheme(cached)){cachedTheme.current=cached;setStoredTheme(cached)}
      if(isTheme(pending)){setStoredTheme(pending);setPendingTheme({theme:pending})}
    }catch{}
    setThemeLoaded(true);
    const onStorage=(event:StorageEvent)=>{if(event.key===THEME_KEY||event.key===null)setStoredTheme(event.newValue)};
    window.addEventListener("storage",onStorage);
    onHash();void refresh();window.addEventListener("hashchange",onHash);window.addEventListener("focus",onFocus);document.addEventListener("visibilitychange",onFocus);window.addEventListener("keydown",onKey);
    const poll=window.setInterval(onFocus,45000);
    return()=>{window.removeEventListener("hashchange",onHash);window.removeEventListener("focus",onFocus);document.removeEventListener("visibilitychange",onFocus);window.removeEventListener("keydown",onKey);window.clearInterval(poll);window.removeEventListener("storage",onStorage)};
  },[refresh]);
  useEffect(()=>{
    if(!themeLoaded)return;
    document.documentElement.dataset.theme=theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content",themeInfo(theme).browserColor);
  },[theme,themeLoaded]);
  function chooseTheme(next:Theme){
    setTheme(next);setThemeSyncError(false);migrationTried.current=true;
    setPendingTheme({theme:next});
    // Cache the choice and an offline write; application data is never replaced.
    try{localStorage.setItem(THEME_KEY,next);localStorage.setItem(PENDING_THEME_KEY,next)}catch{}
  }
  useEffect(()=>{
    if(!themeLoaded||!hasSnapshot||pendingTheme)return;
    if(isTheme(state.appearanceTheme)){
      migrationTried.current=true;setTheme(state.appearanceTheme);
      try{localStorage.setItem(THEME_KEY,state.appearanceTheme)}catch{}
    }else if(status==="ready"&&!migrationTried.current){
      migrationTried.current=true;
      if(cachedTheme.current)setPendingTheme({theme:cachedTheme.current,onlyIfUnset:true});
    }
  },[themeLoaded,hasSnapshot,pendingTheme,state.appearanceTheme,status]);
  function openAppearance(){
    setSheet(null);setMobileMore(false);setError("");setAppearanceOpen(true);
  }
  useEffect(()=>{if(!toast)return;const id=window.setTimeout(()=>setToast(null),toast.undo?9500:4500);return()=>window.clearTimeout(id)},[toast]);

  const save:Save=async(action)=>{
    if(status!=="ready"||inFlight.current)return false;
    inFlight.current=true;setSaving(true);setError("");
    const before=state;
    try{
      const result=await fetch("/api/study",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(action)});
      const body=await result.json() as StudySnapshot&{error?:string};
      if(!result.ok)throw new Error(body.error??"Изменение не сохранилось.");
      accept(body);setStatus("ready");
      if(action.type==="appearance")return true;
      let text="Сохранено",undo:StudyAction|undefined;
      if(action.type==="mark"||action.type==="extra"){
        text=action.value?"Отметка сохранена":"Отметка снята";
        if(!(action.type==="mark"&&!action.value&&action.field==="watched"&&lessonById(before,action.id)&&lessonMarks(before,lessonById(before,action.id)!).homework))undo={...action,value:!action.value};
      }else if(action.type==="schedule"||action.type==="moveBlock")text="Календарь обновлён";
      else if(action.type==="replan")text="Новый график сохранён";
      else if(action.type==="undoReplan")text="Прежний график восстановлен";
      else if(action.type==="knowledge")text="Самооценка сохранена";
      else if(action.type==="mastery")text="Результат проверки урока сохранён";
      else if(action.type==="lessonDifficulty")text="Оценка сложности сохранена";
      else if(action.type==="restoreBackup")text="Недостающие данные восстановлены";
      else if(action.type==="timerStart")text="Таймер запущен";
      else if(action.type==="timerControl")text=action.command==="stop"?"Учебная сессия сохранена":action.command==="pause"?"Таймер на паузе":action.command==="resume"?"Занятие продолжено":"Таймер сброшен";
      else if(action.type==="logTime")text="Учебное время записано";
      else if(action.type==="weakTopic")text="Тема сохранена в журнале";
      else if(action.type==="mockResult")text="Результат пробника сохранён";
      else if(action.type==="yptTotal")text="Итог YPT сохранён";
      setToast({text,undo});return true;
    }catch(issue){setError(issue instanceof Error&&issue.message!=="Failed to fetch"?issue.message:"Связь прервалась. Попробуй снова.");return false}
    finally{inFlight.current=false;setSaving(false)}
  };
  // Coalesce rapid selections. A failed offline write remains queued until
  // reconnect or explicit retry; it never silently claims to be synced.
  useEffect(()=>{
    if(!pendingTheme||status!=="ready"||saving||themeSyncError)return;
    const requested=pendingTheme;
    const timer=window.setTimeout(async()=>{
      if(inFlight.current)return;
      const ok=await save({type:"appearance",theme:requested.theme,onlyIfUnset:requested.onlyIfUnset});
      if(!ok){setThemeSyncError(true);return}
      setPendingTheme(current=>{
        if(current!==requested)return current;
        try{if(localStorage.getItem(PENDING_THEME_KEY)===requested.theme)localStorage.removeItem(PENDING_THEME_KEY)}catch{}
        return null;
      });
    },260);
    return()=>window.clearTimeout(timer);
  },[pendingTheme,status,saving,themeSyncError]);
  const open:Open=(next)=>{if(!snapshotAvailable.current)return;setError("");setMobileMore(false);setSheet(next)};
  const close=()=>{setSheet(null);setError("")};
  function choose(day:string){if(/^20\d{2}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day+"T00:00:00Z"))&&new Date(day+"T00:00:00Z").toISOString().slice(0,10)===day)setActiveDay([studyPlan.start,day,maxDay].sort()[1])}
  function navigate(next:View,day?:string){
    if(day)choose(day);else if(next==="today")setActiveDay(futureDay(today));
    setView(next);setMobileMore(false);setSheet(null);setAppearanceOpen(false);setError("");
    if(window.location.hash!=="#"+next)window.location.hash=next;
    window.scrollTo({top:0,behavior:"instant"});
  }
  function begin(entry?:AgendaItem){
    if(locked)return;
    if(state.timer){if(entry&&entry.id!==state.timer.entryId)setToast({text:"Сначала сохрани текущее занятие."});open({type:"focus"});return}
    if(!entry){open({type:"startTimer"});return}
    void save({type:"timerStart",id:crypto.randomUUID(),entryId:entry.id,subject:entry.subject,title:(entry.kind==="homework"?"ДЗ · ":"")+entry.title});
  }
  const shared:Shared={state,items,today,revision:snapshot.revision,locked,save,open,begin};
  const dates:DateNav={day:activeDay,today,maxDay,choose};
  const openBacklog=()=>{setCalendarMode("backlog");navigate("calendar")};
  const head=view==="today"&&activeDay!==today?"План дня":viewTitle[view];
  const countdown=Math.max(0,Math.ceil((Date.parse(studyPlan.theoryEnd)-Date.parse(today))/86400000));
  const detailEntry=sheet?.type==="blockDetail"?items.find(i=>i.id===sheet.id):undefined;
  const detailLesson=sheet?.type==="lessonDetail"?lessonById(state,sheet.id):undefined;
  const showSheet=sheet!==null||appearanceOpen;

  return <div className={"shell"+(state.timer?" has-timer":"")}>
    <aside className="sidebar">
      <a className="brand" href="#today" onClick={e=>{e.preventDefault();navigate("today")}}><img src="/favicon.svg" width="44" height="44" alt=""/><span><strong>Игнат<span className="brand-dot">.</span></strong><small>Мой путь к ЕГЭ</small></span></a>
      <div className="rail-content">
        <div className="rail-section"><p>ПОДГОТОВКА</p><nav aria-label="Подготовка">{tabs.filter(t=>t.group==="plan").map(t=><a key={t.id} href={"#"+t.id} className={view===t.id?"selected":""} aria-current={view===t.id?"page":undefined} onClick={e=>{e.preventDefault();if(t.id==="calendar")setCalendarMode("day");navigate(t.id)}}><t.icon size={19}/><span>{t.label}</span></a>)}</nav></div>
        <div className="rail-section"><p>КОНТРОЛЬ</p><nav aria-label="Контроль">{tabs.filter(t=>t.group==="track").map(t=><a key={t.id} href={"#"+t.id} className={view===t.id?"selected":""} aria-current={view===t.id?"page":undefined} onClick={e=>{e.preventDefault();navigate(t.id)}}><t.icon size={19}/><span>{t.label}</span>{t.id==="journal"&&due>0&&<b className="nav-count">{due}</b>}</a>)}</nav></div>
      </div>
      <button className="rail-shortcut" disabled={!hasSnapshot} onClick={()=>open({type:"search"})}><Search size={17}/> Быстрый поиск <kbd>Ctrl K</kbd></button>
      <div className="rail-bottom"><button className="milestone" onClick={()=>navigate("plan")}><div><Flag size={16}/> МАРШРУТ 2027</div><strong>{countdown}<small> дн.</small></strong><span>До рубежа теории</span><div className="milestone-dates"><span>{formatDay(studyPlan.theoryEnd)} · теория</span><span>{formatDay(studyPlan.finish)} · финал</span></div></button><button className="theme-toggle" aria-label="Настройки оформления" onClick={openAppearance}><Palette size={19}/><span className="theme-toggle-copy"><strong>Оформление</strong><small>{themeInfo(theme).name}</small></span></button></div>
      <div className="mobile-header-actions"><IconButton label="Помощник" pressed={view==="assistant"} onClick={()=>navigate("assistant")}><MessageSquare size={20}/></IconButton><IconButton label="Поиск" disabled={!hasSnapshot} onClick={()=>open({type:"search"})}><Search size={20}/></IconButton><IconButton label="Настройки оформления" onClick={openAppearance}><Palette size={20}/></IconButton></div>
    </aside>
    <nav className="mobile-nav" aria-label="Мобильная навигация">
      {(["today","calendar","webinars","journal"] as View[]).map(id=>{const t=tabs.find(t=>t.id===id)!;return <a key={id} className={view===id?"selected":""} href={"#"+id} onClick={e=>{e.preventDefault();if(id==="calendar")setCalendarMode("day");navigate(id)}}><t.icon size={21}/><span>{id==="journal"?"Журнал":t.label}</span>{id==="journal"&&due>0&&<i className="nav-dot"/>}</a>})}
      <button className={mobileMore||["practice","time","plan","planner","knowledge","assistant"].includes(view)?"selected":""} onClick={()=>setMobileMore(!mobileMore)} aria-expanded={mobileMore}><Ellipsis size={23}/><span>Ещё</span></button>
    </nav>
    {mobileMore&&<div className="mobile-menu panel">{tabs.filter(t=>["planner","practice","time","knowledge","plan","assistant"].includes(t.id)).map(t=><button key={t.id} onClick={()=>navigate(t.id)}><t.icon size={20}/>{t.label}</button>)}<button onClick={openAppearance}><Palette size={20}/> Настройки оформления</button></div>}
    <main className="main">
      <header className="topline"><div><p className="eyebrow">ЛИЧНЫЙ УЧЕБНЫЙ ШТАБ <span>·</span> ЕГЭ 2027</p><h1>{head}</h1>{view==="today"?<p className="header-date">{dateLong(activeDay)} {hasSnapshot&&<DayBadge day={activeDay} entries={items.filter(i=>i.day===activeDay)}/>}</p>:<p className="header-date">{view==="webinars"?"Каталог записей, ДЗ и закладки":view==="calendar"?"Распределяй занятия и следи за нагрузкой":view==="planner"?"Сценарии, сроки и безопасное изменение дат":view==="knowledge"?"Реальное владение темами, а не только просмотр":view==="practice"?"Обязательное закрепление и дополнительные практикумы":view==="time"?"План и фактическое время по предметам":view==="journal"?"Твои ошибки, формулы и интервальные повторения":view==="assistant"?"Учебный помощник, вопросы и истории великих людей":"Реальные результаты и контроль маршрута"}</p>}</div>
        <div className="top-actions"><span className={"sync "+status} role="status" title={status==="ready"?"Личные данные загружены":status==="error"?"Нет синхронизации":"Загрузка личных данных"}>{status==="error"?<CircleAlert size={16}/>:saving||status==="loading"?<Clock3 size={16}/>:<CloudCheck size={16}/>}<span>{status==="loading"?"Загрузка":status==="error"?"Нет связи":saving?"Сохраняю…":"Синхронизировано"}</span></span><IconButton className="desktop-search" label="Быстрый поиск (Ctrl+K)" disabled={!hasSnapshot} onClick={()=>open({type:"search"})}><Search size={20}/></IconButton>{view==="webinars"&&<button className="button primary" disabled={locked} onClick={()=>open({type:"lesson",day:activeDay})}><Plus size={17}/> Вебинар</button>}</div>
      </header>
      {status==="error"&&hasSnapshot&&<div role="alert" className="notice"><CircleAlert size={18}/><span>Нет связи. Показана последняя загруженная версия личного плана; изменения отключены.</span><button className="button subtle" onClick={refresh}>Повторить</button></div>}
      {!hasSnapshot&&<section className="panel"><Empty title={status==="loading"?"Загружаем твой план":"Личный план пока недоступен"} text={status==="loading"?"Подождём актуальные даты и отметки, чтобы не показать неверное расписание.":"Не удалось загрузить личные даты и отметки. Исходный календарь не показывается вместо твоего плана; проверь подключение."}>{status==="error"&&<button className="button primary" onClick={refresh}>Повторить</button>}</Empty></section>}
      {error&&!showSheet&&<div role="alert" className="notice"><CircleAlert size={18}/><span>{error}</span><IconButton label="Закрыть сообщение" onClick={()=>setError("")}><X size={18}/></IconButton></div>}
      {hasSnapshot&&<>{view==="today"&&<TodayView shared={shared} dates={dates} pastItems={pastItems} due={due} navigate={navigate} openBacklog={openBacklog}/>}
      {view==="calendar"&&<CalendarView shared={shared} dates={dates} mode={calendarMode} setMode={setCalendarMode} pastItems={pastItems} onPlanner={()=>navigate("planner")}/>}
      {view==="planner"&&<PlannerView shared={shared} key={status==="loading"?"loading":"ready"}/>}
      {view==="knowledge"&&<KnowledgeView shared={shared}/>}
      {view==="webinars"&&<WebinarList shared={shared}/>}
      {view==="practice"&&<PracticeView shared={shared} dates={dates}/>}
      {view==="time"&&<StudyTimeView shared={shared} day={activeDay} maxDay={maxDay} choose={choose}/>}
      {view==="journal"&&<JournalView shared={shared}/>}
      {view==="plan"&&<ResultsView shared={shared} onPlanner={()=>navigate("planner")} onJournal={()=>navigate("journal")}/>}
      {view==="assistant"&&<AssistantView shared={shared} navigate={navigate}/>}</>}
    </main>
    {hasSnapshot&&<ActiveDock shared={shared}/>}
    {toast&&!showSheet&&<div className="toast" role="status"><CircleCheck size={19}/><span>{toast.text}</span>{toast.undo&&<button onClick={()=>void save(toast.undo!)} disabled={locked}>Отменить</button>}<IconButton label="Закрыть уведомление" onClick={()=>setToast(null)}><X size={16}/></IconButton></div>}
    {appearanceOpen&&<SheetDialog title="Настройки · Оформление" close={()=>setAppearanceOpen(false)} wide><AppearanceSettings theme={theme} choose={chooseTheme} close={()=>setAppearanceOpen(false)} syncState={pendingTheme?(status!=="ready"||themeSyncError?"offline":"saving"):isTheme(state.appearanceTheme)?"synced":"local"} retry={()=>{setThemeSyncError(false);void refresh()}}/></SheetDialog>}
    {hasSnapshot&&!appearanceOpen&&sheet&&<SheetDialog key={sheet.type+("id" in sheet?"-"+sheet.id:"")+("entryId" in sheet?"-"+sheet.entryId:"")} title={sheetTitle(sheet)} close={close} wide={sheet.type==="lessonDetail"||sheet.type==="search"||sheet.type==="knowledgeDetail"}>
      {error&&<div className="notice" role="alert"><CircleAlert size={18}/>{error}</div>}
      {detailLesson&&sheet.type==="lessonDetail"?<LessonDetails id={detailLesson.id} entryId={sheet.entryId} selectedDay={activeDay} shared={shared}/>:detailEntry?<BlockDetails entry={detailEntry} shared={shared} close={close}/>:sheet.type==="lesson"||sheet.type==="schedule"||sheet.type==="reserve"?<Editors mode={sheet} {...{state,locked,close,save}}/>:sheet.type==="knowledgeDetail"?<KnowledgeDetail shared={shared} id={sheet.id}/>:sheet.type==="search"?<SearchView shared={shared} navigate={navigate} selectDate={day=>{setCalendarMode("day");navigate("calendar",day)}}/>:<ToolEditor mode={sheet} shared={shared} close={close}/>}
    </SheetDialog>}
  </div>
}

function sheetTitle(sheet:Sheet){
  const titles:Record<Sheet["type"],string>={lesson:"Новый вебинар",schedule:"Дата и длительность",reserve:"Резервное окно",lessonDetail:"Карточка вебинара",blockDetail:"Карточка практикума",move:"Перенос занятия",logTime:"Запись учебного времени",startTimer:"Новое занятие",focus:"Режим фокуса",ypt:"Импорт итога YPT",weak:"Слабая тема",mock:"Результат пробника",custom:"Свой практикум",search:"Быстрый поиск",knowledgeDetail:"Раздел карты знаний"};
  return titles[sheet.type];
}
function TodayView({shared,dates,pastItems,due,navigate,openBacklog}:{shared:Shared;dates:DateNav;pastItems:AgendaItem[];due:number;navigate:(v:View,d?:string)=>void;openBacklog:()=>void}){
  const {state,items,today,locked,open,begin}=shared;
  const day=dates.day, entries=items.filter(i=>i.day===day);
  const [filter,setFilter]=useState("all");
  const [homeSettings,setHomeSettings]=useState(false);
  const [homePanels,setHomePanels]=useState({timer:true,route:true,rhythm:true,control:true});
  useEffect(()=>{
    try{const saved=localStorage.getItem("ignat-home-panels");if(saved){const data=JSON.parse(saved);setHomePanels(old=>({...old,...Object.fromEntries(Object.entries(data).filter(([k,v])=>k in old&&typeof v==="boolean"))}))}}catch{}
  },[]);
  function togglePanel(key:keyof typeof homePanels){
    const next={...homePanels,[key]:!homePanels[key]};setHomePanels(next);
    try{localStorage.setItem("ignat-home-panels",JSON.stringify(next))}catch{}
  }
  const p=studyProgress(entries), load=dayLoad(entries);
  const next=entries.find(i=>i.priority==="required"&&isActionable(i));
  const reserved=entries.find(i=>i.priority==="reserved"&&!i.checked&&!i.skipped&&i.kind==="reserve");
  const actual=sumSeconds(dayActual(state,day));
  const blocked=entries.filter(i=>i.priority==="required"&&!i.checked&&!i.skipped&&i.blocked);
  const rest=plannedRest(day,entries);
  const nextStudy=items.find(i=>i.day>day&&!i.checked&&!i.skipped&&i.priority!=="optional");
  return <div className="today-view">
    <div className="toolbar-spread today-toolbar"><DateToolbar {...dates}/><div className="button-group"><IconButton label="Настроить главную страницу" pressed={homeSettings} onClick={()=>setHomeSettings(!homeSettings)}><SlidersHorizontal size={18}/></IconButton>{!rest&&<button className="button subtle" disabled={locked} onClick={()=>open({type:"custom",day})}><CalendarPlus size={17}/> Свой блок</button>}</div></div>
    {homeSettings&&<section className="panel home-settings"><div><strong>Что показывать на главной</strong><p className="quiet">Настройка сохраняется в этом браузере. Занятия и мысль дня остаются видимыми.</p></div><div className="home-settings-options">{([["timer","Таймер"],["route","Рубежи и пересчёт"],["rhythm","График недели"],["control","Контроль ошибок"]] as const).map(([key,label])=><label key={key} className="check-label"><input type="checkbox" checked={homePanels[key]} onChange={()=>togglePanel(key)}/><span>{label}</span></label>)}</div><button className="text-button fit" onClick={()=>setHomeSettings(false)}>Готово</button></section>}
    <WeekStrip start={monday(day)} {...dates} items={items}/>
    <div className="dashboard-grid">
      <div className="dashboard-primary">
        <section className="daily-hero">
          <div className="hero-copy"><div className="hero-top"><span className="hero-kicker"><i/>{rest?"ПЕРЕДЫШКА":next?"СЛЕДУЮЩИЙ ШАГ":p.total>0&&p.done===p.total?"ПЛАН ВЫПОЛНЕН":"ПЛАН ДНЯ"}</span><span className="hero-count">{p.total?p.done+" из "+p.total+" обязательных":"Без обязательных блоков"}</span></div>
          {next?<><h2>{next.kind==="homework"?"ДЗ · ":""}{next.title}</h2><div className="hero-tags"><span><SubjectIcon subject={next.subject} size={15}/>{trackNames[next.subject]}</span><span><Clock3 size={16}/>{minutesLabel(next.minutes)}</span><span>{entryTag(next)}</span></div><div className="hero-actions"><button className="button hero-button" disabled={locked} onClick={()=>begin(next)}><Play size={18} fill="currentColor"/>{state.timer?.entryId===next.id?"Продолжить занятие":"Начать занятие"}</button><button className="button hero-outline" onClick={()=>openItem(next,open)}>Подробнее</button></div></>:
          <><h2>{rest?"Свободный день по плану":p.total>0&&p.done===p.total?"Основное выполнено":blocked.length?"Остались связанные блоки":reserved?"Здесь зарезервировано время":"Свободное окно"}</h2><p>{rest?"На эту дату занятия не назначены. Отдых — тоже часть подготовки.":blocked.length?"Сначала закрой предыдущий вебинар, ДЗ или пробник.":reserved?"Заполни окно, когда появится точная запись курса.":"Дополнительная практика — только по желанию."}</p>{rest&&nextStudy&&<button className="button hero-button" onClick={()=>dates.choose(nextStudy.day)}>К плану на {formatDay(nextStudy.day)}</button>}{reserved&&!rest&&<button className="button hero-button" onClick={()=>openItem(reserved,open)}>Заполнить резерв</button>}{blocked.length>0&&pastItems.length>0&&<button className="button hero-button" onClick={openBacklog}>К незакрытым блокам</button>}</>}
          </div><div className="theme-hero-art" aria-hidden="true"/><div className="hero-line" aria-hidden="true"/>
        </section>
        <div className="task-heading"><div><h2>Занятия на {formatDay(day,{day:"numeric",month:"long"})}</h2><p>Вебинары — целиком. ДЗ — отдельным блоком.</p></div><Select label="Предмет дня" value={filter} change={setFilter}><option value="all">Все предметы</option><SubjectOptions/></Select></div>
        <DayBlocks entries={entries} day={day} shared={shared} filter={filter}/>
        <AuthorQuote day={today} onMore={()=>navigate("assistant")}/>
        {pastItems.length>0&&<section className="panel backlog-mini"><SectionTitle title="Незакрытые блоки" sub="Из предыдущих учебных дней, только обязательное."><button className="text-button" onClick={openBacklog}>Все {pastItems.length}</button></SectionTitle>{pastItems.slice(0,3).map(entry=><AgendaRow entry={entry} key={entry.id} shared={shared} showDate compact/>)}</section>}
      </div>
      <aside className="dashboard-secondary">
        <section className="panel day-score"><div className="small-head"><span className="card-icon"><Activity size={18}/></span><h2>День в цифрах</h2></div><div className="day-score-main"><Ring done={p.done} total={p.total}/><div><strong>{p.total?p.done+" / "+p.total:"—"}</strong><p>{p.total?"обязательных блоков":"нет обязательных блоков"}</p><span className="quiet">{p.total&&p.done===p.total?"Основное закрыто":p.total?"Не спеши, двигайся по шагам":"Учебной цели нет"}</span></div></div>
          <div className="day-stat-lines"><div><span>План основы</span><b>{minutesLabel(p.minutes)}</b></div><div><span>Осталось по плану</span><b>{minutesLabel(p.minutes-p.doneMinutes)}</b></div><div className="fact"><span>Записанный факт</span><b>{actualLabel(actual)}</b></div>{load.reserved>0&&<div><span>Резерв</span><b>{minutesLabel(load.reserved)}</b></div>}{load.optional>0&&<div><span>Дополнительно</span><b>{minutesLabel(load.optional)}</b></div>}</div>
          <div className="day-limit"><span><Clock3 size={15}/> {rest?"Свободный день":"Потолок "+minutesLabel(Math.min(dayLimit(day),state.plannerPreferences?.dailyMinutes??540))}</span><span>{load.total>Math.min(dayLimit(day),state.plannerPreferences?.dailyMinutes??540)?"Перегруз":rest?"Без плана":"Не цель"}</span></div>
          {day<=today&&<button className="button subtle stretch" disabled={locked} onClick={()=>open({type:"logTime",day})}><Plus size={17}/> Записать время</button>}
          <button className="text-button stretch" onClick={()=>navigate("time",day)}>Вся статистика</button>
        </section>
        {homePanels.timer&&<TimerCard shared={shared}/>}
        {(homePanels.route||homePanels.rhythm||homePanels.control)&&<details className="panel dashboard-extras">
          <summary><span><Activity size={19}/> Ритм и контроль</span><ChevronDown size={18}/></summary>
          <div className="dashboard-extras-content">
            {homePanels.route&&<RouteQuick shared={shared} navigate={navigate}/>}
        {homePanels.rhythm&&<section className="panel padded rhythm"><div className="small-head"><span className="card-icon"><CalendarDays size={18}/></span><h2>Ритм недели</h2></div><WeekChart state={state} items={items} start={monday(day)} today={today} choose={dates.choose}/></section>}
        {homePanels.control&&<section className="panel control-card"><div className="small-head"><span className="card-icon"><NotebookPen size={18}/></span><h2>На контроле</h2></div><button className="control-row" onClick={openBacklog}><span><CalendarClock size={19}/> Незакрытые блоки</span><b className={pastItems.length?"count attention":"count"}>{pastItems.length}</b></button><button className="control-row" onClick={()=>navigate("journal")}><span><RotateCcw size={19}/> Повторить сегодня</span><b className={due?"count attention":"count"}>{due}</b></button><button className="text-button" disabled={locked} onClick={()=>open({type:"weak"})}><Plus size={17}/> Записать ошибку</button></section>}
          </div>
        </details>}
      </aside>
    </div>
  </div>
}
function CalendarView({shared,dates,mode,setMode,pastItems,onPlanner}:{shared:Shared;dates:DateNav;mode:CalendarMode;setMode:(m:CalendarMode)=>void;pastItems:AgendaItem[];onPlanner:()=>void}){
  const {items,state,today,locked,open}=shared;
  const [filter,setFilter]=useState("all");
  const [limit,setLimit]=useState(25);
  const start=monday(dates.day);
  const week=items.filter(i=>i.day>=start&&i.day<=addDays(start,6));
  const load=dayLoad(week), dayItems=items.filter(i=>i.day===dates.day);
  return <div className="work-stack">
    <div className="toolbar-spread"><div className="segments view-segments" aria-label="Вид календаря">{([{id:"day",label:"День"},{id:"week",label:"Неделя"},{id:"month",label:"Месяц"},{id:"backlog",label:"Хвосты"}] as const).map(m=><button key={m.id} aria-pressed={mode===m.id} onClick={()=>{setMode(m.id);setLimit(25)}}>{m.label}{m.id==="backlog"&&pastItems.length>0&&<span className="mini-count">{pastItems.length}</span>}</button>)}</div><div className="button-group"><button className="button subtle" onClick={onPlanner}><CalendarClock size={17}/> Пересчёт</button><button className="button primary" disabled={locked} onClick={()=>open({type:"custom",day:dates.day})}><Plus size={17}/> Практикум</button></div></div>
    {mode==="backlog"?<><div className="panel padded backlog-intro"><div><h2>Незакрытое по плану · {pastItems.length}</h2><p>Здесь только обязательные блоки с прошедшей датой. Резервные и необязательные занятия не считаются долгом. Переноси занятия только в подходящие окна.</p></div><Select label="Предмет" value={filter} change={setFilter}><option value="all">Все предметы</option><SubjectOptions/></Select></div><div className="panel rows">{pastItems.filter(i=>matchesSubject(i,filter)).slice(0,limit).map(i=><AgendaRow entry={i} key={i.id} shared={shared} showDate/>)}{pastItems.filter(i=>matchesSubject(i,filter)).length===0&&<Empty icon={CircleCheck} title="Нет незакрытых блоков" text="По этому фильтру всё в порядке."/>}</div>{pastItems.filter(i=>matchesSubject(i,filter)).length>limit&&<button className="button subtle more" onClick={()=>setLimit(n=>n+30)}>Показать ещё</button>}</>:
      mode==="month"?<MonthCalendar shared={shared} dates={dates} selectDay={d=>{dates.choose(d);setMode("day")}}/>:
      <><WeekToolbar start={start} {...dates}/><WeekStrip start={start} {...dates} items={items}/><div className="panel week-overview"><div><h2>Комплект недели</h2><p className="quiet">{studyProgress(week).done} из {studyProgress(week).total} обязательных блоков готово</p></div><LoadLabels load={load}/></div>
      {mode==="day"?<><SectionTitle title={formatDay(dates.day,{weekday:"long",day:"numeric",month:"long"})} sub={plannedRest(dates.day,dayItems)?"Свободный день по плану":"Лимит "+minutesLabel(Math.min(dayLimit(dates.day),state.plannerPreferences?.dailyMinutes??540))}><DayBadge day={dates.day} entries={dayItems}/>{dayLimit(dates.day)>0&&<button className="button subtle" disabled={locked} onClick={()=>open({type:"lesson",day:dates.day})}><Plus size={17}/> Вебинар</button>}</SectionTitle><DayBlocks entries={dayItems} day={dates.day} shared={shared}/></>:
        <div className="week-list">{Array.from({length:7},(_,i)=>addDays(start,i)).filter(d=>d>=studyPlan.start&&d<=dates.maxDay).map(d=>{
          const entries=week.filter(i=>i.day===d);
          const main=entries.filter(i=>i.priority==="required");
          const p=studyProgress(entries),rest=plannedRest(d,entries);
          return <section className="panel week-day-card" key={d}><div className="week-card-head"><div><button className="text-button date-heading" onClick={()=>{dates.choose(d);setMode("day")}}>{formatDay(d,{weekday:"long",day:"numeric",month:"short"})}</button><small>{rest?"Отдых":(shifted(d)?"ПВЗ · ":"")+minutesLabel(dayLoad(entries).total)+" всего"}</small></div><span className="pill">{p.total?p.done+" / "+p.total:"—"}</span></div>{main.length?main.map(i=><AgendaRow key={i.id} entry={i} shared={shared} compact/>):<p className="quiet small-pad">{rest?"Свободный день":"Нет обязательных блоков"}</p>}{entries.filter(i=>i.priority!=="required").length>0&&<button className="text-button" onClick={()=>{dates.choose(d);setMode("day")}}>Резерв и дополнительные · {entries.filter(i=>i.priority!=="required").length}</button>}</section>
        })}</div>}</>}
  </div>
}
function MonthCalendar({shared,dates,selectDay}:{shared:Shared;dates:DateNav;selectDay:(d:string)=>void}){
  const first=dates.day.slice(0,7)+"-01", cursor=monday(first);
  const nextDate=new Date(first+"T00:00:00Z");nextDate.setUTCMonth(nextDate.getUTCMonth()+1);const next=nextDate.toISOString().slice(0,10);
  const prevDate=new Date(first+"T00:00:00Z");prevDate.setUTCMonth(prevDate.getUTCMonth()-1);const prev=prevDate.toISOString().slice(0,10);
  const last=addDays(next,-1);
  const monthItems=shared.items.filter(i=>i.day>=first&&i.day<=last);
  const max=Math.max(1,...Array.from({length:Number(last.slice(-2))},(_,i)=>dayLoad(monthItems.filter(x=>x.day===addDays(first,i))).total));
  const days=Array.from({length:42},(_,i)=>addDays(cursor,i)).filter(d=>d<=addDays(monday(last),6));
  return <><div className="toolbar-spread"><div className="pager"><IconButton label="Предыдущий месяц" disabled={first<=studyPlan.start.slice(0,7)+"-01"} onClick={()=>dates.choose(prev)}><ChevronLeft size={19}/></IconButton><strong className="month-label">{formatDay(first,{month:"long",year:"numeric"})}</strong><IconButton label="Следующий месяц" disabled={next>dates.maxDay} onClick={()=>dates.choose(next)}><ChevronRight size={19}/></IconButton></div><button className="button subtle" onClick={()=>dates.choose(dates.today)}>Текущий месяц</button></div><div className="panel week-overview"><h2>Нагрузка месяца</h2><LoadLabels load={dayLoad(monthItems)}/></div>
    <div className="panel month-calendar"><div className="month-weekdays">{["Пн","Вт","Ср","Чт","Пт","Сб","Вс"].map(d=><span key={d}>{d}</span>)}</div><div className="month-grid">{days.map(d=>{
      const rows=shared.items.filter(i=>i.day===d), p=studyProgress(rows), load=dayLoad(rows), disabled=d<studyPlan.start||d>dates.maxDay;
      const outside=!d.startsWith(first.slice(0,7));const rest=plannedRest(d,rows);
      return <button key={d} type="button" className={"month-cell"+(outside?" outside":"")+(d===dates.day?" selected":"")+(rest?" rest":"")+(d===dates.today?" current":"")} disabled={disabled} onClick={()=>selectDay(d)} aria-label={formatDay(d)+(rest?", отдых":", всего "+minutesLabel(load.total)+(p.total?", "+p.done+" из "+p.total+" готово":", нет основы"))}><div className="month-num"><b>{Number(d.slice(-2))}</b>{shifted(d)&&<span title="Рабочая смена">ПВЗ</span>}</div>{rest?<small>Отдых</small>:load.total>0?<><strong className="month-hours">{Math.floor(load.total/60)}ч {load.total%60?String(load.total%60).padStart(2,"0"):""}</strong><div className="month-load"><i style={{width:load.total/max*100+"%"}}/></div><small>{p.total?p.done+"/"+p.total+" готово":"Нет основы"}{load.reserved>0?" · резерв":""}</small></>:<small>—</small>}</button>
    })}</div></div><p className="quiet">Нажми на дату, чтобы открыть полный список. Смены ПВЗ отмечены, облегчённый день гибкий.</p></>
}
function WebinarList({shared}:{shared:Shared}){
  const {state,today,open,locked,save}=shared;
  const [subject,setSubject]=useState("all"),[filter,setFilter]=useState("pending"),[format,setFormat]=useState("all"),[query,setQuery]=useState(""),[limit,setLimit]=useState(24);
  const calendar=new Map(scheduledLessons(state).map(entry=>[entry.lessonId,entry.day]));
  const catalog=allLessons(state);
  const assignedSlots=new Map(Object.entries(state.assigned??{}).map(([slot,id])=>[id,reserveById(slot)]));
  function formatOf(lesson:typeof catalog[number]){return state.lessonFormats?.[lesson.id]??lesson.format??(lessonClass(lesson.id)?.practice||assignedSlots.get(lesson.id)?.kind==="click"?"practice":"theory")}
  const counts={all:catalog.length,math:catalog.filter(l=>l.subject==="math").length,physics:catalog.filter(l=>l.subject==="physics").length};
  const all=catalog.filter(lesson=>{
    if(subject!=="all"&&lesson.subject!==subject)return false;
    if(format!=="all"&&formatOf(lesson)!==format)return false;
    if(!(lesson.id+" "+lesson.title).toLocaleLowerCase("ru").includes(query.trim().toLocaleLowerCase("ru")))return false;
    const marks=lessonMarks(state,lesson),skip=!!state.skipped?.[lesson.id];
    switch(filter){
      case "pending":return !skip&&(!marks.watched||!marks.homework);
      case "done":return marks.watched&&marks.homework&&!skip;
      case "homework":return marks.watched&&!marks.homework&&!skip;
      case "watched":return marks.watched&&!skip;
      case "skip":return skip;
      case "bookmarked":return !!state.bookmarks?.[lesson.id];
      case "optional":return !!lessonClass(lesson.id)?.optional&&!skip;
      case "released":return !!lesson.release&&lesson.release<=today&&!marks.watched&&!skip;
      default:return true;
    }
  }).sort((a,b)=>(calendar.get(a.id)??a.release??"9999").localeCompare(calendar.get(b.id)??b.release??"9999"));
  const watched=catalog.filter(l=>lessonMarks(state,l).watched&&!state.skipped?.[l.id]).length;
  const completed=catalog.filter(l=>lessonMarks(state,l).homework&&!state.skipped?.[l.id]).length;
  return <div className="work-stack">
    <div className="panel catalog-overview"><div><span className="eyebrow">РЕЕСТР КУРСА</span><h2>{catalog.length} записей с названиями</h2><p>Новые вебинары и резервные окна дополняются без пересоздания расписания.</p></div><div><strong>{watched}</strong><small>Просмотрено</small></div><div><strong>{completed}</strong><small>ДЗ закрыто</small></div></div>
    <div className="panel catalog-filters"><div className="subject-tabs">{(["all","math","physics"] as const).map(s=><button key={s} className={subject===s?"selected":""} aria-pressed={subject===s} onClick={()=>{setSubject(s);setLimit(24)}}>{s!=="all"&&<SubjectIcon subject={s} size={16}/>} {s==="all"?"Все":trackNames[s]}<span>{counts[s]}</span></button>)}</div><div className="filters-line"><label className="search-field"><Search size={19}/><input type="search" aria-label="Поиск по вебинарам" placeholder="Название, тема или ID" value={query} onChange={e=>{setQuery(e.target.value);setLimit(24)}}/></label><Select label="Статус вебинара" value={filter} change={v=>{setFilter(v);setLimit(24)}}><option value="pending">В работе / впереди</option><option value="all">Все записи</option><option value="homework">Просмотрен, ДЗ не готово</option><option value="watched">Просмотренные</option><option value="done">Просмотр + ДЗ</option><option value="bookmarked">Закладки</option><option value="optional">Дополнительные</option><option value="released">Выпущены по реестру</option><option value="skip">Подтверждённые повторы</option></Select><Select label="Формат вебинара" value={format} change={v=>{setFormat(v);setLimit(24)}}><option value="all">Все форматы</option><option value="theory">Теория</option><option value="practice">Практика</option></Select></div></div>
    <SectionTitle title="Записи курса"><span className="quiet">Найдено: {all.length}</span></SectionTitle>
    <div className="panel rows">{all.slice(0,limit).map(lesson=>{
      const marks=lessonMarks(state,lesson), day=calendar.get(lesson.id),skip=!!state.skipped?.[lesson.id];
      return <article className="agenda-row catalog-row" key={lesson.id}><button className="row-open" onClick={()=>open({type:"lessonDetail",id:lesson.id})}><SubjectIcon subject={lesson.subject}/><span className="row-copy"><span className="row-meta"><span className={"subject-text "+lesson.subject}>{trackNames[lesson.subject]}</span><span className="code">{lesson.id}</span><span>{formatOf(lesson)==="practice"?"Практика":"Теория"}</span>{lessonClass(lesson.id)?.optional&&<span>Доп.</span>}</span><strong>{lesson.title}</strong><span className="row-bottom">{day?"В плане "+formatDay(day):lessonClass(lesson.id)?.onDemand?"По необходимости · без даты":lesson.release?"Реестр "+formatDay(lesson.release):"Вне календаря"} · {minutesLabel(lesson.video)} + ДЗ {minutesLabel(lesson.homework)}</span></span></button><span className={"pill catalog-status"+(marks.homework&&!skip?" positive":marks.watched&&!skip?" attention":"")}>{skip?"Повтор":marks.homework?"Завершён":marks.watched?"Нужно ДЗ":"Впереди"}</span><IconButton label={(state.bookmarks?.[lesson.id]?"Удалить из закладок: ":"В закладки: ")+lesson.title} disabled={locked} pressed={!!state.bookmarks?.[lesson.id]} onClick={()=>void save({type:"bookmark",id:lesson.id,value:!state.bookmarks?.[lesson.id]})}><Bookmark size={19} fill={state.bookmarks?.[lesson.id]?"currentColor":"none"}/></IconButton></article>
    })}{!all.length&&<Empty icon={Search} title="Ничего не найдено" text="Попробуй другой запрос или фильтр."/>}</div>{limit<all.length&&<button className="button subtle more" onClick={()=>setLimit(n=>n+30)}>Показать ещё · {all.length-limit}</button>}
  </div>
}
function PracticeView({shared,dates}:{shared:Shared;dates:DateNav}){
  const {items,open,locked}=shared;
  const [filter,setFilter]=useState("all");
  const start=monday(dates.day);
  const week=items.filter(i=>i.day>=start&&i.day<=addDays(start,6)&&(i.kind==="practice"||i.webinarPractice&&i.kind==="webinar")&&matchesSubject(i,filter));
  return <div className="work-stack"><WeekToolbar start={start} {...dates}/><div className="toolbar-spread"><Select label="Предмет практикумов" value={filter} change={setFilter}><option value="all">Все предметы</option><SubjectOptions/></Select><button className="button primary" disabled={locked} onClick={()=>open({type:"custom",day:dates.day})}><Plus size={17}/> Свой практикум</button></div>
    {([{priority:"required",label:"Обязательные практикумы"},{priority:"optional",label:"Дополнительные практикумы"}] as const).map(g=>{
      const rows=week.filter(i=>i.priority===g.priority);
      return <section key={g.priority}><SectionTitle title={g.label}><span className="quiet">{rows.filter(i=>i.checked).length} / {rows.length} · {minutesLabel(dayLoad(rows).total)}</span></SectionTitle><div className="panel rows">{rows.map(i=><AgendaRow shared={shared} entry={i} key={i.id} showDate/>)}{!rows.length&&<Empty icon={BookOpen} title="На этой неделе нет блоков" text="Выбери другую неделю или предмет."/>}</div></section>
    })}
    <section className="panel padded"><SectionTitle title="Реальные задачи" sub="Открой раздел «Каталог задач» на Школково и выбери уже изученную тему."/><div className="detail-actions"><a className="button subtle" href="https://3.shkolkovo.online/" target="_blank" rel="noreferrer">Школково <ExternalLink size={15}/></a><a className="button subtle" href="https://ege.fipi.ru/bank/" target="_blank" rel="noreferrer">ФИПИ · банк заданий <ExternalLink size={15}/></a></div></section>
    <section className="panel padded reference-note"><NotebookPen size={22}/><div><strong>Увидел ошибку в задачах?</strong><p>В карточке занятия есть заметка и добавление слабой темы в очередь повторений. Новых наборов задач сайт не навязывает.</p></div><button className="button subtle" onClick={()=>open({type:"weak"})} disabled={locked}>Добавить ошибку</button></section>
  </div>
}
function LessonDetails({id,entryId,selectedDay,shared}:{id:string;entryId?:string;selectedDay:string;shared:Shared}){
  const {state,items,locked,open,save,begin,today}=shared;
  const lesson=lessonById(state,id);if(!lesson)return null;
  const rows=items.filter(i=>i.lessonId===id),web=rows.find(i=>i.kind==="webinar"),hw=rows.find(i=>i.kind==="homework");
  const marks=lessonMarks(state,lesson),course=lessonClass(id),skip=state.skipped?.[id],fromSlot=Object.entries(state.assigned??{}).find(([,lessonId])=>lessonId===id);
  const entry=rows.find(i=>i.id===entryId)??rows.find(isActionable)??web;
  const intensive=fromSlot&&reserveById(fromSlot[0])?.kind==="click";
  const noteId=entry&&state.notes?.[entry.id]?entry.id:state.notes?.[id]?id:entry?.id??id;
  const learned=allTopics(state).filter(t=>t.lessonId===id&&topicReady(state,t));
  return <div className="detail-stack">
    <div className="detail-meta"><SubjectIcon subject={lesson.subject}/><b>{subjectNames[lesson.subject]}</b><span className="pill">{id}</span><span className="pill">{course?.optional&&!fromSlot?"Дополнительно":"Обязательно"}</span><IconButton label={state.bookmarks?.[id]?"Убрать закладку":"В закладки"} disabled={locked} pressed={!!state.bookmarks?.[id]} onClick={()=>void save({type:"bookmark",id,value:!state.bookmarks?.[id]})}><Bookmark size={19} fill={state.bookmarks?.[id]?"currentColor":"none"}/></IconButton></div>
    <h3 className="detail-title">{lesson.title}</h3>
    {(web?.webinarPractice||intensive)&&<span className="pill fit">{intensive?"Щелчок":"Вебинар-практикум"}</span>}
    {web?.blocked&&!web.checked&&<p className="hint">Сначала отметь ДЗ по исходным темам этого практического вебинара.</p>}
    <div className="lesson-checks">{([{field:"watched",title:"Просмотр целиком",row:web,minutes:lesson.video,checked:marks.watched},{field:"homework",title:"Домашнее задание",row:hw,minutes:lesson.homework,checked:marks.homework}] as const).map(x=><div className={"lesson-check"+(x.checked?" done":"")} key={x.field}><span className="lesson-check-icon">{x.checked?<Check size={20}/>:x.field==="watched"?<Play size={19}/>:<BookOpen size={19}/>}</span><div><strong>{x.title}</strong><small>{x.row?formatDay(x.row.day)+" · ":"Нет даты · "}{minutesLabel(x.minutes)}</small></div><button className="button subtle" aria-pressed={x.checked} aria-label={(x.checked?"Снять отметку: ":"Отметить: ")+x.title} disabled={locked||!!skip||x.field==="homework"&&!marks.watched&&!marks.homework||x.field==="watched"&&!!web?.blocked&&!marks.watched} onClick={()=>{if(x.field==="watched"&&x.checked&&marks.homework&&!window.confirm("Снять отметку просмотра и ДЗ?"))return;void save({type:"mark",id,field:x.field,value:!x.checked})}}>{x.checked?"Готово":"Отметить"}</button></div>)}</div>
    {lesson.release&&<p className="quiet">{lesson.sourceFormat?lesson.sourceFormat+" в исходном расписании · ":""}Дата выхода в реестре: {formatDay(lesson.release)}</p>}
    {lesson.sourceNote&&<p className="quiet">{lesson.sourceNote}</p>}
    {course?.possibleMatch&&<p className="hint">Проверь {course.possibleMatch}: совпадение заголовков не означает одинаковый набор задач.</p>}
    {skip?<div className="hint"><strong>Подтверждённый повтор</strong><p>{skip}</p><button className="button subtle" disabled={locked} onClick={()=>void save({type:"skip",id,reason:""})}>Вернуть в работу</button></div>:
      <div className="detail-actions">{entry&&(isActionable(entry)||state.timer?.entryId===entry.id)&&<button className="button primary" disabled={locked} onClick={()=>begin(entry)}><Play size={17}/>{state.timer?.entryId===entry.id?"Открыть таймер":entry.kind==="homework"?"Начать ДЗ":"Начать вебинар"}</button>}{entry&&transferAction(entry,entry.day)&&<button className="button subtle" disabled={locked} onClick={()=>open({type:"move",id:entry.id})}><CalendarClock size={17}/> Перенести {entry.kind==="homework"?"ДЗ":"вебинар"}</button>}<button className="button subtle" disabled={locked} onClick={()=>open({type:"schedule",id,fallback:web?.day??selectedDay})}><SlidersHorizontal size={17}/>{marks.watched||marks.homework?"Длительность":"Дата и длительность"}</button></div>}
    <LessonLink id={id} shared={shared}/>
    <MasteryEditor lesson={lesson} shared={shared}/>
    {!skip&&<details className="difficulty-box"><summary>Формат вебинара <span className="pill">{(state.lessonFormats?.[id]??lesson.format??((web?.webinarPractice??!!(course?.practice||intensive))?"practice":"theory"))==="practice"?"Практика":"Теория"}</span></summary><div className="difficulty-options">{(["theory","practice","auto"] as const).map(format=><button key={format} className="button subtle" aria-pressed={(state.lessonFormats?.[id]??"auto")===format} disabled={locked} onClick={()=>void save({type:"lessonFormat",id,format})}>{({theory:"Теория / новая тема",practice:"Практика / повторение",auto:"По реестру"})[format]}</button>)}</div><p className="quiet">Меняй на практику только если это действительно нарешка или повторение уже пройденной темы. Не более одной новой теории на предмет; третьим вебинаром допускается только практика при двух теориях разных предметов.</p></details>}
    {!skip&&<details className="difficulty-box"><summary>Сложность вебинара для тебя {state.lessonDifficulty?.[id]&&<span className="pill">{({easy:"Легко",normal:"Обычно",hard:"Сложно"})[state.lessonDifficulty[id].level]}</span>}</summary><div className="difficulty-options">{(["easy","normal","hard","clear"] as const).map(level=><button key={level} className="button subtle" aria-pressed={(state.lessonDifficulty?.[id]?.level??"clear")===level} disabled={locked} onClick={()=>void save({type:"lessonDifficulty",id,level})}>{({easy:"Легко",normal:"Обычно",hard:"Сложно",clear:"Без оценки"})[level]}</button>)}</div><p className="quiet">Оценка — для тебя. Она не увеличивает автоматически длительность и не засчитывает владение темой.</p></details>}
    <div className="detail-actions">{entry&&<button className="button subtle" disabled={locked} onClick={()=>open({type:"logTime",day:entry.day<=today?entry.day:today,entryId:entry.id})}><Clock3 size={17}/> Записать время</button>}<button className="button subtle" disabled={locked} onClick={()=>open({type:"weak",entryId:entry?.id??id})}><RotateCcw size={17}/> В повторение</button></div>
    <NoteField id={noteId} shared={shared}/>
    {learned.length>0&&<details className="skip-field"><summary>Формулы и ошибки из пройденной темы</summary>{learned.map(t=><div className="reference-inline" key={t.id}><b>{t.title}</b><ul className="formulas">{t.formulas.map(f=><li key={f}>{f}</li>)}</ul><ul>{t.mistakes.map(m=><li key={m}>{m}</li>)}</ul></div>)}</details>}
    {!skip&&!marks.watched&&!marks.homework&&<SkipField id={id} shared={shared}/>}
  </div>
}
function LessonLink({id,shared}:{id:string;shared:Shared}){
  const {state,locked,save}=shared;
  const link=state.lessonLinks?.[id]??"";
  const [url,setUrl]=useState(link);
  return <div className="link-card">{link&&<a className="button primary" href={link} target="_blank" rel="noreferrer"><ExternalLink size={17}/> Открыть запись курса</a>}<details><summary><Link2 size={16}/>{link?"Изменить ссылку":"Привязать ссылку на вебинар"}</summary><form className="link-edit" onSubmit={e=>{e.preventDefault();void save({type:"lessonLink",id,url:url.trim()})}}><input type="url" value={url} onChange={e=>setUrl(e.target.value)} maxLength={1200} placeholder="https://…"/><button type="submit" className="button subtle" disabled={locked||url.trim()===link}>Сохранить</button></form><small className="quiet">Личная ссылка останется только в твоём трекере.</small></details></div>
}
function BlockDetails({entry,shared,close}:{entry:AgendaItem;shared:Shared;close:()=>void}){
  const {state,locked,open,save,begin,today}=shared;
  const custom=state.customPractice?.[entry.id];
  const probe=/пробник|полный вариант/i.test(entry.title)&&!/разбор/i.test(entry.title)&&entry.subject!=="mixed";
  return <div className="detail-stack"><div className="detail-meta"><SubjectIcon subject={entry.subject}/><b>{trackNames[entry.subject]}</b><span className="pill">{priorityNames[entry.priority]}</span><span className="pill">{minutesLabel(entry.minutes)}</span></div><h3 className="detail-title">{entry.title}</h3><p className="quiet">{formatDay(entry.day)}</p>{entry.detail&&<p className="block-instructions">{entry.detail}</p>}
    {entry.kind==="practice"&&<div className="detail-actions"><a className="button subtle" href="https://3.shkolkovo.online/" target="_blank" rel="noreferrer">Школково · каталог задач <ExternalLink size={15}/></a><a className="button subtle" href="https://ege.fipi.ru/bank/" target="_blank" rel="noreferrer">Банк заданий ФИПИ <ExternalLink size={15}/></a>{probe&&<a className="button subtle" href="https://fipi.ru/ege/demoversii-specifikacii-kodifikatory" target="_blank" rel="noreferrer">Демоверсии ФИПИ <ExternalLink size={15}/></a>}</div>}
    {entry.blocked&&!entry.checked&&<p className="hint">Сначала отметь необходимые ДЗ или исходный пробник.</p>}
    <div className="detail-actions">{(isActionable(entry)||state.timer?.entryId===entry.id)&&<button className="button primary" disabled={locked} onClick={()=>begin(entry)}><Play size={17}/> {state.timer?.entryId===entry.id?"Открыть таймер":"Начать занятие"}</button>}<button className="button subtle" aria-pressed={entry.checked} disabled={locked||!!entry.blocked&&!entry.checked} onClick={()=>void save({type:"extra",id:entry.id,value:!entry.checked})}><Check size={17}/>{entry.checked?"Выполнено":"Отметить готовым"}</button>{transferAction(entry,entry.day)&&<button className="button subtle" disabled={locked} onClick={()=>open({type:"move",id:entry.id})}><CalendarClock size={17}/> Перенести</button>}</div>
    <div className="detail-actions"><button className="button subtle" disabled={locked} onClick={()=>open({type:"logTime",day:entry.day<=today?entry.day:today,entryId:entry.id})}><Clock3 size={17}/> Записать время</button><button className="button subtle" disabled={locked} onClick={()=>open({type:"weak",entryId:entry.id})}><RotateCcw size={17}/> В повторение</button>{probe&&<button className="button primary" disabled={locked} onClick={()=>open({type:"mock",entryId:entry.id})}><Plus size={17}/> Результат пробника</button>}</div>
    <NoteField id={entry.id} shared={shared}/>
    {custom&&!entry.checked&&<div className="detail-actions"><button className="button subtle" disabled={locked} onClick={()=>open({type:"custom",id:entry.id,day:entry.day})}>Изменить свой блок</button><button className="text-button danger-text" disabled={locked} onClick={async()=>{if(window.confirm("Убрать созданный тобой практикум из календаря?")){if(await save({type:"removePractice",id:entry.id}))close();}}}><Trash2 size={17}/> Убрать свой блок</button></div>}
  </div>
}
function NoteField({id,shared}:{id:string;shared:Shared}){
  const {state,locked,save}=shared;
  const [note,setNote]=useState(state.notes?.[id]?.text??"");
  return <div className="note-field"><label>Заметка или ошибка<textarea rows={3} maxLength={650} value={note} onChange={e=>setNote(e.target.value)} placeholder="Запиши, что осталось непонятным или что проверить ещё раз."/></label><button className="button subtle" disabled={locked||note.trim()===(state.notes?.[id]?.text??"")} onClick={()=>void save({type:"note",id,note:note.trim()})}>Сохранить заметку</button></div>
}
function SkipField({id,shared}:{id:string;shared:Shared}){
  const [reason,setReason]=useState("");
  return <details className="skip-field"><summary>Это подтверждённый повтор?</summary><p className="quiet">Пропускай только запись с тем же содержанием и уже знакомыми задачами.</p><label>С чем совпадает<input value={reason} onChange={e=>setReason(e.target.value)} maxLength={280} placeholder="Название или ID знакомой записи"/></label><button className="button subtle" disabled={shared.locked||!reason.trim()} onClick={()=>void shared.save({type:"skip",id,reason:reason.trim()})}>Подтвердить повтор</button></details>
}
function SearchView({shared,navigate,selectDate}:{shared:Shared;navigate:(v:View,d?:string)=>void;selectDate:(d:string)=>void}){
  const [query,setQuery]=useState("");
  const normalized=query.trim().toLocaleLowerCase("ru");
  const {state,items,open}=shared;
  const lessons=allLessons(state).filter(l=>normalized&&(l.id+" "+l.title).toLocaleLowerCase("ru").includes(normalized)).slice(0,12);
  const practice=items.filter(i=>i.kind==="practice"&&normalized&&(i.title+" "+i.id).toLocaleLowerCase("ru").includes(normalized)).slice(0,8);
  return <div className="detail-stack"><label className="search-field big-search"><Search size={21}/><input type="search" aria-label="Поиск по всему Игнату" autoFocus placeholder="Вебинар, предмет, тема, ID или дата…" value={query} onChange={e=>setQuery(e.target.value)}/></label>{/^20\d{2}-\d{2}-\d{2}$/.test(normalized)&&<button className="button subtle" onClick={()=>selectDate(normalized)}><CalendarDays size={18}/> Открыть дату {normalized}</button>}
    {!normalized?<div className="quick-nav"><p className="quiet">Быстрый переход</p>{tabs.map(t=><button key={t.id} onClick={()=>navigate(t.id)}><t.icon size={18}/>{t.label}</button>)}</div>:<div className="search-results">{lessons.map(l=><button key={l.id} onClick={()=>open({type:"lessonDetail",id:l.id})}><SubjectIcon subject={l.subject}/><span><strong>{l.title}</strong><small>{l.id} · {trackNames[l.subject]}</small></span></button>)}{practice.map(i=><button key={i.id} onClick={()=>openItem(i,open)}><SubjectIcon subject={i.subject}/><span><strong>{i.title}</strong><small>{formatDay(i.day)} · практикум</small></span></button>)}{!lessons.length&&!practice.length&&<Empty icon={Search} title="Ничего не найдено"/>}</div>}</div>
}
