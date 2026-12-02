import {
  addDays, allAgenda, allLessons, applyAction, calendarChangeIssues, dayActual, dayLimit, formatDay, getPractice, homeworkDay, lessonById, lessonClass, lessonMarks, matchingProbe, minutesLabel, monday, reserveById, studyPlan, StudyRuleError, sumSeconds, videoMode, videoLoad, substantialPractice,
  type AgendaItem, type StudyAction, type StudySnapshot, type Workspace,
} from "./ignat-core";
import { previewBackup } from "./ignat-backup";
import { defaultPlannerPreferences, plannerSettingsSchema, type DatePatch, type PlanMove, type PlannerSettings, type PlanningPreferences } from "./ignat-planner-types";

export type PlanPhase = "theory" | "final";
export type Projection = {
  phase: PlanPhase; deadline: string; estimatedEnd: string | null; remainingMinutes: number; namedMinutes: number; reservedMinutes: number;
  unplaced: number; lateDays: number | null; bufferDays: number | null; count: number;
};
type Issue = { id: string; title: string; reason: string; priority: AgendaItem["priority"]; phase:PlanPhase };
export type ReplanPreview = {
  settings: PlannerSettings; today: string; signature: string;
  changes: PlanMove[]; issues: Issue[]; warnings: string[]; optionalPast: number;
  theory: Projection; final: Projection; finishWithOptional: string | null;
  beforePeak: number; peak: number; beforeWeekPeak: number; weekPeak: number;
  beforeBacklog: number; remainingBacklog: number;
  subjects: SubjectMilestones;
  weeks: { start:string; before:number; after:number; required:number; reserved:number; optional:number; datesChanged:number }[];
  newDates: Record<string,string>;
  unscheduled: string[];
};
export type SubjectMilestone={subject:"math"|"physics";knownEnd:string|null;coreEnd:string|null;newTheoryEnd:string|null;clickEnd:string|null;knownCount:number;forecastCount:number;forecastPracticeCount:number;clickCount:number;reservedMinutes:number};
export type SubjectMilestones=Record<"math"|"physics",SubjectMilestone>;
type Dependency = { id: string; nextDay: boolean; delayDays?: number };
type Unit = { id:string; rows:AgendaItem[]; phase:PlanPhase; essential:boolean; deps:Dependency[]; unavailable?:string };
const open=(i:AgendaItem)=>!i.checked&&!i.skipped;
const isVideo=(i:AgendaItem)=>i.kind==="webinar"||i.kind==="reserve";
const maxDate=(...dates:string[])=>dates.reduce((a,b)=>a>b?a:b,"0000-01-01");
const difference=(a:string,b:string)=>Math.round((Date.parse(a+"T00:00:00Z")-Date.parse(b+"T00:00:00Z"))/86400000);
function requirePlan(value:unknown,message:string):asserts value {if(!value)throw new StudyRuleError(message)}
export function plannerDefaults(state:Workspace,today:string):PlannerSettings {
  return {...defaultPlannerPreferences,...state.plannerPreferences,start:maxDate(studyPlan.start,today)};
}
export function phaseOf(state:Workspace,i:AgendaItem):PlanPhase {
  const slotId=i.slotId??Object.entries(state.assigned??{}).find(([,lessonId])=>lessonId===i.lessonId)?.[0];
  const slot=slotId?reserveById(slotId):undefined;
  const real=i.lessonId?lessonById(state,i.lessonId):undefined;
  const classification=i.lessonId?lessonClass(i.lessonId):undefined;
  const actualFormat=i.lessonId?(state.lessonFormats?.[i.lessonId]??real?.format??(classification?.practice||slot?.kind==="click"?"practice":"theory")):undefined;
  if(slot)return slot.kind==="click"&&actualFormat!=="theory"?"final":"theory";
  // A real late lesson classified as new theory must change the theory forecast,
  // rather than disappearing into final practice merely because of its date.
  if(i.lessonId){
    if(classification?.phase)return classification.phase==="final"&&actualFormat==="theory"?"theory":classification.phase;
    if(actualFormat==="theory")return "theory";
    const original=classification?.day??real?.release??i.day;
    return original<=studyPlan.theoryEnd?"theory":"final";
  }
  const practice=getPractice(state,i.id);
  if(practice?.phase)return practice.phase;
  const original=practice?.day??i.day;
  if(i.id.startsWith("mock-check-")||i.id.includes("-review-")){
    const probe=matchingProbe(state,i.id);
    if(probe)return probe.day<=studyPlan.theoryEnd?"theory":"final";
  }
  return original<=studyPlan.theoryEnd?"theory":"final";
}
function pairId(i:AgendaItem):string|undefined{
  if(i.kind==="webinar"&&i.lessonId)return "hw-"+i.lessonId;
  if(i.kind==="homework"&&i.lessonId)return "web-"+i.lessonId;
  if(i.kind==="reserve"&&i.slotId)return i.slotId+"-hw";
  if(i.kind==="reserve-homework"&&i.slotId)return i.slotId;
  return undefined;
}
function prereqs(state:Workspace,row:AgendaItem,byId:Map<string,AgendaItem>):{deps:Dependency[];unavailable?:string}{
  const deps:Dependency[]=[];
  if(row.kind==="homework"||row.kind==="reserve-homework"){
    const id=pairId(row);
    const lead=id?byId.get(id):undefined;
    if(!lead)return {deps,unavailable:"Не назначен исходный вебинар."};
    deps.push({id:lead.id,nextDay:true});
  }
  if(row.kind==="webinar"&&row.lessonId){
    for(const id of lessonClass(row.lessonId)?.requires??[]){
      const lesson=lessonById(state,id);
      if(lesson&&(lessonMarks(state,lesson).homework||state.skipped?.[id]))continue;
      if(!lesson||!byId.has("hw-"+id))return {deps,unavailable:"Сначала назначь исходный вебинар и его ДЗ: "+id+"."};
      deps.push({id:"hw-"+id,nextDay:false});
    }
  }
  if(row.kind==="practice"){
    const block=getPractice(state,row.id);
    const required=typeof block?.requires==="string"?[block.requires]:block?.requires??[];
    for(const id of required){
      const lesson=lessonById(state,id);
      if(block?.reviewLagDays && byId.has("web-"+id) && !state.skipped?.[id])deps.push({id:"web-"+id,nextDay:false,delayDays:block.reviewLagDays});
      if(lesson&&(lessonMarks(state,lesson).homework||state.skipped?.[id]))continue;
      if(!lesson||!byId.has("hw-"+id))return {deps,unavailable:"Сначала назначь исходный вебинар и его ДЗ: "+id+"."};
      deps.push({id:"hw-"+id,nextDay:false});
    }
    const probe=matchingProbe(state,row.id);
    if(probe&&!state.extras[probe.id]){
      if(!byId.has(probe.id))return {deps,unavailable:"Не назначен исходный пробник."};
      deps.push({id:probe.id,nextDay:true});
    }
  }
  return {deps};
}
function hashPlan(value:unknown){
  const s=JSON.stringify(value);let h=2166136261;
  for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}
  return (h>>>0).toString(16).padStart(8,"0");
}
function totalsByDay(entries:AgendaItem[],dates:Map<string,string>,start?:string,onlyOpen=false){
  const out=new Map<string,number>();
  for(const row of entries){
    if(row.skipped||(onlyOpen&&!open(row))||!dates.has(row.id))continue;
    const d=dates.get(row.id)!;
    if(start&&d<start)continue;
    out.set(d,(out.get(d)??0)+row.minutes);
  }
  return out;
}
function peak(map:Map<string,number>){return Math.max(0,...map.values())}
function weekTotals(map:Map<string,number>){
  const out=new Map<string,number>();
  for(const [d,n] of map){const w=monday(d);out.set(w,(out.get(w)??0)+n)}
  return out;
}
function projection(state:Workspace,rows:AgendaItem[],dates:Map<string,string>,issues:Issue[],phase:PlanPhase,today:string):Projection{
  const expected=rows.filter(r=>open(r)&&r.priority!=="optional"&&phaseOf(state,r)===phase);
  const deadline=phase==="theory"?studyPlan.theoryEnd:studyPlan.finish;
  const total=expected.reduce((n,r)=>n+r.minutes,0);
  const reserved=expected.filter(r=>r.priority==="reserved").reduce((n,r)=>n+r.minutes,0);
  const unplaced=expected.filter(r=>!dates.has(r.id)).length;
  const end=unplaced?null:expected.length?maxDate(...expected.map(r=>dates.get(r.id)!)):today;
  const late=end?Math.max(0,difference(end,deadline)):null;
  return {phase,deadline,estimatedEnd:end,remainingMinutes:total,namedMinutes:total-reserved,reservedMinutes:reserved,unplaced,lateDays:late,bufferDays:end?difference(deadline,end):null,count:expected.length};
}

export function subjectMilestones(state:Workspace,rows:AgendaItem[],dates:Map<string,string>):SubjectMilestones {
  const result={} as SubjectMilestones;
  for(const subject of ["math","physics"] as const){
    const own=rows.filter(r=>r.subject===subject&&!r.skipped&&!r.checked);
    const core=own.filter(r=>r.priority!=="optional"&&phaseOf(state,r)==="theory"&&(isVideo(r)||r.kind==="homework"||r.kind==="reserve-homework"));
    const known=core.filter(r=>r.kind==="webinar"||r.kind==="homework");
    const forecasts=core.filter(r=>r.kind==="reserve");
    const click=own.filter(r=>{
      const id=r.slotId??Object.entries(state.assigned??{}).find(([,lessonId])=>lessonId===r.lessonId)?.[0];
      return !!id&&reserveById(id)?.kind==="click"&&(isVideo(r)||r.kind==="homework"||r.kind==="reserve-homework");
    });
    const theory=core.filter(r=>{
      if(isVideo(r))return videoMode(r)==="theory";
      const pair=rows.find(a=>a.id===pairId(r));
      return !!pair&&videoMode(pair)==="theory";
    });
    const last=(a:AgendaItem[])=>a.length&&a.every(r=>dates.has(r.id))?maxDate(...a.map(r=>dates.get(r.id)!)):null;
    result[subject]={subject,knownEnd:last(known),coreEnd:last(core),newTheoryEnd:last(theory),clickEnd:last(click),knownCount:known.filter(isVideo).length,forecastCount:forecasts.length,forecastPracticeCount:forecasts.filter(r=>videoMode(r)==="practice").length,clickCount:click.filter(isVideo).length,reservedMinutes:own.filter(r=>r.priority==="reserved").reduce((n,r)=>n+r.minutes,0)};
  }
  return result;
}
/**
 * Deterministic, conservative reflow. Work never moves earlier than its current
 * scheduled date, except overdue work moves forward to the selected start.
 * A video and its unfinished homework are placed atomically. Known releases,
 * the ordered subject tracks, explicit homework dependencies and both phases
 * are respected. Optional work uses the remaining capacity, without deletion.
 */
export function previewReplan(state:Workspace,today:string,settingsInput:PlannerSettings):ReplanPreview {
  const settings=plannerSettingsSchema.parse(settingsInput);
  requirePlan(settings.start>=maxDate(today,studyPlan.start)&&settings.start<=addDays(maxDate(today,studyPlan.start),90),"Дата начала — от сегодня до ближайших 90 дней.");
  const start=settings.start;
  const horizon=addDays(maxDate(studyPlan.finish,start),120);
  const rows=allAgenda(state);
  const byId=new Map(rows.map(r=>[r.id,r]));
  const original=new Map(rows.map(r=>[r.id,r.day]));
  const movable=new Set<string>();
  const dependencies=new Map<string,ReturnType<typeof prereqs>>();
  const getDeps=(r:AgendaItem)=>{
    const existing=dependencies.get(r.id);
    if(existing)return existing;
    const result=prereqs(state,r,byId);
    dependencies.set(r.id,result);return result;
  };
  function include(row:AgendaItem){
    if(!open(row)||movable.has(row.id))return;
    movable.add(row.id);
    const partner=pairId(row);
    if(partner&&byId.has(partner))include(byId.get(partner)!);
    for(const dep of getDeps(row).deps){const required=byId.get(dep.id);if(required&&open(required))include(required)}
  }
  for(const r of rows){
    if(!open(r))continue;
    if(r.priority!=="optional"||r.day>=today||settings.includePastOptional)include(r);
  }
  const optionalPast=rows.filter(r=>r.priority==="optional"&&open(r)&&!movable.has(r.id)).length;
  const dates=new Map<string,string>();
  const placed=new Map<string,number>();
  const usedWeek=new Map<string,number>();
  const entriesAt=new Map<string,AgendaItem[]>();
  function insertEntry(row:AgendaItem,day:string){
    if(!row.skipped)entriesAt.set(day,[...(entriesAt.get(day)??[]),row]);
  }
  function insert(day:string,minutes:number){
    placed.set(day,(placed.get(day)??0)+minutes);
    const w=monday(day);usedWeek.set(w,(usedWeek.get(w)??0)+minutes);
  }
  // Completed and skipped rows retain the original calendar history. Unfinished
  // historical optional work is not counted as a future obligation.
  for(const r of rows){
    if(movable.has(r.id))continue;
    dates.set(r.id,r.day);
    if(!r.skipped&&(r.checked||r.day>=start)){insert(r.day,r.minutes);insertEntry(r,r.day)}
  }
  // Do not plan over time already spent during the current calendar week.
  for(let d=monday(start);d<=today&&d<=start;d=addDays(d,1)){
    const actual=Math.ceil(sumSeconds(dayActual(state,d))/60);
    const gap=actual-(placed.get(d)??0);
    if(gap>0)insert(d,gap);
  }
  const baseUsed=new Map(placed);
  const units:Unit[]=[];
  const owner=new Map<string,Unit>();
  const handled=new Set<string>();
  for(const r of rows){
    if(!movable.has(r.id)||handled.has(r.id))continue;
    const partnerId=pairId(r);
    const partner=partnerId?byId.get(partnerId):undefined;
    const pair=partner&&movable.has(partner.id)?(isVideo(r)?[r,partner]:isVideo(partner)?[partner,r]:[r]):[r];
    const unit:Unit={id:pair[0].id,rows:pair,phase:phaseOf(state,pair[0]),essential:pair.some(x=>x.priority!=="optional"),deps:[]};
    for(const row of pair){handled.add(row.id);owner.set(row.id,unit)}
    units.push(unit);
  }
  for(const u of units){
    for(const row of u.rows){
      const def=getDeps(row);
      if(def.unavailable)u.unavailable=def.unavailable;
      for(const dep of def.deps){
        if(!u.rows.some(x=>x.id===dep.id)&&!u.deps.some(x=>x.id===dep.id))u.deps.push(dep);
      }
    }
  }
  // Promote prerequisites that would otherwise be postponed with optional work.
  function promote(u:Unit,phase:PlanPhase,seen=new Set<string>()){
    if(seen.has(u.id))return;seen.add(u.id);
    u.essential=true;if(phase==="theory")u.phase="theory";
    for(const dep of u.deps){const other=owner.get(dep.id);if(other)promote(other,phase,seen)}
  }
  for(const u of units.filter(x=>x.essential))promote(u,u.phase);
  // Use the audited course sequence for named lessons, released forecasts and
  // their confirmed replacements. A catch-up cannot put a new release ahead of the backlog.
  const assignedSlots = new Map(Object.entries(state.assigned ?? {}).map(([slot, lesson]) => [lesson, slot]));
  function courseSequence(row: AgendaItem) {
    const slot = row.slotId ?? (row.lessonId ? assignedSlots.get(row.lessonId) : undefined);
    return slot ? reserveById(slot)?.sequence : row.lessonId ? lessonClass(row.lessonId)?.sequence : undefined;
  }
  const videos = units.filter(u => u.essential && u.phase === "theory" && isVideo(u.rows[0]) && courseSequence(u.rows[0]) !== undefined)
    .sort((a, b) => courseSequence(a.rows[0])! - courseSequence(b.rows[0])!);
  const previous = new Map<string, Unit>();
  for (const u of videos) {
    const subject = u.rows[0].subject, prior = previous.get(subject);
    if (prior && !u.deps.some(d => d.id === prior.id)) u.deps.push({id:prior.id, nextDay:false});
    previous.set(subject, u);
  }
  // Intensive review starts as soon as the subject's main course is complete.
  // Mock exams have their own coverage prerequisites and can overlap the end of theory.
  for(const u of units){
    const r=u.rows[0];
    const assignedId=r.slotId??Object.entries(state.assigned??{}).find(([,lessonId])=>lessonId===r.lessonId)?.[0];
    const isClick=!!assignedId&&reserveById(assignedId)?.kind==="click";
    if(u.phase!=="final"||!u.essential||!isClick)continue;
    if(r.subject!=="math"&&r.subject!=="physics")continue;
    for(const core of rows){
      if(!open(core)||core.subject!==r.subject||core.priority==="optional"||phaseOf(state,core)!=="theory")continue;
      if(core.kind!=="homework"&&core.kind!=="reserve-homework")continue;
      if(!u.rows.some(x=>x.id===core.id)&&!u.deps.some(d=>d.id===core.id))u.deps.push({id:core.id,nextDay:true});
    }
  }
  const ordered=units.sort((a,b)=>Number(b.essential)-Number(a.essential)||(a.phase==="theory"?0:1)-(b.phase==="theory"?0:1)||a.rows[0].day.localeCompare(b.rows[0].day)||rows.indexOf(a.rows[0])-rows.indexOf(b.rows[0]));
  const pending=new Set(ordered.map(u=>u.id));
  const failed=new Set<string>();
  const issues:Issue[]=[];
  function fail(u:Unit,reason:string){
    failed.add(u.id);pending.delete(u.id);
    for(const r of u.rows)issues.push({id:r.id,title:r.title,reason,priority:r.priority,phase:u.phase});
  }
  const remainingCap=(d:string)=>Math.min(settings.dailyMinutes,dayLimit(d));
  function fits(placements: {row:AgendaItem;day:string}[]){
    const days=new Map<string,number>(),weeks=new Map<string,number>();
    for(const {row,day} of placements){
      if(day>horizon||day<start||remainingCap(day)<=0)return false;
      days.set(day,(days.get(day)??0)+row.minutes);
      const w=monday(day);weeks.set(w,(weeks.get(w)??0)+row.minutes);
    }
    for(const day of days.keys()){
      const incoming=placements.filter(x=>x.day===day).map(x=>x.row);
      if(incoming.some(r=>!!videoMode(r)||substantialPractice(r))&&videoLoad([...(entriesAt.get(day)??[]),...incoming]).overloaded)return false;
    }
    return [...days].every(([d,n])=>(placed.get(d)??0)+n<=remainingCap(d))
      &&[...weeks].every(([w,n])=>(usedWeek.get(w)??0)+n<=settings.weeklyMinutes);
  }
  while(pending.size){
    let progress=false;
    for(const u of ordered){
      if(!pending.has(u.id))continue;
      if(u.unavailable){fail(u,u.unavailable);progress=true;continue}
      const bad=u.deps.find(d=>{const unit=owner.get(d.id);return unit&&failed.has(unit.id)});
      if(bad){fail(u,"Зависимый блок ещё не удалось разместить: "+(byId.get(bad.id)?.title??bad.id));progress=true;continue}
      if(u.deps.some(d=>!dates.has(d.id)))continue;
      const lead=u.rows[0];
      let earliest=maxDate(start,lead.day);
      let lowerBound=earliest;
      if(lead.kind==="webinar"&&lead.lessonId){
        const release=lessonById(state,lead.lessonId)?.release;
        if(release)lowerBound=maxDate(lowerBound,release);
      }
      if(lead.kind==="reserve"&&lead.slotId){
        const base=reserveById(lead.slotId);
        if(base)lowerBound=maxDate(lowerBound,base.notBefore??base.day);
      }
      for(const dep of u.deps){
        const date=dates.get(dep.id)!;
        lowerBound=maxDate(lowerBound,dep.nextDay?homeworkDay(date):addDays(date,dep.delayDays??0));
      }
      earliest=lowerBound;
      let result:{row:AgendaItem;day:string}[]|undefined;
      if(u.rows.some(r=>r.minutes>settings.dailyMinutes)){
        fail(u,"Длительность целого блока превышает выбранный дневной предел. Увеличь рабочий предел или уточни длительность.");progress=true;continue;
      }
      for(let d=earliest;d<=horizon;d=addDays(d,1)){
        if(remainingCap(d)<lead.minutes)continue;
        const pair=[{row:lead,day:d}];
        if(u.rows.length===2){
          const hw=u.rows[1];
          let when=homeworkDay(d);
          // An unchanged video keeps a deliberate, later homework date.
          if(d===lead.day&&hw.day>when)when=hw.day;
          pair.push({row:hw,day:when});
        }
        if(fits(pair)){result=pair;break}
      }
      if(!result){fail(u,"В пределах сценария нет подходящего окна без превышения дневного или недельного предела.");progress=true;continue;}
      for(const x of result){dates.set(x.row.id,x.day);insert(x.day,x.row.minutes);insertEntry(x.row,x.day)}
      pending.delete(u.id);progress=true;
    }
    if(!progress){
      for(const u of ordered.filter(x=>pending.has(x.id)))fail(u,"Не удалось согласовать порядок связанных занятий. Проверь исходные даты и зависимости.");
    }
  }

  const changes:PlanMove[]=rows.filter(r=>dates.has(r.id)&&dates.get(r.id)!==r.day).map(r=>({
    id:r.id,title:r.title,from:r.day,to:dates.get(r.id)!,minutes:r.minutes,priority:r.priority,kind:r.kind,subject:r.subject,
  })).sort((a,b)=>a.to.localeCompare(b.to)||a.id.localeCompare(b.id));
  const before=totalsByDay(rows,original,start);
  const after=totalsByDay(rows,dates,start);
  const futureHardOver=[...after].filter(([d,n])=>n>dayLimit(d));
  if(futureHardOver.length){
    for(const [d,n] of futureHardOver)issues.push({id:"limit-"+d,title:"Нагрузка "+formatDay(d),priority:"required",phase:d<=studyPlan.theoryEnd?"theory":"final",reason:minutesLabel(n)+" при лимите "+minutesLabel(dayLimit(d))+"; проверь уже отмеченные блоки."});
  }
  const beforeWeeks=weekTotals(before),afterWeeks=weekTotals(after);
  const weekRows=new Map<string,ReplanPreview["weeks"][number]>();
  for(const row of rows){
    if(row.skipped)continue;
    const old=row.day,newDay=dates.get(row.id);
    const beforeStart=monday(old);
    if(old>=start){
      const value=weekRows.get(beforeStart)??{start:beforeStart,before:0,after:0,required:0,reserved:0,optional:0,datesChanged:0};
      value.before+=row.minutes;weekRows.set(beforeStart,value);
    }
    if(newDay&&newDay>=start){
      const key=monday(newDay),value=weekRows.get(key)??{start:key,before:0,after:0,required:0,reserved:0,optional:0,datesChanged:0};
      value.after+=row.minutes;
      value[row.priority]+=row.minutes;
      if(newDay!==old)value.datesChanged++;
      weekRows.set(key,value);
    }
  }
  const theory=projection(state,rows,dates,issues,"theory",today);
  const final=projection(state,rows,dates,issues,"final",today);
  const warnings:string[]=[];
  const fixedOver=[...entriesAt].filter(([d,rows])=>d>=start&&videoLoad(rows).overloaded);
  if(fixedOver.length)warnings.push("Уже завершённые вебинары на "+fixedOver.length+" днях превышают новый предел. История сохранена, новые вебинары туда не добавлены.");
  if(optionalPast)warnings.push(optionalPast+" незакрытых необязательных блоков из прошлых дней оставлены в истории; они не считаются долгом.");
  if(theory.lateDays)warnings.push("Первый этап выходит за рубеж 31 мая на "+theory.lateDays+" дн. Это прогноз при данных ограничениях, а не доказательство невозможности успеть.");
  if(final.lateDays)warnings.push("Основной маршрут выходит за 19 июня на "+final.lateDays+" дн. Сначала проверь длительности и доступность записей.");
  if(state.timer)warnings.push("Перед применением останови текущий таймер. Активное занятие не будет переноситься во время сессии.");
  const optionalEnd=rows.filter(r=>r.priority==="optional"&&open(r)&&movable.has(r.id)&&dates.has(r.id)).map(r=>dates.get(r.id)!).sort().at(-1)??null;
  if(optionalEnd&&optionalEnd>studyPlan.finish)warnings.push("Часть дополнительных, необязательных занятий уйдёт после 19 июня. Они не входят в прогноз завершения основы.");
  const daysWithFixedOver=[...baseUsed].filter(([d,n])=>d>=start&&n>remainingCap(d));
  if(daysWithFixedOver.length)warnings.push("В отдельных днях уже выполненные занятия или записанное время превышают выбранный рабочий предел. Новые блоки туда не добавлены.");
  const planned=new Set(rows.filter(r=>r.kind==="webinar").map(r=>r.lessonId));
  const unscheduled=allLessons(state).filter(l=>!planned.has(l.id)&&!state.skipped?.[l.id]&&(!lessonMarks(state,l).watched||!lessonMarks(state,l).homework)&&(state.schedule[l.id]===null||Object.hasOwn(state.lessons,l.id))).map(l=>l.id);
  if(unscheduled.length)warnings.push("В реестре есть "+unscheduled.length+" явно неназначенных записей. Они не включены в прогноз — назначь их отдельно.");
  const beforeBacklog=rows.filter(r=>open(r)&&r.priority==="required"&&r.day<start).length;
  const remainingBacklog=rows.filter(r=>open(r)&&r.priority==="required"&&(!dates.has(r.id)||dates.get(r.id)!<start)).length;
  const subjects=subjectMilestones(state,rows,dates);
  return {settings,today,subjects,signature:hashPlan({settings,today,changes:changes.map(c=>[c.id,c.to]),issues:issues.map(x=>[x.id,x.reason])}),changes,issues,warnings,optionalPast,theory,final,finishWithOptional:optionalEnd,beforePeak:peak(before),peak:peak(after),beforeWeekPeak:peak(beforeWeeks),weekPeak:peak(afterWeeks),beforeBacklog,remainingBacklog,weeks:[...weekRows.values()].sort((a,b)=>a.start.localeCompare(b.start)),newDates:Object.fromEntries(dates),unscheduled};
}

export function applyWorkspaceAction(snapshot:StudySnapshot,action:StudyAction,today:string,now=Date.now()):Workspace {
  const before=snapshot.state;
  if(action.type==="restoreBackup"){
    requirePlan(action.expectedRevision===snapshot.revision,"Данные изменились. Проверь обновлённый предпросмотр копии.");
    requirePlan(!before.timer,"Сначала сохрани текущую учебную сессию.");
    const preview=previewBackup(before,action.payload,action.includeCalendar,today);
    requirePlan(preview.signature===action.signature,"Предпросмотр резервной копии устарел.");
    requirePlan(!preview.issues.length,"Восстановление нарушило бы календарь. Выбери только прогресс или исправь конфликт.");
    return preview.state;
  }
  if(action.type!=="replan"&&action.type!=="undoReplan")return applyAction(before,action,today,now);
  requirePlan(action.expectedRevision===snapshot.revision,"Отметки или расписание изменились. Обнови предварительный просмотр и проверь новый вариант.");
  requirePlan(!before.timer,"Перед пересчётом сохрани или останови текущий таймер.");
  if(action.type==="replan"){
    const preview=previewReplan(before,today,action.settings);
    requirePlan(preview.signature===action.signature,"Предварительный просмотр устарел. Рассчитай план заново.");
    requirePlan(!preview.issues.length,"Не все занятия удалось разместить. Измени настройки или реши зависимости.");
    const state=structuredClone(before);
    const original=allAgenda(before);
    const byId=new Map(original.map(r=>[r.id,r]));
    const patch:DatePatch[]=[];
    for(const change of preview.changes){
      const r=byId.get(change.id);
      requirePlan(r&&open(r),"Нельзя переносить уже выполненные занятия.");
      const field=r.kind==="webinar"?"schedule":"blockDates";
      const key=r.kind==="webinar"?r.lessonId!:r.id;
      const values=field==="schedule"?state.schedule:state.blockDates??=(Object.create(null) as Record<string,string>);
      const previous=values[key];
      patch.push({field,key,had:Object.hasOwn(values,key),before:previous,after:change.to});
      values[key]=change.to;
    }
    const after=allAgenda(state);
    requirePlan(after.length===original.length,"Пересчёт не должен менять состав занятий.");
    requirePlan(after.every(r=>byId.has(r.id)&&r.day===preview.newDates[r.id]&&r.checked===byId.get(r.id)!.checked&&r.skipped===byId.get(r.id)!.skipped),"Новый график не совпал с предварительным просмотром.");
    const {start:_,...preferences}=preview.settings;
    if(patch.length)state.replanUndo={id:preview.signature+"-"+now,day:today,changes:preview.changes,patch,previousPreferences:state.plannerPreferences};
    state.plannerPreferences=preferences;
    return state;
  }
  const last=before.replanUndo;
  requirePlan(last&&last.id===action.id,"Последний пересчёт уже изменён или отменён.");
  const rows=new Map(allAgenda(before).map(r=>[r.id,r]));
  requirePlan(last.changes.every(c=>{const row=rows.get(c.id);return row&&open(row)&&row.day===c.to}),"После пересчёта часть занятий выполнена, пропущена или перенесена. Отменять весь график уже небезопасно.");
  const next=structuredClone(before);
  for(const p of last.patch){
    const values=p.field==="schedule"?next.schedule:next.blockDates??={};
    requirePlan(values[p.key]===p.after,"Даты изменены вручную. Отмена может затереть более новые изменения.");
    if(p.had){
      if(p.field==="schedule")next.schedule[p.key]=p.before??null;
      else if(typeof p.before==="string")next.blockDates![p.key]=p.before;
    }else delete values[p.key];
  }
  const restored=allAgenda(next);
  const moves=new Map(last.changes.map(c=>[c.id,c.from]));
  requirePlan(restored.length===rows.size&&restored.every(r=>rows.has(r.id)&&r.day===(moves.get(r.id)??rows.get(r.id)!.day)),"Отмена затронула бы другие занятия.");
  if(last.previousPreferences)next.plannerPreferences=last.previousPreferences;else delete next.plannerPreferences;
  const issues=calendarChangeIssues(before,next);
  requirePlan(!issues.length,issues[0]);
  delete next.replanUndo;
  return next;
}

export function routeSummary(state:Workspace,today:string,items:AgendaItem[]=allAgenda(state)){
  const openRows=items.filter(i=>open(i)&&i.priority!=="optional");
  const byPhase=(phase:PlanPhase)=>{
    const rows=openRows.filter(r=>phaseOf(state,r)===phase);
    const deadline=phase==="theory"?studyPlan.theoryEnd:studyPlan.finish;
    const last=rows.map(r=>r.day).sort().at(-1)??null;
    return {deadline,remaining:rows.length,minutes:rows.reduce((a,r)=>a+r.minutes,0),reserved:rows.filter(r=>r.priority==="reserved").length,late:rows.filter(r=>r.day>deadline).length,past:rows.filter(r=>r.day<today&&r.priority==="required").length,last};
  };
  return {theory:byPhase("theory"),final:byPhase("final")};
}

export function weeklyReport(state:Workspace,today:string,start:string,items:AgendaItem[]=allAgenda(state)){
  const days=Array.from({length:7},(_,i)=>addDays(start,i));
  const end=days[6];
  const week=items.filter(r=>r.day>=start&&r.day<=end&&!r.skipped);
  const required=week.filter(r=>r.priority==="required");
  const done=required.filter(r=>r.checked);
  const doneByDate=items.filter(r=>r.checked&&!r.skipped&&r.priority==="required"&&!!state.completedAt?.[r.id]&&state.completedAt[r.id]>=start&&state.completedAt[r.id]<=end);
  const recorded=days.filter(day=>day<=today).reduce((sum,day)=>sum+sumSeconds(dayActual(state,day)),0);
  const activeDays=days.filter(day=>day<=today&&sumSeconds(dayActual(state,day))>0).length;
  return {start,end,planned:required.reduce((n,r)=>n+r.minutes,0),done:done.length,total:required.length,doneByDate:doneByDate.length,recorded,activeDays,overdue:required.filter(r=>!r.checked&&r.day<today).length,
    reserves:week.filter(r=>r.priority==="reserved"&&!r.checked).length,mocks:Object.values(state.mockResults??{}).filter(r=>r.day>=start&&r.day<=end),due:Object.values(state.weakTopics??{}).filter(r=>r.due&&r.due<=end).length};
}


export function durationEvidence(state:Workspace,items:AgendaItem[]=allAgenda(state)){
  const logged=new Map<string,number>();
  for(const session of Object.values(state.sessions??{}))if(session.entryId)logged.set(session.entryId,(logged.get(session.entryId)??0)+session.seconds);
  const groups=new Map<string,{subject:AgendaItem["subject"];kind:"webinar"|"homework";ratios:number[];planned:number;actual:number}>();
  for(const row of items){
    if(!row.checked||row.skipped||(row.kind!=="webinar"&&row.kind!=="homework"))continue;
    const seconds=logged.get(row.id);
    if(!seconds)continue;
    const actual=Math.ceil(seconds/60),key=row.subject+"-"+row.kind;
    const entry=groups.get(key)??{subject:row.subject,kind:row.kind,ratios:[],planned:0,actual:0};
    entry.ratios.push(actual/row.minutes);entry.planned+=row.minutes;entry.actual+=actual;groups.set(key,entry);
  }
  return [...groups.values()].map(r=>{
    const sorted=r.ratios.sort((a,b)=>a-b),n=sorted.length;
    const median=n%2?sorted[(n-1)/2]:(sorted[n/2-1]+sorted[n/2])/2;
    return {subject:r.subject,kind:r.kind,count:n,planned:r.planned,recorded:r.actual,medianRatio:Math.round(median*100)/100};
  });
}
