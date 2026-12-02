import {z} from "zod";
import {
  allAgenda,allLessons,allTopics,calendarChangeIssues,customPracticeSchema,dateSchema,dayLimit,durationSchema,getPractice,idSchema,knownSchema,lessonById,lessonMarks,lessonSchema,masteryHistorySchema,mockSchema,practiceSubjectSchema,reserveById,studyPlan,subjectNames,topicSchema,weekSchema,yptSchema,StudyRuleError,type Workspace,
} from "./ignat-core";
import {knowledgeDefinitions} from "./ignat-knowledge-data";
import {excludedByFipiReview} from "./ignat-content";
import {planningPreferencesSchema} from "./ignat-planner-types";

const idRecord=<T extends z.ZodTypeAny>(schema:T)=>z.record(idSchema,schema);
const dateRecord=<T extends z.ZodTypeAny>(schema:T)=>z.record(dateSchema,schema);
const plainText=(max:number)=>z.string().max(max);
const attempt=z.object({status:z.enum(["open","done","error","known"]),at:dateSchema,note:plainText(420).optional(),errorAt:dateSchema.optional()});
const review=z.object({due:dateSchema.nullable(),stage:z.number().int().min(0).max(6),weak:z.boolean(),note:plainText(420),log:z.array(z.object({date:dateSchema,result:z.enum(["clean","error"])})).max(32)});
const weak=z.object({id:idSchema,title:plainText(210).min(1),subject:practiceSubjectSchema,note:plainText(650),created:dateSchema,due:dateSchema.nullable(),stage:z.number().int().min(0).max(6),entryId:idSchema.optional(),knowledgeKey:idSchema.optional(),log:z.array(z.object({day:dateSchema,result:z.enum(["clean","error"])})).max(40)});
const session=z.object({id:idSchema,title:plainText(240).min(1),subject:practiceSubjectSchema,day:dateSchema,seconds:z.number().int().min(1).max(86400),source:z.enum(["timer","manual"]),entryId:idSchema.optional(),parts:dateRecord(z.number().int().min(0).max(86400)).optional()}).refine(s=>!s.parts||Object.values(s.parts).reduce((a,b)=>a+b,0)===s.seconds);
const safeLink=z.string().max(1200).refine(v=>!v||/^https?:\/\//i.test(v)&&URL.canParse(v));
const dataSchema=z.object({
  topics:idRecord(topicSchema).optional(),weeks:dateRecord(weekSchema).optional(),
  lessons:idRecord(lessonSchema.extend({watched:z.boolean().optional(),doneHomework:z.boolean().optional()})).optional(),
  schedule:idRecord(dateSchema.nullable()).optional(),durations:idRecord(durationSchema).optional(),
  marks:idRecord(z.object({watched:z.boolean().optional(),homework:z.boolean().optional()})).optional(),
  attempts:idRecord(attempt).optional(),reviews:idRecord(review).optional(),known:idRecord(knownSchema).optional(),extras:idRecord(z.boolean()).optional(),
  skipped:idRecord(plainText(280).min(1)).optional(),assigned:idRecord(idSchema).optional(),reserveOutcome:idRecord(z.enum(["duplicate","practiced"])).optional(),notes:idRecord(z.object({text:plainText(650),day:dateSchema})).optional(),
  blockDates:idRecord(dateSchema).optional(),customPractice:idRecord(customPracticeSchema).optional(),
  sessions:idRecord(session).optional(),yptTotals:dateRecord(yptSchema.refine(t=>Object.values(t).reduce((a,b)=>a+b,0)<=1440)).optional(),
  weakTopics:idRecord(weak).optional(),mockResults:idRecord(mockSchema).optional(),lessonLinks:idRecord(safeLink).optional(),bookmarks:idRecord(z.boolean()).optional(),
  mastery:idRecord(masteryHistorySchema).optional(),knowledge:idRecord(z.object({level:z.enum(["needsReview","guided","independent"]),day:dateSchema,evidence:plainText(420)})).optional(),plannerPreferences:planningPreferencesSchema.optional(),completedAt:idRecord(dateSchema).optional(),lessonDifficulty:idRecord(z.object({level:z.enum(["easy","normal","hard"]),day:dateSchema})).optional(),lessonFormats:idRecord(z.enum(["theory","practice"])).optional(),
}).strip();
type BackupData=z.infer<typeof dataSchema>;
type Category={key:string;label:string;added:number;conflict:number;unchanged:number;ignored:number};
export type BackupPreview={signature:string;added:number;conflicts:number;unchanged:number;ignored:number;categories:Category[];issues:string[];warnings:string[];state:Workspace};
const fieldLabels:Record<string,string>={
  topics:"Карточки тем",weeks:"Комплекты недель",lessons:"Добавленные вебинары",schedule:"Даты вебинаров",durations:"Длительности",customPractice:"Свои практикумы",assigned:"Заполнение резервов",reserveOutcome:"Решения по резервам",blockDates:"Переносы блоков",marks:"Просмотр и ДЗ",extras:"Практикумы",attempts:"Попытки заданий",reviews:"Повторения карточек",known:"Знакомые задания",notes:"Заметки",skipped:"Подтверждённые повторы",sessions:"Учебные сессии",yptTotals:"Итоги YPT",weakTopics:"Слабые темы",mockResults:"Пробники",lessonLinks:"Ссылки",bookmarks:"Закладки",knowledge:"Самооценки знаний",mastery:"Самостоятельные проверки уроков",plannerPreferences:"Настройки пересчёта",completedAt:"Даты выполнения",lessonDifficulty:"Оценки сложности",lessonFormats:"Форматы вебинаров"
};
const calendarFields=["lessons","topics","weeks","durations","customPractice","schedule","assigned","reserveOutcome","blockDates","plannerPreferences"] as const;
const progressFields=["marks","extras","attempts","reviews","known","notes","skipped","sessions","yptTotals","weakTopics","mockResults","lessonLinks","bookmarks","knowledge","mastery","completedAt","lessonDifficulty","lessonFormats"] as const;
const has=(v:unknown,k:string)=>!!v&&Object.hasOwn(v as object,k);
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
function hash(s:string){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return (h>>>0).toString(16).padStart(8,"0")}
function decode(payload:string):{data:BackupData;warnings:string[]}{
  if(payload.length>1_500_000)throw new StudyRuleError("Файл больше допустимого размера (1,5 млн символов).");
  let raw:unknown;
  try{raw=JSON.parse(payload.replace(/^\uFEFF/,""))}catch{throw new StudyRuleError("Выбери JSON, экспортированный из Игната.")}
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw new StudyRuleError("Неверная структура резервной копии.");
  const record=raw as Record<string,unknown>;
  const root=record.state&&typeof record.state==="object"?record.state as Record<string,unknown>:record;
  const checked=dataSchema.safeParse(root);
  if(!checked.success)throw new StudyRuleError("Копия содержит некорректные поля: "+checked.error.issues.slice(0,4).map(i=>i.path.join(".")).join(", "));
  const data=checked.data;
  if(!Object.keys(data).length)throw new StudyRuleError("В файле не найдено данных Игната.");
  const warnings=["Восстановление добавляет только отсутствующие записи. Конфликты с текущими данными сохраняются в пользу текущих данных."];
  if(root.timer)warnings.push("Незавершённый таймер из копии не запускается. Восстанавливаются только сохранённые сессии.");
  if(root.replanUndo)warnings.push("Старое действие отмены пересчёта не восстанавливается.");
  return {data,warnings};
}
export function previewBackup(current:Workspace,payload:string,includeCalendar:boolean,today:string):BackupPreview{
  const {data,warnings}=decode(payload);
  const state=structuredClone(current);
  const target=state as unknown as Record<string,unknown>;
  const issues:string[]=[];
  const cats:Category[]=[];
  function checkRow(key:string,id:string,value:any){
    if(["lessons","topics","customPractice","known","sessions","weakTopics","mockResults"].includes(key)&&value.id!==id)return false;
    if(key==="weeks")return value.start===id;
    if(key==="lessons"&&lessonById(current,id)&&!has(current.lessons,id))return false;
    if((key==="schedule"&&excludedByFipiReview(id))||(key==="assigned"&&excludedByFipiReview(value)))return false;
    if(["schedule","durations","marks","skipped","lessonLinks","bookmarks","lessonDifficulty","lessonFormats"].includes(key)&&!lessonById(state,id))return false;
    if(key==="customPractice"&&getPractice(current,id)&&!has(current.customPractice,id))return false;
    if(key==="assigned"){const slot=reserveById(id),lesson=lessonById(state,value);return !!slot&&!!lesson&&slot.subject===lesson.subject}
    if(key==="reserveOutcome"){const slot=reserveById(id);return !!slot&&!state.assigned?.[id]&&(value!=="practiced"||slot.kind==="click")}
    if(key==="extras")return !!getPractice(state,id)||(id.endsWith("-hw")&&!!reserveById(id.slice(0,-3)));
    if(key==="attempts")return allTopics(state).some(t=>t.tasks.some(task=>task.id===id));
    if(key==="reviews")return allTopics(state).some(t=>t.id===id);
    if(key==="skipped"){const lesson=lessonById(state,id);return !!lesson&&!lessonMarks(state,lesson).watched&&!lessonMarks(state,lesson).homework}
    if(key==="weakTopics"&&value.knowledgeKey)return knowledgeDefinitions.some(k=>k.id===value.knowledgeKey&&k.subject===value.subject);
    if(key==="mockResults")return value.day<=today&&(value.taskScores??[]).every((t:any)=>!t.topicKey||knowledgeDefinitions.some(k=>k.id===t.topicKey&&k.subject===value.subject));
    if(key==="sessions")return value.day<=today&&(!value.parts||Object.keys(value.parts).every(d=>d<=today));
    if(key==="yptTotals")return id<=today;
    if(key==="mastery")return !!lessonById(state,id)&&value.every((a:{day:string})=>a.day<=today);
    if(key==="knowledge")return !!knowledgeDefinitions.find(k=>k.id===id)&&value.day<=today&&(value.level!=="independent"||value.evidence.trim().length>=3);
    if(key==="completedAt")return value<=today&&allAgenda(state).some(r=>r.id===id&&r.checked&&!r.skipped);
    return true;
  }
  for(const key of [...calendarFields,...progressFields]){
    const incoming=data[key];
    if(incoming===undefined)continue;
    const cat:Category={key,label:fieldLabels[key]??key,added:0,conflict:0,unchanged:0,ignored:0};
    cats.push(cat);
    if((calendarFields as readonly string[]).includes(key)&&!includeCalendar){cat.ignored=key==="plannerPreferences"?1:Object.keys(incoming).length;continue}
    if(key==="plannerPreferences"){
      if(state.plannerPreferences===undefined){state.plannerPreferences=structuredClone(data.plannerPreferences!);cat.added++}
      else if(equal(state.plannerPreferences,incoming))cat.unchanged++;
      else cat.conflict++;
      continue;
    }
    let output=target[key] as Record<string,any>|undefined;
    if(!output){output={};target[key]=output}
    for(const [id,value] of Object.entries(incoming)){
      if(has(output,id)){
        if(equal(output[id],value))cat.unchanged++;
        else if(key==="marks"){
          const old=output[id] as {watched?:boolean;homework?:boolean};
          const src=value as typeof old;
          const merged={...src,...old};
          const lesson=lessonById(state,id);
          if(lesson&&(merged.homework??!!lesson.doneHomework)&&!(merged.watched??!!lesson.watched)){
            cat.conflict++;continue;
          }
          if(!equal(old,merged)){output[id]=merged;cat.added++}
          else cat.conflict++;
        }else cat.conflict++;
        continue;
      }
      if(!checkRow(key,id,value)){cat.ignored++;continue}
      if(key==="marks"){
        const m=value as {watched?:boolean;homework?:boolean},lesson=lessonById(state,id)!;
        if((m.homework??!!lesson.doneHomework)&&!(m.watched??!!lesson.watched)){cat.ignored++;continue}
      }
      output[id]=structuredClone(value);cat.added++;
    }
  }
  if(includeCalendar){
    const newLessons=allLessons(state);
    const knownIds=new Set(newLessons.map(l=>l.id));
    if(new Set(newLessons.map(l=>l.id)).size!==newLessons.length)issues.push("В реестре возникло совпадение ID вебинаров.");
    for(const [id,d] of Object.entries(state.schedule)){
      if(excludedByFipiReview(id))continue;
      const l=lessonById(state,id);
      if(!knownIds.has(id)||!l){issues.push("Не найден вебинар "+id);continue}
      if(d&&(d<studyPlan.start||dayLimit(d)===0||l.release&&d<l.release))issues.push("Недопустимая дата просмотра "+id);
    }
    const assigned=Object.entries(state.assigned??{}).filter(([,id])=>!excludedByFipiReview(id));
    if(new Set(assigned.map(([,l])=>l)).size!==assigned.length)issues.push("Один вебинар оказался в двух резервных окнах.");
    for(const [id,d] of Object.entries(state.blockDates??{})){
      if(d<studyPlan.start||dayLimit(d)===0)issues.push("Недопустимая дата блока "+id);
    }
  }
  issues.push(...calendarChangeIssues(current,state));
  // Preserve the active timer and every existing undo record. Restored metadata does not overwrite them.
  const added=cats.reduce((n,c)=>n+c.added,0),conflicts=cats.reduce((n,c)=>n+c.conflict,0),unchanged=cats.reduce((n,c)=>n+c.unchanged,0),ignored=cats.reduce((n,c)=>n+c.ignored,0);
  return {signature:hash(payload+"|"+includeCalendar+"|"+added+"|"+conflicts+"|"+ignored+"|"+issues.join("|")),added,conflicts,unchanged,ignored,categories:cats.filter(c=>c.added+c.conflict+c.unchanged+c.ignored>0),issues:[...new Set(issues)].slice(0,12),warnings,state};
}
