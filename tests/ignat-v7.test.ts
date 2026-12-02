import assert from "node:assert/strict";
import {test} from "node:test";
import {
  allAgenda,allLessons,addDays,dayLoad,dayLimit,emptyWorkspace,getPractice,homeworkDay,lessonById,lessonClass,lessonMarks,monday,matchingProbe,reserveById,studyPlan,shifted,videoLoad,videoMode,applyAction,trackNames,
} from "../lib/ignat-core";
import {phaseOf,plannerDefaults,previewReplan,applyWorkspaceAction} from "../lib/ignat-planner";

const today=studyPlan.start;
test("audited plan keeps the active records, separately labels forecasts, and leaves excluded lessons and files out",()=>{
  const state=emptyWorkspace(),catalog=allLessons(state),rows=allAgenda(state);
  assert.equal(catalog.filter(l=>l.subject==="math").length,86);
  assert.equal(catalog.filter(l=>l.subject==="physics").length,138);
  assert.equal(catalog.filter(l=>l.subject==="physics"&&l.sourceFormat==="Вебинар").length,95);
  assert.equal(catalog.filter(l=>l.subject==="physics"&&l.sourceFormat==="Ролик").length,37);
  assert.equal(catalog.filter(l=>l.subject==="physics"&&l.sourceFormat==="Запись").length,6);
  assert.equal(catalog.filter(l=>lessonMarks(state,l).watched).length,8);
  assert.equal(rows.filter(r=>r.kind==="webinar").length,216);
  assert.equal(rows.filter(r=>r.kind==="webinar"&&r.priority==="optional").length,0);
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  assert(!catalog.some(l=>l.id==="M071"||/видеоконспект|разбор.+10 класс/i.test(l.title)));
  assert.notEqual(lessonById(state,"M044")!.title,lessonById(state,"M061")!.title);
  assert.equal(lessonClass("F064")?.possibleMatch,"F065");
  assert.equal(lessonClass("F065")?.possibleMatch,"F064");
  assert.equal(studyPlan.slots.filter(s=>s.kind==="forecast").length,18);
  assert.equal(studyPlan.slots.filter(s=>s.kind==="forecast"&&s.assumedFormat==="practice").length,0);
  assert.equal(studyPlan.slots.filter(s=>s.kind==="click"&&s.subject==="math").length,6);
  assert.equal(studyPlan.slots.filter(s=>s.kind==="click"&&s.subject==="physics").length,6);
  assert(studyPlan.slots.every(s=>s.kind==="click" ? /Щелчок/i.test(s.title) : s.title==="Математика веб"));
});
test("whole published base satisfies independent date, workload, release, practice and homework audit",()=>{
  const state=emptyWorkspace(),rows=allAgenda(state),dates=new Map(rows.map(r=>[r.id,r.day])),weeks=new Map<string,number>();
  let triples=0;
  for(const r of rows){
    assert(r.day>=studyPlan.start&&r.day<=studyPlan.finish,r.id);
    if(r.kind==="webinar"){
      const l=lessonById(state,r.lessonId!)!;
      assert(!l.release||l.release<=r.day,r.id+" before source release");
      assert.equal(dates.get("hw-"+l.id),homeworkDay(r.day),l.id+" homework");
      for(const id of lessonClass(l.id)?.requires??[])assert((dates.get("hw-"+id)??"9999")<=r.day,r.id+" before prerequisite "+id);
    }
    if(r.kind==="reserve"){
      const slot=reserveById(r.id)!;
      assert(!slot.notBefore||slot.notBefore<=r.day);
      assert.equal(dates.get(r.id+"-hw"),homeworkDay(r.day));
    }
    if(r.kind==="practice"){
      const req=getPractice(state,r.id)?.requires;
      for(const id of typeof req==="string"?[req]:req??[])assert((dates.get("hw-"+id)??"9999")<=r.day,r.id+" before prerequisite "+id);
      const probe=matchingProbe(state,r.id);
      if(probe)assert(r.day>=homeworkDay(dates.get(probe.id)??"9999"),r.id+" before probe");
      assert(trackNames[r.subject].length>0);
    }
  }
  for(const day of new Set(rows.map(r=>r.day))){
    const daily=rows.filter(r=>r.day===day),load=dayLoad(daily).total,cognitive=videoLoad(daily);
    assert(load<=dayLimit(day),day+" "+load);
    assert(!cognitive.overloaded,day+" "+cognitive.reason);
    if(cognitive.total===3){triples++;assert.equal(cognitive.theory.math,1);assert.equal(cognitive.theory.physics,1);assert.equal(cognitive.practiceVideos,1)}
    const w=monday(day);weeks.set(w,(weeks.get(w)??0)+load);
  }
  assert(triples<=studyPlan.summary.tripleDays);
  assert([...weeks.values()].every(n=>n<=3240));
  for(const d of ["2026-11-28","2026-12-31","2027-01-01"])assert(!rows.some(r=>r.day===d));
  const probes=rows.filter(r=>/^mock-(math|physics|russian)-/.test(r.id));
  assert.equal(probes.length,24);
  assert(probes.every(r=>!shifted(r.day)));
  for(let w=monday(today);w<="2027-05-24";w=addDays(w,7)){
    const r=rows.filter(r=>r.kind==="practice"&&r.priority==="required"&&monday(r.day)===w);
    for(const sub of ["math","physics"])assert(r.some(p=>p.subject===sub||p.subject==="mixed"),w+" "+sub);
  }
});
test("new default leaves the audited calendar unchanged, with complete optional and subject forecasts",()=>{
  const state=emptyWorkspace();
  const p=previewReplan(state,today,plannerDefaults(state,today));
  assert.equal(p.issues.length,0);
  assert.equal(p.changes.length,0);
  assert.equal(p.theory.estimatedEnd,"2027-06-05");
  assert.equal(p.final.estimatedEnd,studyPlan.finish);
  assert(p.finishWithOptional && p.finishWithOptional<=studyPlan.finish);
  assert.equal(p.subjects.math.clickCount,6);
  assert.equal(p.subjects.physics.clickCount,6);
  assert.equal(p.subjects.math.forecastPracticeCount,0);
  assert.equal(p.subjects.math.newTheoryEnd,studyPlan.summary.theoryMathForecastFinish);
  assert.equal(p.subjects.physics.newTheoryEnd,studyPlan.summary.theoryPhysicsForecastFinish);
});
test("subject-specific practice is gated, and a late theory record is not hidden in the final phase",()=>{
  const state=emptyWorkspace(),row=allAgenda(state).find(r=>r.id==="web-F010")!;
  assert.equal(row.blocked,true);
  assert.throws(()=>applyAction(state,{type:"mark",id:"F010",field:"watched",value:true},today),/исходным темам/);
  const late={id:"new-theory-late",subject:"math" as const,title:"Тест новой теоретической темы",release:"2027-05-20",video:60,homework:30,format:"theory" as const};
  const draft={...state,lessons:{[late.id]:late},schedule:{[late.id]:"2027-05-20"}};
  const lead=allAgenda(draft).find(r=>r.id==="web-"+late.id)!;
  const homework=allAgenda(draft).find(r=>r.id==="hw-"+late.id)!;
  assert.equal(phaseOf(draft,lead),"theory");
  assert.equal(phaseOf(draft,homework),"theory");
});
