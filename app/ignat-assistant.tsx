"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {BookOpen,Check,Copy,ExternalLink,MessageSquare,Sparkles,CalendarDays,Clock3,RefreshCw,Quote,ChevronLeft,ChevronRight} from "lucide-react";
import {addDays,dayLoad,studyProgress,minutesLabel,formatDay,dayActual,sumSeconds,trackNames,isActionable,studyPlan} from "../lib/ignat-core";
import {assistantPrompts,bridgePrompt} from "../lib/ignat-assistant";
import {dailyQuote,realQuoteCount,quoteAuthorCount,realQuotes} from "../lib/ignat-authors";
import {dailyThought} from "../lib/ignat-quotes";
import {IconButton,SectionTitle,type Shared,type View} from "./ignat-ui";
type Msg={role:"assistant"|"user";text:string};
const CHAT="https://chatgpt.com/";
export function AuthorQuote({day,expanded=false,onMore}:{day:string;expanded?:boolean;onMore?:()=>void}){
 const item=dailyQuote(day);
 return <section className="panel daily-quote real-quote" aria-label="Цитата дня">
  <span className="quote-icon"><Quote size={19}/></span><div>
   <span className="eyebrow">ЦИТАТА ДНЯ · {formatDay(day)}</span>
   <blockquote>«{item.text}»</blockquote>
   <div className="quote-attribution"><strong>{item.author.name}</strong><span>{item.author.role}</span></div>
   <details className="quote-story" open={expanded||undefined}><summary>История автора и источник</summary>
    <p>{item.author.story}</p><a href={item.url} target="_blank" rel="noreferrer">{item.source} <ExternalLink size={12}/></a>
    <small>Краткий перевод на русский; формулировки могут отличаться от опубликованных переводов.</small>
    <p className="quote-reflection"><span>Мысль Игната</span>{dailyThought(day)}</p>
   </details>
   {onMore&&<button className="text-button fit" onClick={onMore}><MessageSquare size={14}/> Помощник и цитаты</button>}
  </div>
 </section>
}
export function AssistantView({shared,navigate}:{shared:Shared;navigate:(view:View,day?:string)=>void}){
 const {state,today,items,revision,locked}=shared;
 const [mode,setMode]=useState<"loading"|"api"|"chatgpt"|"error">("loading");
 const [question,setQuestion]=useState("");
 const [messages,setMessages]=useState<Msg[]>([]);
 const [error,setError]=useState(""),[busy,setBusy]=useState(false),[copied,setCopied]=useState(false);
 const [quoteDay,setQuoteDay]=useState(today);
 const previousToday=useRef(today);
 const promptDetails=useRef<HTMLDetailsElement>(null);
 const [showArchive,setShowArchive]=useState(false);
 const [authorFilter,setAuthorFilter]=useState("");
 const [showCount,setShowCount]=useState(12);
 useEffect(()=>{let canceled=false;fetch("/api/assistant",{cache:"no-store"}).then(async r=>{if(!r.ok)throw Error();const data=await r.json() as {enabled:boolean};if(!canceled)setMode(data.enabled?"api":"chatgpt")}).catch(()=>{if(!canceled)setMode("error")});return()=>{canceled=true}},[]);
 useEffect(()=>{const previous=previousToday.current;previousToday.current=today;setQuoteDay(day=>day===previous?today:day)},[today]);
 const rows=items.filter(r=>r.day===today&&!r.skipped),load=dayLoad(rows),progress=studyProgress(rows),overdue=items.filter(r=>r.priority==="required"&&r.day<today&&!r.checked&&!r.skipped);
 const next=rows.find(r=>r.priority==="required"&&isActionable(r));
 const nextStudy=items.find(r=>r.day>today&&!r.checked&&!r.skipped&&r.priority!=="optional");
 const upcoming=next??nextStudy;
 const text=question.trim()||assistantPrompts[0].prompt;
 const prompt=bridgePrompt(text,today);
 const authors=useMemo(()=>[...new Set(realQuotes.map(q=>q.author.name))].sort((a,b)=>a.localeCompare(b,"ru")),[]);
 const archive=realQuotes.filter(q=>!authorFilter||q.author.name===authorFilter);
 async function copyPrompt(){
  try{await navigator.clipboard.writeText(prompt);setCopied(true);setError("");setTimeout(()=>setCopied(false),3500)}catch{if(promptDetails.current)promptDetails.current.open=true;setError("Автоматическое копирование недоступно. Нажми на готовый запрос ниже, выдели и скопируй его вручную.")}
 }
 async function ask(e:React.FormEvent){
  e.preventDefault();if(busy||locked||!question.trim()||mode!=="api")return;
  const q=question.trim(),history=messages.slice(-6);
  setBusy(true);setError("");setQuestion("");setMessages(v=>[...v,{role:"user",text:q}]);
  try{const r=await fetch("/api/assistant",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({date:today,question:q,history})});const data=await r.json() as {reply?:string;error?:string};if(!r.ok||!data.reply)throw Error(data.error||"Нет ответа.");setMessages(v=>[...v,{role:"assistant",text:data.reply!}])}
  catch(e){setError(e instanceof Error?e.message:"Не удалось получить ответ.");setQuestion(q);setMessages(v=>v.slice(0,-1))}
  finally{setBusy(false)}
 }
 return <div className="work-stack assistant-view">
   <section className="panel padded assistant-intro"><div className="feature-top"><span className="assistant-avatar"><Sparkles size={26}/></span><div><span className="eyebrow">ЛИЧНЫЙ ПОМОЩНИК</span><h2>Давай разберёмся вместе.</h2><p className="quiet">План, сложные темы, мотивация и проверка прогресса — в контексте проекта «Игнат».</p></div></div>
     <div className="assistant-status"><span className="pill positive"><Check size={14}/> Игнат связан с ChatGPT</span><span className="pill">{mode==="api"?"Чат API доступен":mode==="loading"?"Проверяю встроенный чат…":mode==="error"?"Статус API недоступен":"Встроенный API не подключён"}</span></div>
     {locked&&<p className="quiet">Если связь прервана, показана последняя загруженная версия твоего плана. Перед изменениями дождись синхронизации.</p>}<div className="assistant-metrics"><div><small>Сегодня</small><strong>{progress.total?progress.done+"/"+progress.total:"—"}</strong><span>{progress.total?"обязательных блоков":"нет обязательных блоков"}</span></div><div><small>План дня</small><strong>{minutesLabel(load.total)}</strong><span>с резервом и доп.</span></div><div><small>Фактическое время</small><strong>{minutesLabel(Math.floor(sumSeconds(dayActual(state,today))/60))}</strong><span>по твоим записям</span></div><div><small>Незакрытые до сегодня</small><strong>{overdue.length}</strong><span>обязательных</span></div></div>
     {upcoming&&<div className="assistant-next"><span><strong>{next?"Ближайший шаг сегодня":"Следующий учебный день · "+formatDay(upcoming.day)}</strong><small>{trackNames[upcoming.subject]} · {minutesLabel(upcoming.minutes)}</small><p>{upcoming.title}</p></span><button className="button subtle" onClick={()=>navigate("today",upcoming.day)}>Открыть план</button></div>}
   </section>
   <section className="panel padded assistant-conversation"><SectionTitle title="Спросить ChatGPT" sub={mode==="api"?"Встроенный ответ модели учитывает текущую сводку. Даты и отметки не меняются автоматически.":"Задай вопрос здесь и продолжи в ChatGPT с подключённым приложением «Игнат»."}/>
     <div className="assistant-prompts">{assistantPrompts.map(p=><button className="button subtle" key={p.label} disabled={busy} onClick={()=>{setQuestion(p.prompt);setCopied(false)}}><MessageSquare size={15}/>{p.label}</button>)}</div>
     {messages.length>0&&<div className="assistant-messages" aria-live="polite">{messages.map((m,i)=><article key={i} className={"assistant-message "+m.role}><b>{m.role==="user"?"Ты":"Помощник · OpenAI API"}</b><p>{m.text}</p></article>)}{busy&&<p className="quiet">Готовлю ответ…</p>}</div>}
     <form className="assistant-form" onSubmit={ask}>
       <label htmlFor="assistant-question" className="quiet">Твой вопрос</label><textarea id="assistant-question" rows={4} maxLength={1800} value={question} onChange={e=>{setQuestion(e.target.value);setCopied(false)}} placeholder="Например, объясни, почему в баллистике нельзя подставить скорость вместо дальности…"/>
       <div className="assistant-buttons">{mode==="api"&&<button className="button primary" type="submit" disabled={busy||locked||!question.trim()}><Sparkles size={17}/> {busy?"Отвечаю…":"Отправить в чат API"}</button>}
         <button type="button" className={"button "+(mode==="api"?"subtle":"primary")} onClick={copyPrompt}><Copy size={16}/>{copied?"Запрос скопирован":"1. Скопировать запрос"}</button><a href={CHAT} className="button subtle" target="_blank" rel="noreferrer"><ExternalLink size={16}/> 2. Открыть ChatGPT</a>
       </div>
       {copied&&<p className="quiet" role="status">3. Вставь запрос в чат и выбери приложение «Игнат · ЕГЭ 2027». Там ChatGPT сможет прочитать свежие данные сайта.</p>}
       {error&&<p role="alert" className="notice">{error}</p>}
     </form>
     <details ref={promptDetails} className="assistant-prompt-details"><summary>Готовый запрос и как работает связь</summary><textarea className="prompt-preview" readOnly rows={6} value={prompt} onClick={e=>e.currentTarget.select()} aria-label="Готовый запрос для ChatGPT"/><p className="quiet">В ChatGPT выбери личное приложение «Игнат · ЕГЭ 2027», если оно не выбрано. Чат использует инструменты трекера: расписание, прогресс, карту знаний и журнал ошибок. Для пересчёта с изменением дат нужно отдельное подтверждение.</p></details>
     <p className="quiet">{mode==="api"?"Ответы встроенного режима оплачиваются через отдельно подключённый API. В ChatGPT можно продолжить с твоей подпиской.":"Для ответов непосредственно на сайте требуется отдельный OpenAI API. Он не включён в Plus. Платные вызовы не активированы; переход в ChatGPT работает без дополнительного API."}</p>
   </section>
   <section className="work-stack"><SectionTitle title="Голоса людей, которые меняли мир" sub={realQuoteCount+" цитаты · "+quoteAuthorCount+" автора · с источниками. Ежедневная ротация, история автора и отдельная мысль для подготовки."}>
     <div className="pager"><IconButton label="Предыдущая цитата" onClick={()=>setQuoteDay(d=>addDays(d,-1))}><ChevronLeft size={18}/></IconButton><button className="button subtle" onClick={()=>setQuoteDay(today)}>Сегодня</button><IconButton label="Следующая цитата" onClick={()=>setQuoteDay(d=>addDays(d,1))}><ChevronRight size={18}/></IconButton></div>
   </SectionTitle><AuthorQuote day={quoteDay} expanded/>
   <div className="panel padded"><button className="button subtle" onClick={()=>setShowArchive(v=>!v)}><BookOpen size={18}/>{showArchive?"Скрыть подборку":"Открыть все цитаты"}</button>
   {showArchive&&<div className="work-stack quote-archive"><label>Автор <select value={authorFilter} onChange={e=>{setAuthorFilter(e.target.value);setShowCount(12)}}><option value="">Все авторы</option>{authors.map(a=><option key={a}>{a}</option>)}</select></label><div className="quote-archive-grid">{archive.slice(0,showCount).map(q=><article key={q.id}><span className="eyebrow">{q.author.role}</span><blockquote>«{q.text}»</blockquote><b>{q.author.name}</b><p className="quiet">{q.author.story}</p><a href={q.url} target="_blank" rel="noreferrer">{q.source}</a></article>)}</div>{showCount<archive.length&&<button className="button subtle fit" onClick={()=>setShowCount(n=>n+12)}>Показать ещё</button>}</div>}</div></section>
 </div>
}
