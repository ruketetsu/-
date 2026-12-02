import {z} from "zod";
import {
  actualLabel,addDays,allAgenda,allLessons,completionAction,dateAt,dayActual,dayLimit,dayLoad,formatDay,isActionable,lessonMarks,minutesLabel,monday,pendingReviews,reviewQueue,topicReady,studyPlan,studyProgress,sumSeconds,trackNames,videoMode,videoLoad,StudyRuleError,type AgendaItem,type PracticeSubject,type StudyAction,type StudySnapshot,
} from "./ignat-core";
import {buildKnowledge,knowledgeStatusLabels} from "./ignat-knowledge";
import {knowledgeDefinitions,type KnowledgeSubject} from "./ignat-knowledge-data";
import {plannerDefaults,previewReplan,routeSummary,weeklyReport,type ReplanPreview} from "./ignat-planner";
import {calendarDateSchema,plannerSettingsSchema} from "./ignat-planner-types";
import {loadStudy,writeStudy,WorkspaceStorageError} from "./ignat-store";
import {dailyThought} from "./ignat-quotes";
import {dailyQuote} from "./ignat-authors";
import {assistantContext} from "./ignat-assistant";

const studySubject=z.enum(["math","physics","russian","mixed"]);
const knowledgeSubject=z.enum(["math","physics","russian"]);
const stableId=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,62}$/);
const reqId=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{7,47}$/);
const str=(max:number)=>z.string().trim().min(1).max(max);
const field=(description:string)=>({type:"string",description});
const dayField={type:"string",format:"date",description:"Дата YYYY-MM-DD в часовом поясе Екатеринбурга. Если не указана — сегодня."};
const subjectField={type:"string",enum:["math","physics","russian","mixed"],description:"Предмет занятия."};
const knowledgeSubjectField={type:"string",enum:["math","physics","russian"],description:"Предмет."};
const idField={type:"string",description:"Точный ID из get_study_day или search_webinars."};
const numberField=(description:string,min:number,max:number)=>({type:"integer",minimum:min,maximum:max,description});
const booleanField=(description:string)=>({type:"boolean",description});
const schema=(properties:Record<string,unknown>,required:string[]=[])=>({type:"object",properties,required,additionalProperties:false});
const settingsInputSchema=schema({start:dayField,dailyMinutes:numberField("Дневной рабочий потолок в минутах; абсолютный максимум 660, каникулы и свободные даты ограничиваются отдельно.",240,660),weeklyMinutes:numberField("Рабочий потолок недели в минутах.",1200,4200),includePastOptional:booleanField("Включать ли необязательные занятия из прошедших дней.")},["start","dailyMinutes","weeklyMinutes","includePastOptional"]);
type Definition={name:string;title:string;description:string;inputSchema:ReturnType<typeof schema>;annotations:{readOnlyHint:boolean;destructiveHint:boolean;idempotentHint:boolean;openWorldHint:boolean}};
function tool(name:string,title:string,description:string,inputSchema:ReturnType<typeof schema>,readOnly=true,destructive=false,idempotent=true):Definition{
  return {name,title,description,inputSchema,annotations:{readOnlyHint:readOnly,destructiveHint:destructive,idempotentHint:idempotent,openWorldHint:false}};
}
export const ignatTools:Definition[]=[
  tool("get_assistant_context","Контекст помощника Игнат","Читает краткую актуальную сводку: план дня, неделю, фактическое время, незакрытые блоки, слабые темы, сроки и цитату с автором. Ничего не меняет.",schema({date:dayField})),
  tool("get_study_day","План дня Игната","Читает актуальный календарь, статусы и длительность блоков за день; реальные часы и мысль дня. Ничего не меняет.",schema({date:dayField})),
  tool("get_study_week","Комплект недели","Читает все занятия выбранной недели, недельный итог и ограничения. Сначала используй этот инструмент для вопросов о ближайшем расписании.",schema({date:dayField})),
  tool("get_progress","Прогресс и сроки","Показывает текущий прогресс, оставшуюся нагрузку, незакрытые блоки, сценарный прогноз обоих личных рубежей и последние сохранённые полные пробники. Не прогнозирует баллы.",schema({})),
  tool("get_knowledge_map","Карта знаний","Читает освоение разделов, реальные отметки вебинаров и ДЗ, оценки навыка и связанную практику. Просмотр не считается мастерством.",schema({subject:knowledgeSubjectField})),
  tool("get_weak_topics","Ошибки и повторы","Читает личную очередь повторений и заметки к слабым темам. Не меняет даты повторения.",schema({subject:subjectField,due_only:booleanField("Только темы, которые пора повторить сегодня или раньше.")})),
  tool("search_webinars","Найти вебинар","Поиск в точном каталоге Игната по подстроке названия или ID. Возвращает реальные ID, плановые даты и статусы; не предполагает, что запись доступна без проверки курса.",schema({query:field("Название, тема или ID."),subject:knowledgeSubjectField,limit:numberField("Максимум результатов.",1,30)},["query"])),
  tool("mark_study_block","Отметить завершение","Отмечает конкретный фактически выполненный вебинар, ДЗ или практикум. Вызывай только по явной просьбе пользователя об отметке его выполнения; не отмечай по таймеру или расписанию. Сначала получи точный block_id. Снятие отметок выполняется на сайте.",schema({block_id:idField},["block_id"]),false,false,true),
  tool("record_study_time","Записать время занятия","Сохраняет сообщённую пользователем фактическую длительность. Не используй плановую длительность как факт. Стабильный request_id предотвращает дубли при повторном вызове. Если итог YPT уже записан по этому предмету и дню, не прибавляется к нему.",schema({request_id:field("Уникальный стабильный ID этой записи (8–48 букв, цифр, дефисов). Повтор запроса использует тот же ID."),title:field("Краткое название проведённого занятия."),subject:subjectField,date:dayField,minutes:numberField("Фактически потраченные минуты.",1,1440)},["request_id","title","subject","minutes"]),false,false,true),
  tool("add_weak_topic","Записать слабую тему","Добавляет описанный пользователем пробел в очередь интервальных повторений. Стабильный request_id защищает от дублей. Не создавай тему без явной просьбы, не выдумывай ошибки.",schema({request_id:field("Стабильный уникальный ID, 8–48 букв, цифр, дефисов."),title:field("Какой навык стоит повторить."),subject:subjectField,note:field("Причина ошибки или вывод пользователя."),knowledge_key:field("Точный ID раздела, если известен из карты знаний.")},["request_id","title","subject"]),false,false,true),
  tool("preview_replan","Рассчитать новый график","Только предпросмотр адаптивного пересчёта. Выдаёт прогноз, нагрузки, изменения и подпись плана без записи дат. Покажи пользователю сроки, число переносов и предупреждения, запроси явное согласие. Нельзя считать расчёт подтверждением.",schema({start:dayField,daily_minutes:numberField("Дневной рабочий потолок минут.",240,660),weekly_minutes:numberField("Недельный рабочий потолок минут.",1200,4200),include_past_optional:booleanField("Переносить также пропущенные необязательные занятия.")})),
  tool("apply_replan","Применить согласованный график","Меняет календарь на основе конкретного свежего preview_replan. Только после отдельного явного подтверждения пользователем показанного плана! Передай неизменённые settings, expected_revision и signature из предпросмотра и confirmed=true. Не меняет отметки. При устаревшем плане нужен новый предпросмотр и согласие.",schema({settings:settingsInputSchema,expected_revision:numberField("Ревизия из предпросмотра.",0,2147483647),signature:field("Подпись конкретного предпросмотра."),confirmed:booleanField("true только если пользователь явно подтвердил этот вариант после просмотра.")},["settings","expected_revision","signature","confirmed"]),false,true,false),
];

const noArgs=z.object({}).strict();
const validators={
  get_assistant_context:z.object({date:calendarDateSchema.optional()}).strict(),
  get_study_day:z.object({date:calendarDateSchema.optional()}).strict(),
  get_study_week:z.object({date:calendarDateSchema.optional()}).strict(),
  get_progress:noArgs,
  get_knowledge_map:z.object({subject:knowledgeSubject.optional()}).strict(),
  get_weak_topics:z.object({subject:studySubject.optional(),due_only:z.boolean().optional()}).strict(),
  search_webinars:z.object({query:str(180),subject:knowledgeSubject.optional(),limit:z.number().int().min(1).max(30).optional()}).strict(),
  mark_study_block:z.object({block_id:stableId}).strict(),
  record_study_time:z.object({request_id:reqId,title:str(240),subject:studySubject,date:calendarDateSchema.optional(),minutes:z.number().int().min(1).max(1440)}).strict(),
  add_weak_topic:z.object({request_id:reqId,title:str(210),subject:studySubject,note:z.string().trim().max(650).optional(),knowledge_key:stableId.optional()}).strict(),
  preview_replan:z.object({start:calendarDateSchema.optional(),daily_minutes:z.number().int().min(240).max(660).optional(),weekly_minutes:z.number().int().min(1200).max(4200).optional(),include_past_optional:z.boolean().optional()}).strict(),
  apply_replan:z.object({settings:plannerSettingsSchema,expected_revision:z.number().int().min(0),signature:z.string().regex(/^[a-f0-9]{8}$/),confirmed:z.literal(true)}).strict(),
};
export const MCP_VERSION="2026-07-28";
const toBlock=(row:AgendaItem)=>({id:row.id,date:row.day,title:row.title,subject:trackNames[row.subject],subject_id:row.subject,type:row.kind,video_format:videoMode(row),minutes:row.minutes,detail:row.detail,priority:row.priority,completed:row.checked,confirmed_duplicate:!!row.skipped,blocked:!!row.blocked});
function compactPreview(preview:ReplanPreview,revision:number){
  return {expected_revision:revision,signature:preview.signature,settings:preview.settings,remaining_theory:preview.theory,remaining_final:preview.final,by_subject:preview.subjects,changes:preview.changes.length,required_moves:preview.changes.filter(c=>c.priority==="required").length,reserve_moves:preview.changes.filter(c=>c.priority==="reserved").length,optional_moves:preview.changes.filter(c=>c.priority==="optional").length,before_peak_day_minutes:preview.beforePeak,after_peak_day_minutes:preview.peak,before_peak_week_minutes:preview.beforeWeekPeak,after_peak_week_minutes:preview.weekPeak,backlog_before:preview.beforeBacklog,backlog_after:preview.remainingBacklog,warnings:preview.warnings,unplaced_count:preview.issues.length,issues:preview.issues.slice(0,12),first_changes:preview.changes.slice(0,30),all_changes_available_on_site:"/\u0023planner",applicable:preview.issues.length===0};
}
function assertTool(v:unknown,message:string):asserts v {if(!v)throw new StudyRuleError(message)}
export async function runIgnatTool(name:string,args:unknown,db:D1Database,userId:string,today=dateAt()):Promise<unknown>{
  if(!Object.hasOwn(validators,name))throw new StudyRuleError("Неизвестный инструмент Игната.");
  const key=name as keyof typeof validators;
  // Each case uses its own validator for inferred arguments and rejects unknown keys.
  const snapshot=await loadStudy(db,userId);
  const {state,revision}=snapshot;
  const items=allAgenda(state);
  switch(key){
    case "get_assistant_context":{
      const a=validators[key].parse(args??{});return assistantContext(snapshot,a.date??today,today);
    }
    case "get_study_day":{
      const a=validators[key].parse(args??{}),day=a.date??today;
      const rows=items.filter(r=>r.day===day);
      return {day,day_limit_minutes:Math.min(dayLimit(day),plannerDefaults(state,today).dailyMinutes),load:dayLoad(rows),video_load:videoLoad(rows),progress:studyProgress(rows),recorded_minutes:Math.floor(sumSeconds(dayActual(state,day))/60),blocks:rows.map(toBlock),quote:dailyQuote(day).text,quote_author:dailyQuote(day).author.name,quote_source:dailyQuote(day).source,quote_url:dailyQuote(day).url,reflection:dailyThought(day),revision};
    }
    case "get_study_week":{
      const a=validators[key].parse(args??{}),start=monday(a.date??today);
      const days=Array.from({length:7},(_,i)=>addDays(start,i));
      const report=weeklyReport(state,today,start,items);
      return {revision,report:{...report,mocks:report.mocks.map(r=>({id:r.id,title:r.title,subject:r.subject,score:r.score,day:r.day,kind:r.kind}))},days:days.map(day=>({day,day_limit_minutes:Math.min(dayLimit(day),plannerDefaults(state,today).dailyMinutes),load:dayLoad(items.filter(r=>r.day===day)),video_load:videoLoad(items.filter(r=>r.day===day)),blocks:items.filter(r=>r.day===day).map(toBlock)}))};
    }
    case "get_progress":{
      validators[key].parse(args??{});
      const draft=previewReplan(state,today,plannerDefaults(state,today));
      return {revision,today,progress:studyProgress(items),by_schedule:routeSummary(state,today,items),forecast:compactPreview(draft,revision),due_reviews:pendingReviews(state,today).length+reviewQueue(state).filter(q=>q.due<=today&&topicReady(state,q.topic)).length,latest_mock_results:Object.values(state.mockResults??{}).filter(r=>r.kind==="full").sort((a,b)=>b.day.localeCompare(a.day)).slice(0,9).map(r=>({title:r.title,day:r.day,subject:r.subject,score:r.score,points:r.points}))};
    }
    case "get_knowledge_map":{
      const a=validators[key].parse(args??{});
      return {revision,groups:buildKnowledge(state,items).filter(g=>!a.subject||g.subject===a.subject).map(g=>({id:g.id,subject:g.subject,title:g.title,status:knowledgeStatusLabels[g.status],named_required:g.required,watched:g.watched,homework:g.homework,practice_done:g.practiceDone,practice_total:g.practice,active_repeats:g.weak.length+g.legacyWeak,assessment:g.assessment,mock_earned:g.mockEarned,mock_max:g.mockMax,latest_mock_errors:g.mockRecentErrors}))};
    }
    case "get_weak_topics":{
      const a=validators[key].parse(args??{});
      const rows=Object.values(state.weakTopics??{}).filter(r=>r.due&&(!a.subject||r.subject===a.subject)&&(!a.due_only||r.due!<=today)).sort((a,b)=>a.due!.localeCompare(b.due!));
      const legacy=reviewQueue(state).filter(q=>topicReady(state,q.topic)&&(!a.subject||q.topic.subject===a.subject)&&(!a.due_only||q.due<=today)).map(q=>({id:q.topic.id,title:q.topic.title,subject:q.topic.subject,note:q.repeat.note,due:q.due,stage:q.repeat.stage,source:"прежняя карточка"}));
      return {revision,today,total:rows.length+legacy.length,legacy_reviews:legacy,topics:rows.slice(0,60).map(r=>({id:r.id,title:r.title,subject:r.subject,note:r.note,due:r.due,stage:r.stage,knowledge_key:r.knowledgeKey}))};
    }
    case "search_webinars":{
      const a=validators[key].parse(args??{});
      const query=a.query.toLocaleLowerCase("ru");
      const lessons=allLessons(state).filter(l=>(!a.subject||l.subject===a.subject)&&(l.title+" "+l.id).toLocaleLowerCase("ru").includes(query));
      const dates=new Map(items.filter(r=>r.kind==="webinar").map(r=>[r.lessonId,r.day]));
      return {revision,total:lessons.length,results:lessons.slice(0,a.limit??15).map(l=>({id:l.id,block_id:"web-"+l.id,homework_block_id:"hw-"+l.id,title:l.title,subject:l.subject,...lessonMarks(state,l),confirmed_duplicate:!!state.skipped?.[l.id],planned_date:dates.get(l.id)??null,planned_video_minutes:l.video,planned_homework_minutes:l.homework}))};
    }
    case "mark_study_block":{
      const a=validators[key].parse(args??{}),row=items.find(i=>i.id===a.block_id);
      assertTool(row,"Такой блок не найден. Сначала прочитай расписание.");
      assertTool(!row.skipped&&row.priority!=="reserved","Нельзя автоматически отмечать подтверждённые повторы и прогнозные окна.");
      if(row.checked)return {status:"already_done",block:toBlock(row),revision};
      assertTool(isActionable(row),"Сначала заверши соответствующий вебинар или ДЗ.");
      const next=await writeStudy(db,userId,completionAction(row,true),today);
      return {status:"saved",revision:next.revision,block:toBlock(allAgenda(next.state).find(i=>i.id===row.id)??row)};
    }
    case "record_study_time":{
      const a=validators[key].parse(args??{}),day=a.date??today,id="chat-time-"+a.request_id;
      const existing=state.sessions?.[id];
      if(existing){
        assertTool(existing.title===a.title&&existing.subject===a.subject&&existing.day===day&&existing.seconds===a.minutes*60,"ID уже использован для другой сессии.");
        return {status:"already_saved",id,revision};
      }
      const result=await writeStudy(db,userId,{type:"logTime",id,title:a.title,subject:a.subject,day,minutes:a.minutes,insertOnly:true},today);
      return {status:"saved",id,day,minutes:a.minutes,revision:result.revision,covered_by_ypt:result.state.yptTotals?.[day]?.[a.subject]!==undefined};
    }
    case "add_weak_topic":{
      const a=validators[key].parse(args??{}),id="chat-weak-"+a.request_id;
      const old=state.weakTopics?.[id];
      if(old){
        assertTool(old.title===a.title&&old.subject===a.subject,"ID уже использован для другой темы.");
        return {status:"already_saved",topic:old,revision};
      }
      const next=await writeStudy(db,userId,{type:"weakTopic",id,subject:a.subject,title:a.title,note:a.note??"",knowledgeKey:a.knowledge_key,insertOnly:true},today);
      return {status:"saved",topic:next.state.weakTopics?.[id],revision:next.revision};
    }
    case "preview_replan":{
      const a=validators[key].parse(args??{}),defaults=plannerDefaults(state,today);
      const preview=previewReplan(state,today,{start:a.start??defaults.start,dailyMinutes:a.daily_minutes??defaults.dailyMinutes,weeklyMinutes:a.weekly_minutes??defaults.weeklyMinutes,includePastOptional:a.include_past_optional??defaults.includePastOptional});
      return {...compactPreview(preview,revision),applicable:preview.issues.length===0&&!state.timer,active_timer:!!state.timer,confirmation_required:true,video_constraints:"Одна теория математики и одна теория физики + один практический вебинар ИЛИ самостоятельный существенный практикум. Если теорий меньше двух, не более двух вебинаров. ДЗ и короткое повторение не считаются отдельными видео. Формат не вышедших записей прогнозный."};
    }
    case "apply_replan":{
      const a=validators[key].parse(args??{});
      const changeCount=previewReplan(state,today,a.settings).changes.length;
      const next=await writeStudy(db,userId,{type:"replan",settings:a.settings,expectedRevision:a.expected_revision,signature:a.signature},today);
      return {status:"saved",revision:next.revision,changes:changeCount,route:routeSummary(next.state,today),note:"Новый календарь сохранён. Отметки и журнал не изменены."};
    }
  }
}
