"use client";

import {useMemo,useState} from "react";
import {BookOpen,Check,ChevronRight,CircleAlert,CircleCheck,ClipboardList,Filter,Map,NotebookPen,Plus,RotateCcw,Search,Target,Trash2} from "lucide-react";
import {formatDay,lessonMarks,mockTaskSchema,trackNames,studyPlan,type Lesson,type MockResult,type MockTaskScore} from "../lib/ignat-core";
import {assessmentLabels,classifyKnowledge,knowledgeDefinitions,type KnowledgeAssessment,type KnowledgeSubject} from "../lib/ignat-knowledge-data";
import {buildKnowledge,knowledgeStatusLabels,lessonMastery,masteryQueue,mockTaskAnalytics,type KnowledgeCard,type KnowledgeStatus} from "../lib/ignat-knowledge";
import {Empty,IconButton,SectionTitle,Select,SubjectIcon,SubjectOptions,type Shared} from "./ignat-ui";

const statusTone=(s:KnowledgeStatus)=>s==="weak"?"weak":s==="independent"?"guided":s==="guided"?"guided":s==="theory"?"theory":s==="notStarted"?"idle":"started";
export function KnowledgePill({status}:{status:KnowledgeStatus}){
  return <span className={"knowledge-pill "+statusTone(status)}><i/>{knowledgeStatusLabels[status]}</span>;
}
function KnowledgeCounts({card}:{card:KnowledgeCard}){
  return <div className="knowledge-counts">{card.required>0?<><div><span>Просмотрено</span><b>{card.watched} / {card.required}</b></div><progress className={"subject-progress "+card.subject} value={card.watched} max={card.required||1}/><div><span>ДЗ выполнено</span><b>{card.homework} / {card.required}</b></div><progress className={"subject-progress "+card.subject} value={card.homework} max={card.required||1}/></>:<><div><span>{card.subject==="russian"?"Практические блоки":"Именованные занятия"}</span><b>{card.subject==="russian"?card.practiceDone+" / "+card.practice:card.lessons.length}</b></div>{card.subject==="russian"&&<progress className="subject-progress russian" value={card.practiceDone} max={card.practice||1}/>}</>}</div>;
}
export function MasteryEditor({lesson,shared}:{lesson:Lesson;shared:Shared}){
  const {state,today,locked,save}=shared;
  const [solved,setSolved]=useState(""),[total,setTotal]=useState("5"),[source,setSource]=useState("");
  if(state.skipped?.[lesson.id]||!lessonMarks(state,lesson).watched||!lessonMarks(state,lesson).homework)return null;
  const m=lessonMastery(state,lesson.id);
  const repeating=m.stage==="repeat",due=!!m.due&&m.due>today;
  const n=repeating?1:Number(total),x=Number(solved);
  const valid=solved!==""&&Number.isInteger(x)&&Number.isInteger(n)&&x>=0&&x<=n&&n<=50&&(repeating||n>=5)&&source.trim().length>0;
  return <div className="assessment-box">
    <h3>Самостоятельное владение · {lesson.id}</h3>
    {m.stage==="confirmed"?<p><span className="pill positive">Урок подтверждён {formatDay(m.last!.day)}</span> · Успешная выборка и новая задача спустя не менее 7 дней.</p>:<>
      <p className="quiet">{repeating?"Возьми одну новую задачу по этому уроку, реши её с нуля без подсказок.":m.last?"Прошлая проверка не пройдена. После работы над ошибками возьми новую выборку.":"После ДЗ реши не менее пяти новых задач, которых не было в просмотре и ДЗ, самостоятельно. Порог — 80%, ориентир 90% и выше."}</p>
      {repeating&&<p className="hint">Дата следующей проверки: {formatDay(m.due!)}. {due?"Не раньше этой даты.":"Можно записать результат."}</p>}
      {!due&&<form className="detail-stack" onSubmit={async e=>{e.preventDefault();if(!valid||locked)return;if(await save({type:"mastery",id:lesson.id,kind:repeating?"repeat":"sample",solved:x,total:n,source:source.trim()})){setSolved("");setTotal("5");setSource("")}}}>
        <div className="editor-row"><label>Решено без подсказок<input type="number" min={0} max={n} required value={solved} onChange={e=>setSolved(e.target.value)}/></label><label>Новых задач всего<input type="number" min={repeating?1:5} max={repeating?1:50} required disabled={repeating} value={repeating?"1":total} onChange={e=>setTotal(e.target.value)}/></label></div>
        <label className="editor-label">Источник и номера новых задач<textarea required rows={2} maxLength={420} placeholder="Банк ФИПИ / курс, номера или ссылки" value={source} onChange={e=>setSource(e.target.value)}/></label>
        <div className="detail-actions"><a href="https://3.shkolkovo.online/" target="_blank" rel="noreferrer">Школково · каталог задач</a><a href="https://ege.fipi.ru/bank/" target="_blank" rel="noreferrer">Банк заданий ФИПИ</a></div>
        <button className="button primary" disabled={locked||!valid}><Check size={16}/> Записать фактический результат</button>
      </form>}
    </>}
    {m.history.length>0&&<details><summary>История урока · {m.history.length}</summary>{m.history.map((a,i)=><p className="quiet" key={i}>{formatDay(a.day)} · {a.kind==="sample"?"Выборка":"Повтор"} · {a.solved}/{a.total} ({Math.round(100*a.solved/a.total)}%) · {a.source}</p>)}</details>}
  </div>
}
export function MasteryQueue({shared,filter="all"}:{shared:Shared;filter?:string}){
  const rows=masteryQueue(shared.state).filter(r=>filter==="all"||r.lesson.subject===filter);
  if(!rows.length)return null;
  return <section className="panel rows"><SectionTitle title="Проверки самостоятельного владения" sub="После ДЗ — новая выборка; затем новая задача через 7 дней. Отдельно по каждому уроку."/>
    {rows.map(r=><button key={r.lesson.id} className="knowledge-list-row" onClick={()=>shared.open({type:"lessonDetail",id:r.lesson.id})}><div><small>{r.lesson.id} · {r.due?formatDay(r.due):"После ДЗ"}</small><strong>{r.lesson.title}</strong></div><span className={"pill"+(r.due&&r.due<=shared.today?" attention":"")}>{r.stage==="repeat"?(r.due!<=shared.today?"Повторить сейчас":"Ожидает проверку"):r.history.length?"Новая выборка":"Первая выборка"}</span></button>)}
  </section>
}
export function KnowledgeView({shared}:{shared:Shared}){
  const [subject,setSubject]=useState<KnowledgeSubject>("math");
  const [filter,setFilter]=useState("all"),[query,setQuery]=useState("");
  const all=useMemo(()=>buildKnowledge(shared.state,shared.items),[shared.state,shared.items]);
  const groups=all.filter(c=>c.subject===subject);
  const cards=groups.filter(c=>(filter==="all"||c.status===filter)&&(c.title+" "+c.description+" "+c.lessons.map(l=>l.lesson.title).join(" ")).toLocaleLowerCase("ru").includes(query.trim().toLocaleLowerCase("ru")));
  const independent=groups.filter(c=>c.status==="independent").length;
  const active=groups.filter(c=>c.status!=="notStarted").length;
  const weak=groups.filter(c=>c.status==="weak").length;
  return <div className="work-stack">
    <div className="panel knowledge-hero"><span className="knowledge-hero-icon"><Map size={33}/></span><div><span className="eyebrow">КАРТА НАВЫКОВ</span><h2>Знать тему и посмотреть её — не одно и то же.</h2><p>Разделы собраны из названий курса и плановых практикумов. Просмотр и ДЗ отмечаются автоматически, самооценки разделов хранятся отдельно. Самостоятельные проверки относятся только к конкретным урокам.</p></div></div>
    <div className="panel padded knowledge-controls"><div className="subject-tabs knowledge-tabs">{(["math","physics","russian"] as const).map(s=><button className={s===subject?"selected":""} key={s} aria-pressed={s===subject} onClick={()=>{setSubject(s);setFilter("all");setQuery("")}}><SubjectIcon subject={s}/>{trackNames[s]} <span>{all.filter(c=>c.subject===s).length}</span></button>)}</div>
      <div className="knowledge-kpis"><div><small>В работе и изучено</small><strong>{active} <span>/ {groups.length}</span></strong></div><div><small>Самооценка: решаю сам</small><strong>{independent}</strong></div><div><small>Нужно повторить</small><strong>{weak}</strong></div></div><div className="filters-line"><label className="search-field"><Search size={19}/><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Найти тему или вебинар" aria-label="Поиск по карте знаний"/></label><Select label="Статус темы" value={filter} change={setFilter}><option value="all">Все статусы</option>{Object.entries(knowledgeStatusLabels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</Select></div>
    </div>
    <MasteryQueue shared={shared} filter={subject}/><div className="knowledge-grid">{cards.map(card=><article className="panel knowledge-card" key={card.id}><div className="knowledge-card-top"><SubjectIcon subject={card.subject} size={21}/><KnowledgePill status={card.status}/></div><button className="knowledge-title" onClick={()=>shared.open({type:"knowledgeDetail",id:card.id})}><h3>{card.title}</h3><ChevronRight size={19}/></button><p className="knowledge-description">{card.description}</p><KnowledgeCounts card={card}/><div className="knowledge-evidence">{card.weak.length+card.legacyWeak>0?<span className="knowledge-alert"><CircleAlert size={15}/> {card.weak.length+card.legacyWeak} в повторении</span>:card.mockRecentErrors>0&&card.status==="weak"?<span className="knowledge-alert"><CircleAlert size={15}/> Ошибки в последнем записанном разборе: {card.mockRecentErrors}</span>:card.mockAttempts>0?<span><ClipboardList size={15}/> {card.mockEarned}/{card.mockMax} баллов в отмеченных задачах</span>:card.assessment?<span><Check size={15}/> Самооценка {formatDay(card.assessment.day)}</span>:<span>Нет самооценки</span>}</div><button className="button subtle stretch" onClick={()=>shared.open({type:"knowledgeDetail",id:card.id})}>Открыть раздел</button></article>)}</div>
    {!cards.length&&<div className="panel"><Empty icon={Search} title="Нет тем по фильтру" text="Попробуй изменить запрос или показать все статусы."/></div>}
    <p className="quiet">Карта охватывает известные названия. Будущие неназванные вебинары появятся в соответствующих разделах после заполнения резервов. Оценка «решаю самостоятельно» — твоя проверка навыка, а не автоматически начисленный балл ЕГЭ.</p>
  </div>;
}
export function KnowledgeDetail({shared,id}:{shared:Shared;id:string}){
  const {state,items,locked,save,open}=shared;
  const card=useMemo(()=>buildKnowledge(state,items).find(c=>c.id===id),[state,items,id]);
  const old=state.knowledge?.[id];
  const [level,setLevel]=useState<KnowledgeAssessment["level"]| "clear">(old?.level??"clear");
  const [evidence,setEvidence]=useState(old?.evidence??"");
  if(!card)return <Empty icon={Map} title="Раздел не найден"/>;
  const practice=items.filter(i=>i.kind==="practice"&&i.subject===card.subject&&classifyKnowledge(card.subject,i.title)===id&&!/полный вариант|пробник|разбор варианта/i.test(i.title));
  const due=card.weak;
  const confirmed=card.lessons.filter(({lesson,homework,skipped})=>homework&&!skipped&&lessonMastery(state,lesson.id).stage==="confirmed").length;
  return <div className="detail-stack">
    <div className="detail-meta"><SubjectIcon subject={card.subject}/><b>{trackNames[card.subject]}</b><KnowledgePill status={card.status}/></div><h3 className="detail-title">{card.title}</h3><p className="quiet">{card.description}</p>
    <div className="panel padded knowledge-detail-progress"><KnowledgeCounts card={card}/><p className="quiet">Уроков с подтверждённой самостоятельной проверкой: {confirmed}. Это не оценка всей темы.</p>{card.practice>0&&<p className="quiet">Практикумы и доп. разборы: {card.practiceDone} из {card.practice} закрыто.</p>}{card.mockAttempts>0&&<p className="quiet">По задачам с привязкой к разделу: {card.mockEarned} из {card.mockMax} первичных баллов, {card.mockAttempts} проверок.{card.mockRecentErrors?" Ошибок в последнем разборе: "+card.mockRecentErrors+".":""}</p>}</div>
    <div className="assessment-box"><h3>Самооценка раздела</h3><p className="quiet">Самооценка — не доказательство освоения раздела. Фактические проверки конкретных вебинаров записывай ниже.</p><div className="assessment-options">{Object.entries({...assessmentLabels,clear:"Пока без оценки"}).map(([id,label])=><button key={id} type="button" className={"assessment-option "+(level===id?"selected":"")} aria-pressed={level===id} onClick={()=>setLevel(id as typeof level)}>{level===id?<Check size={16}/>:<i/>}{label}</button>)}</div>
      {level!=="clear"&&<label className="editor-label">Чем подтверждена оценка?{level==="independent"?" (обязательно)":""}<textarea rows={3} value={evidence} maxLength={420} onChange={e=>setEvidence(e.target.value)} placeholder="Какие новые задачи решил без подсказок? Что ещё проверить?"/></label>}
      <div className="detail-actions"><button className="button primary" disabled={locked||(level==="independent"&&evidence.trim().length<3)||(old?.level??"clear")===level&&(level==="clear"||evidence.trim()===(old?.evidence??""))} onClick={()=>void save({type:"knowledge",id:card.id,level,evidence:level==="clear"?"":evidence.trim()})}><Check size={16}/> Сохранить самооценку</button><button className="button subtle" disabled={locked} onClick={()=>open({type:"weak",knowledgeKey:card.id,subject:card.subject,title:card.title,note:evidence})}><RotateCcw size={16}/> В повторение</button></div>
      {old&&<p className="quiet">Текущая самооценка: {assessmentLabels[old.level]} · {formatDay(old.day)}.</p>}
    </div>
    {due.length>0&&<section className="panel rows knowledge-weak-list"><SectionTitle title="Связанные повторения"/>{due.map(t=><button className="knowledge-list-row" key={t.id} onClick={()=>open({type:"weak",id:t.id})}><div><strong>{t.title}</strong><small>{t.due?"Повторить "+formatDay(t.due):"Закрыто"}</small></div><ChevronRight size={18}/></button>)}</section>}
    {card.lessons.length>0&&<details className="panel disclosure knowledge-detail-list" open><summary><BookOpen size={19}/> Вебинары раздела <span className="pill">{card.lessons.length}</span></summary><div className="knowledge-lessons">{card.lessons.map(({lesson,watched,homework,optional,skipped})=><div key={lesson.id}><button className="knowledge-list-row" onClick={()=>open({type:"lessonDetail",id:lesson.id})}><div><small>{lesson.id}{optional?" · дополнительно / повторение":""}</small><strong>{lesson.title}</strong></div><span className={"pill"+(homework&&!skipped?" positive":"")}>{skipped?"Повтор":homework?"ДЗ ✓":watched?"Просмотр ✓":"Впереди"}</span></button>{homework&&!skipped&&<MasteryEditor lesson={lesson} shared={shared}/>}</div>)}</div></details>}
    {practice.length>0&&<details className="panel disclosure knowledge-detail-list"><summary><ClipboardList size={19}/> Практические блоки <span className="pill">{practice.length}</span></summary><div className="knowledge-lessons">{practice.map(i=><button className="knowledge-list-row" key={i.id} onClick={()=>open({type:"blockDetail",id:i.id})}><div><small>{formatDay(i.day)}</small><strong>{i.title}</strong></div><span className={"pill"+(i.checked?" positive":"")}>{i.checked?"Готово":"В плане"}</span></button>)}</div></details>}
    {!card.lessons.length&&!practice.length&&<p className="hint">В этом разделе пока нет точных записей. Его можно использовать для самостоятельной оценки и повторения.</p>}
  </div>;
}
export function MockTaskInputs({rows,setRows,subject}:{rows:MockTaskScore[];setRows:(rows:MockTaskScore[])=>void;subject:KnowledgeSubject}){
  const [expanded,setExpanded]=useState(rows.length>0);
  const update=(index:number,partial:Partial<MockTaskScore>)=>setRows(rows.map((r,i)=>i===index?{...r,...partial}:r));
  function add(){const used=new Set(rows.map(r=>r.number));let n=1;while(used.has(String(n)))n++;setRows([...rows,{number:String(n),max:1,earned:0,status:"checked"}]);setExpanded(true)}
  return <details className="panel disclosure mock-task-editor" open={expanded} onToggle={e=>setExpanded(e.currentTarget.open)}><summary><ClipboardList size={19}/> Разбор по номерам заданий <span className="pill">{rows.length}</span></summary><div className="mock-task-editor-body"><p className="quiet">Необязательно. Добавляй номера из фактического варианта и баллы по его критериям. {subject==="math"&&<>В утверждённом ЕГЭ-2027 по профильной математике 19 задач и 32 первичных балла; курсовая нумерация может отличаться. </>} Неизученное не считается ошибкой в аналитике.</p>{rows.map((r,index)=><div className="task-score-editor" key={index}><div className="task-score-fields"><label>№<input aria-label={"Номер задания "+(index+1)} value={r.number} maxLength={5} onChange={e=>update(index,{number:e.target.value})} placeholder="1"/></label><label>Получено<input type="number" aria-label={"Получено за задание "+(index+1)} value={r.earned} disabled={r.status==="notStudied"} min={0} max={r.max||30} onChange={e=>update(index,{earned:Number(e.target.value)})}/></label><label>Максимум<input type="number" aria-label={"Максимум за задание "+(index+1)} value={r.max} min={1} max={30} onChange={e=>update(index,{max:Number(e.target.value)})}/></label><IconButton label={"Убрать задание "+(index+1)} onClick={()=>setRows(rows.filter((_,i)=>i!==index))}><Trash2 size={17}/></IconButton></div>
      <label className="editor-label">Раздел карты (если известен)<span className="native-select"><select aria-label={"Раздел задания "+(index+1)} value={r.topicKey??""} onChange={e=>update(index,{topicKey:e.target.value||undefined})}><option value="">Без привязки</option>{knowledgeDefinitions.filter(k=>k.subject===subject).map(k=><option key={k.id} value={k.id}>{k.title}</option>)}</select></span></label>
      <label className="check-label task-unlearned"><input type="checkbox" checked={r.status==="notStudied"} onChange={e=>update(index,{status:e.target.checked?"notStudied":"checked",...(e.target.checked?{earned:0}:{})})}/><span>Тема ещё не пройдена</span></label><label className="editor-label">Что пошло не так?<input value={r.note??""} maxLength={280} placeholder="Например: потерял знак" onChange={e=>update(index,{note:e.target.value})}/></label>
    </div>)}<button type="button" className="button subtle" disabled={rows.length>=50} onClick={add}><Plus size={17}/> Добавить номер</button></div></details>
}
export function MockAnalysis({shared}:{shared:Shared}){
  const [subject,setSubject]=useState<KnowledgeSubject>("math");
  const [kind,setKind]=useState<"all"|"full"|"thematic">("all");
  const [weakOnly,setWeakOnly]=useState(false);
  const stats=useMemo(()=>mockTaskAnalytics(shared.state,subject,kind),[shared.state,subject,kind]);
  const checked=stats.reduce((n,s)=>n+s.checked,0);
  const earned=stats.reduce((n,s)=>n+s.earned,0),max=stats.reduce((n,s)=>n+s.maximum,0);
  const notStudied=stats.reduce((n,s)=>n+s.notStudied,0);
  const weak=stats.filter(s=>s.errors>0);
  const visible=weakOnly?[...weak].sort((a,b)=>(a.percent??101)-(b.percent??101)):stats;
  return <section className="panel padded mock-analysis"><SectionTitle title="Аналитика по заданиям" sub="Только те номера и первичные баллы, которые ты записал в пробниках."/><div className="toolbar-spread"><Select label="Предмет аналитики" value={subject} change={v=>setSubject(v as KnowledgeSubject)}><SubjectOptions mixed={false}/></Select><Select label="Тип вариантов для аналитики" value={kind} change={v=>setKind(v as typeof kind)}><option value="all">Все варианты</option><option value="full">Полные</option><option value="thematic">Тематические</option></Select><button className="button subtle" aria-pressed={weakOnly} onClick={()=>setWeakOnly(!weakOnly)}><Filter size={16}/>{weakOnly?"Показать все":"Только ошибки"}</button></div>
    {stats.length?<><div className="knowledge-kpis mock-kpis"><div><small>Баллы от проверенных</small><strong>{max?Math.round(earned/max*100)+"%":"—"}</strong><p>{earned} / {max} первичных</p></div><div><small>Проверок</small><strong>{checked}</strong><p>Не изучено: {notStudied}</p></div><div><small>Номеров с ошибками</small><strong>{weak.length}</strong><p>Из {stats.length} записанных</p></div></div><div className="number-matrix" role="list" aria-label="Результаты по номерам">{stats.map(s=><div key={s.number} className={"number-tile "+(s.percent===null?"unknown":s.percent<70?"low":s.percent<100?"partial":"high")} role="listitem" title={"№"+s.number+": "+(s.percent===null?"не изучено":s.earned+" из "+s.maximum)}><b>№{s.number}</b><small>{s.percent===null?"—":s.percent+"%"}</small></div>)}</div>
      <div className="task-analytics-list">{visible.map(s=>{
        const errorTask=s.lastError??s.latest;
        const topic=errorTask?.topicKey?knowledgeDefinitions.find(k=>k.id===errorTask.topicKey):undefined;
        const canReview=s.errors>0;
        return <article className="task-analytics-row" key={s.number}><span className="task-number">№{s.number}</span><div className="task-analytics-copy"><strong>{topic?.title??"Задание из варианта курса"}</strong><small>{s.checked} проверок · ошибок / неполных решений: {s.errors}{s.notStudied?" · не изучено: "+s.notStudied:""}</small>{s.latest?.note&&<p>{s.latest.note}</p>}<progress value={s.earned} max={s.maximum||1} className={"subject-progress "+subject}/></div><div className="task-result-value"><b>{s.maximum?s.earned+"/"+s.maximum:"—"}</b><small>{s.percent===null?"Нет оценки":s.percent+"%"}</small></div>{canReview&&<button className="button subtle repeat-task" disabled={shared.locked} onClick={()=>shared.open({type:"weak",subject,knowledgeKey:topic?.id,title:("Задание №"+s.number+(topic?" · "+topic.title:"")),note:errorTask?.note??"Вернуться к ошибкам из последних проверенных вариантов; решить свежую аналогичную задачу курса."})}><RotateCcw size={16}/> Повторить</button>}</article>
      })}{!visible.length&&<p className="quiet small-pad">По этому фильтру нет ошибок.</p>}</div>
    </>:<Empty icon={Target} title="Пока нет разбора по номерам" text="В карточке результата можно добавить баллы отдельных заданий. Стартовая диагностика не нужна." children={<button className="button subtle" disabled={shared.locked} onClick={()=>shared.open({type:"mock",subject})}><Plus size={17}/> Записать результат</button>}/>}
    <p className="quiet">Номера взяты из твоих вариантов. Результаты разных типов можно отфильтровать; проценты не являются прогнозом балла ЕГЭ. {subject==="math"&&<>Не сравнивай напрямую номера из проектного формата 20 заданий с актуальными 19: связывай задачу с разделом карты знаний.</>}</p>
  </section>;
}
