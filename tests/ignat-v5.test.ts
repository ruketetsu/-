import assert from "node:assert/strict";
import {test} from "node:test";
import {
  actionSchema,addDays,allAgenda,applyAction,dayLimit,dayLoad,emptyWorkspace,getPractice,homeworkDay,lessonById,lessonMarks,matchingProbe,monday,reserveById,reserveDate,studyPlan,videoLoad,videoMode,type StudyAction,type StudySnapshot,type Workspace,
} from "../lib/ignat-core";
import {applyWorkspaceAction,plannerDefaults,previewReplan,phaseOf,weeklyReport,durationEvidence} from "../lib/ignat-planner";
import {buildKnowledge,mockTaskAnalytics} from "../lib/ignat-knowledge";
import {knowledgeDefinitions} from "../lib/ignat-knowledge-data";
import {dailyThought,dailyThoughtCount} from "../lib/ignat-quotes";
import {previewBackup} from "../lib/ignat-backup";
import {ignatTools,runIgnatTool,MCP_VERSION} from "../lib/ignat-mcp";
import {loadStudy,studyUser,writeStudy} from "../lib/ignat-store";

const today=studyPlan.start;
const apply=(state:Workspace,action:StudyAction,d=today)=>applyAction(state,action,d,Date.parse(d+"T09:00:00+05:00"));
const make=(state:Workspace=emptyWorkspace(),day=today,start=day,daily=540,weekly=3120)=>previewReplan(state,day,{...plannerDefaults(state,day),start,dailyMinutes:daily,weeklyMinutes:weekly});
function commit(state:Workspace,p:ReturnType<typeof make>,revision=0){
  return applyWorkspaceAction({state,revision},{type:"replan",settings:p.settings,expectedRevision:revision,signature:p.signature},p.today,1000);
}
function checkLayout(state:Workspace,daily:number,weekly:number,from=today){
  const rows=allAgenda(state).filter(r=>!r.skipped),byId=new Map(rows.map(r=>[r.id,r])),weeks=new Map<string,number>();
  for(const day of new Set(rows.map(r=>r.day))){
    const n=dayLoad(rows.filter(r=>r.day===day)).total;
    assert.ok(n<=dayLimit(day),day+" exceeds absolute limit");
    if(day>=from){assert.equal(videoLoad(rows.filter(r=>r.day===day)).overloaded,false,day+" has too many videos");assert.ok(n<=daily,day+" exceeds selected limit");const w=monday(day);weeks.set(w,(weeks.get(w)??0)+n)}
  }
  assert.ok([...weeks.values()].every(n=>n<=weekly));
  for(const row of rows){
    if(row.checked)continue;
    if(row.kind==="homework"||row.kind==="reserve-homework"){
      const lead=byId.get(row.lessonId?"web-"+row.lessonId:row.slotId!);
      if(lead)assert.ok(row.day>=homeworkDay(lead.day),row.id+" before webinar");
    }
    if(row.kind==="practice"){
      const p=getPractice(state,row.id),req=typeof p?.requires==="string"?[p.requires]:p?.requires??[];
      for(const id of req){
        const hw=byId.get("hw-"+id),l=lessonById(state,id);
        if(hw&&l&&!lessonMarks(state,l).homework&&!state.skipped?.[id])assert.ok(row.day>=hw.day,row.id+" before required homework")
      }
      const probe=matchingProbe(state,row.id),pr=probe?byId.get(probe.id):null;
      if(pr&&!pr.checked)assert.ok(row.day>=homeworkDay(pr.day),row.id+" before mock");
    }
  }
}

test("preview is read-only; adaptive scenario preserves all original calendar rows and constraints",()=>{
  const s=emptyWorkspace(),original=JSON.stringify(s);
  const p=make(s);
  assert.equal(JSON.stringify(s),original);
  assert.equal(p.issues.length,0);
  assert.equal(p.theory.estimatedEnd,studyPlan.summary.theoryMathForecastFinish);
  assert.ok(p.theory.estimatedEnd!<=studyPlan.finish);
  assert.equal(p.final.estimatedEnd,studyPlan.finish);
  assert.equal(p.remainingBacklog,0);
  const newState=commit(s,p);
  const old=allAgenda(s).sort((a,b)=>a.id.localeCompare(b.id)),next=allAgenda(newState).sort((a,b)=>a.id.localeCompare(b.id));
  assert.equal(old.length,studyPlan.lessons.filter(l=>!l.onDemand).length*2+studyPlan.slots.length*2+studyPlan.practice.length);
  assert.deepEqual(next.map(({day,...r})=>r),old.map(({day,...r})=>r));
  assert.equal(next.filter(r=>r.kind==="reserve").length,studyPlan.slots.length);
  assert.equal(next.filter(r=>r.day==="2026-11-28"||r.day==="2026-12-31"||r.day==="2027-01-01").length,0);
  checkLayout(newState,540,3120);
  for(const change of p.changes.filter(c=>c.kind==="webinar"||c.kind==="reserve")){
    const lead=next.find(i=>i.id===change.id)!;
    const hw=next.find(i=>i.id===(lead.kind==="webinar"?"hw-"+lead.lessonId:lead.slotId+"-hw"));
    if(hw&&!hw.checked)assert.equal(hw.day,homeworkDay(lead.day));
  }
});

test("catch-up preserves completed dates, notes, time and optional past status; undo is exact",()=>{
  let s=emptyWorkspace();
  s=apply(s,{type:"mark",id:"F006",field:"watched",value:true});
  s=apply(s,{type:"note",id:"F006",note:"Собственный вывод."});
  s=apply(s,{type:"logTime",id:"time1",title:"Баллистика",subject:"physics",entryId:"web-F006",day:today,minutes:145});
  const day="2026-12-09";
  const p=make(s,day,day,660,3120);
  assert.equal(p.issues.length,0);
  assert.ok(p.beforeBacklog>0);
  assert.equal(p.remainingBacklog,0);
  assert.equal(p.newDates["web-F006"],today);
  assert.ok(p.optionalPast>0);
  const next=commit(s,p,12);
  assert.deepEqual(next.marks,s.marks);assert.deepEqual(next.notes,s.notes);assert.deepEqual(next.sessions,s.sessions);assert.deepEqual(next.completedAt,s.completedAt);
  const undone=applyWorkspaceAction({state:next,revision:13},{type:"undoReplan",id:next.replanUndo!.id,expectedRevision:13},day,1001);
  assert.deepEqual(allAgenda(undone),allAgenda(s));
  assert.deepEqual(undone.marks,s.marks);
});

test("plan revision, signature and active timer protection prevent silent overwrites",()=>{
  const s=emptyWorkspace(),p=make(s);
  assert.throws(()=>applyWorkspaceAction({state:s,revision:9},{type:"replan",expectedRevision:8,settings:p.settings,signature:p.signature},today),/изменились/);
  assert.throws(()=>applyWorkspaceAction({state:s,revision:9},{type:"replan",expectedRevision:9,settings:p.settings,signature:"abcdefgh"},today),/устарел/);
  const active=apply(s,{type:"timerStart",id:"t1",title:"Тест",subject:"math"});
  assert.throws(()=>commit(active,make(active)),/таймер/);
  const shifted=make(s,today,"2026-12-03"),next=commit(s,shifted);
  const moved=allAgenda(next).find(i=>i.id===shifted.changes.find(c=>c.kind==="webinar"&&c.priority==="required")!.id)!;
  const changed=apply(next,{type:"mark",id:moved.lessonId!,field:"watched",value:true});
  assert.throws(()=>applyWorkspaceAction({state:changed,revision:2},{type:"undoReplan",id:next.replanUndo!.id,expectedRevision:2},today),/выполнена|перенесена/);
});

test("logged time is not allocated again today; light scenario reports delay without losing mandatory work",()=>{
  const state=apply(emptyWorkspace(),{type:"logTime",id:"logged1",title:"Уже занимался",subject:"math",minutes:540,day:today});
  const p=make(state);
  assert.equal(p.issues.length,0);
  for(const row of allAgenda(state).filter(r=>!r.checked&&!r.skipped&&r.priority!=="optional"))assert.ok(p.newDates[row.id]>today);
  const light=make(emptyWorkspace(),today,today,420,2520);
  assert.ok((light.theory.lateDays??0)>0);
  assert.equal(light.theory.unplaced,0);
  assert.ok(light.final.estimatedEnd!>studyPlan.finish);
  const next=commit(emptyWorkspace(),light);
  // Finals wait for their OWN subject's main coursework, not a late
  // independent review or another subject's theory (v7 planner contract).
  for(const subject of ["math","physics"] as const){
    const remaining=allAgenda(next).filter(r=>r.subject===subject&&!r.checked&&!r.skipped&&r.priority!=="optional");
    const theory=remaining.filter(r=>phaseOf(next,r)==="theory"&&r.kind==="homework").map(r=>r.day).sort().at(-1)!;
    assert.ok(remaining.some(r=>phaseOf(next,r)==="final"&&r.day>=theory),subject+": no final practice after coursework");
  }
});

test("a moved reserve remains fillable on the proposed day; initial unknown title is never invented",()=>{
  const s=emptyWorkspace(),p=make(s,today,today,480,2700),next=commit(s,p);
  const move=p.changes.find(c=>c.kind==="reserve"&&c.id.startsWith("forecast-math"))!;
  assert.ok(move);
  const slot=reserveById(move.id)!;
  assert.equal(reserveDate(next,slot),move.to);
  const filled=apply(next,{type:"lesson",day:move.to,slotId:move.id,lesson:{id:"newmath1",title:"Точная запись курса (тест)",subject:"math",release:null,video:slot.video,homework:slot.homework}});
  assert.equal(allAgenda(filled).find(r=>r.id===move.id),undefined);
  assert.equal(allAgenda(filled).find(r=>r.id==="web-newmath1")!.day,move.to);
  assert.equal(allAgenda(filled).find(r=>r.id==="hw-newmath1")!.day,homeworkDay(move.to));
});

test("final mock and its review have an actual dependency; a failed or untouched probe cannot be marked reviewed",()=>{
  let s=emptyWorkspace();
  const probe=studyPlan.practice.find(p=>p.id.startsWith("mock-")&&!p.id.startsWith("mock-check-"))!;
  const review=studyPlan.practice.find(p=>p.id===probe.id.replace(/^mock-/,"mock-check-"))!;
  assert.ok(review);
  assert.equal(allAgenda(s).find(r=>r.id===review.id)?.blocked,true);
  assert.throws(()=>apply(s,{type:"extra",id:review.id,value:true},review.day),/Сначала/);
  for(const id of typeof probe.requires==="string"?[probe.requires]:probe.requires??[]){s=apply(s,{type:"mark",id,field:"watched",value:true},probe.day);s=apply(s,{type:"mark",id,field:"homework",value:true},probe.day)}
  s=apply(s,{type:"extra",id:probe.id,value:true},probe.day);
  assert.equal(allAgenda(s).find(r=>r.id===review.id)?.blocked,false);
});

test("knowledge distinguishes theory, self-check and actual mistakes; new task scoring excludes not-studied work",()=>{
  let s=emptyWorkspace();
  assert.equal(buildKnowledge(s).length,40);
  assert.equal(buildKnowledge(s).find(k=>k.id==="p-ballistics")!.status,"inProgress");
  s=apply(s,{type:"mark",id:"F006",field:"watched",value:true});
  s=apply(s,{type:"mark",id:"F006",field:"homework",value:true});
  assert.equal(buildKnowledge(s).find(k=>k.id==="p-ballistics")!.status,"theory");
  assert.throws(()=>apply(s,{type:"knowledge",id:"p-ballistics",level:"independent",evidence:""}),/проверил/);
  s=apply(s,{type:"knowledge",id:"p-ballistics",level:"independent",evidence:"Две новые задачи решил самостоятельно."});
  assert.equal(buildKnowledge(s).find(k=>k.id==="p-ballistics")!.status,"independent");
  s=apply(s,{type:"mockResult",result:{id:"probe1",title:"Пробник",subject:"physics",day:today,kind:"thematic",note:"",taskScores:[
    {number:"1",max:2,earned:1,status:"checked",topicKey:"p-ballistics",note:"Знак"},
    {number:"26",max:3,earned:0,status:"notStudied",topicKey:"p-circuits"},
  ]}});
  const stats=mockTaskAnalytics(s,"physics");
  assert.equal(stats.find(t=>t.number==="1")!.percent,50);
  assert.equal(stats.find(t=>t.number==="26")!.percent,null);
  assert.equal(stats.find(t=>t.number==="26")!.errors,0);
  assert.equal(stats.find(t=>t.number==="26")!.notStudied,1);
  const notLearned=buildKnowledge(s).find(k=>k.id==="p-circuits")!;
  assert.equal(notLearned.mockMax,0);assert.equal(notLearned.status,"notStarted");
  s=apply(s,{type:"weakTopic",id:"weak2",subject:"physics",title:"Знак проекции",knowledgeKey:"p-ballistics",note:"Проверка"});
  assert.equal(buildKnowledge(s).find(k=>k.id==="p-ballistics")!.status,"weak");
});

test("invalid detailed scores, wrong subject links and duplicate numbers are rejected",()=>{
  const r={id:"bad",title:"Тест",subject:"math",day:today,kind:"full",note:"",taskScores:[{number:"1",max:1,earned:2,status:"checked"}]};
  assert.equal(actionSchema.safeParse({type:"mockResult",result:r}).success,false);
  const other={...r,taskScores:[{number:"1",max:1,earned:0,status:"checked",topicKey:"p-kinematics"}]};
  assert.throws(()=>apply(emptyWorkspace(),{type:"mockResult",result:other as any}),/разделы/);
  const dup={...r,taskScores:[{number:"1",max:1,earned:0,status:"checked"},{number:"1",max:1,earned:1,status:"checked"}]};
  assert.equal(actionSchema.safeParse({type:"mockResult",result:dup}).success,false);
});

test("daily thoughts are stable and distinct for every day of the full preparation plan",()=>{
  const count=new Set<string>();
  for(let day=studyPlan.start;day<=studyPlan.finish;day=addDays(day,1)){const quote=dailyThought(day);assert.ok(quote.length>20);assert.equal(quote,dailyThought(day));count.add(quote)}
  assert.equal(count.size,studyPlan.summary.days);
  assert.ok(dailyThoughtCount>=studyPlan.summary.days);
});

test("weekly reports separate actual completion date from planned calendar and time estimates",()=>{
  let s=apply(emptyWorkspace(),{type:"mark",id:"F006",field:"watched",value:true});
  s=apply(s,{type:"logTime",id:"fact1",title:"Баллистика",subject:"physics",entryId:"web-F006",day:today,minutes:140});
  const report=weeklyReport(s,today,monday(today));
  assert.equal(report.doneByDate,1);
  assert.equal(report.recorded,8400);
  assert.equal(report.activeDays,1);
  const e=durationEvidence(s);
  assert.equal(e[0].recorded,140);
  assert.equal(e[0].planned,150);
});

test("backup merge restores missing progress, never overwrites existing marks, rejects malformed and unsafe schedules",()=>{
  let current=apply(emptyWorkspace(),{type:"note",id:"F006",note:"Новая заметка"});
  current=apply(current,{type:"mark",id:"F006",field:"watched",value:false});
  let old=apply(emptyWorkspace(),{type:"mark",id:"F006",field:"watched",value:true});
  old=apply(old,{type:"note",id:"F006",note:"Старая заметка"});
  old=apply(old,{type:"logTime",id:"restore-time",title:"Физика",subject:"physics",day:today,minutes:45});
  old=apply(old,{type:"bookmark",id:"K03",value:true});
  const payload=JSON.stringify(old),p=previewBackup(current,payload,false,today);
  assert.ok(p.added>=2);assert.ok(p.conflicts>=2);
  assert.equal(p.state.marks.F006.watched,false);
  assert.equal(p.state.notes!.F006.text,"Новая заметка");
  assert.equal(p.state.sessions!["restore-time"].seconds,2700);
  assert.equal(p.state.bookmarks!.K03,true);
  assert.throws(()=>previewBackup(current,"{oops",false,today),/JSON/);
  assert.throws(()=>previewBackup(current,JSON.stringify({marks:{K03:{watched:"false"}}}),false,today),/некорректные/);
  const invalid=previewBackup(current,JSON.stringify({...emptyWorkspace(),schedule:{F006:"2026-11-28"}}),true,today);
  assert.ok(invalid.issues.length>0);
  const restored=applyWorkspaceAction({state:current,revision:1},{type:"restoreBackup",payload,includeCalendar:false,expectedRevision:1,signature:p.signature},today);
  assert.equal(restored.sessions!["restore-time"].seconds,2700);
});

class FakeDb {
  data=new Map<string,{revision:number,document:string}>();
  prepare(sql:string){
    return {bind:(...args:any[])=>({
      first:async()=>this.data.get(args[0])??null,
      run:async()=>{
        const [id,revision,document,expected]=args;
        const existing=this.data.get(id);
        if(existing&&existing.revision!==expected)return {meta:{changes:0}};
        this.data.set(id,{revision,document});return {meta:{changes:1}};
      }
    })};
  }
}

test("MCP tools bind to caller workspace, read safely, mark exact block and preview before confirmation",async()=>{
  const db=new FakeDb() as unknown as D1Database;
  assert.equal(studyUser(new Request("https://example.invalid"),false),null);
  assert.equal(MCP_VERSION,"2026-07-28");
  assert.equal(new Set(ignatTools.map(t=>t.name)).size,ignatTools.length);
  assert.equal(ignatTools.find(t=>t.name==="preview_replan")!.annotations.readOnlyHint,true);
  assert.equal(ignatTools.find(t=>t.name==="apply_replan")!.annotations.destructiveHint,true);
  const alice="local-test-alice",bob="local-test-bob";
  const first:any=await runIgnatTool("get_study_day",{},db,alice,today);
  assert.equal(first.day,today);assert.equal(first.revision,0);assert.equal(first.blocks.length,5);
  await runIgnatTool("mark_study_block",{block_id:"web-F006"},db,alice,today);
  const a:any=await runIgnatTool("get_study_day",{},db,alice,today),b:any=await runIgnatTool("get_study_day",{},db,bob,today);
  assert.equal(a.blocks.find((i:any)=>i.id==="web-F006").completed,true);
  assert.equal(b.blocks.find((i:any)=>i.id==="web-F006").completed,false);
  assert.equal(b.revision,0);
  await runIgnatTool("record_study_time",{request_id:"test-req-01",title:"Математика",subject:"math",minutes:90},db,alice,today);
  await runIgnatTool("record_study_time",{request_id:"test-req-01",title:"Математика",subject:"math",minutes:90},db,alice,today);
  assert.equal(Object.keys((await loadStudy(db,alice)).state.sessions!).length,1);
  await assert.rejects(()=>runIgnatTool("record_study_time",{request_id:"test-req-01",title:"Математика",subject:"math",minutes:95},db,alice,today),/ID уже/);
  const draft:any=await runIgnatTool("preview_replan",{start:"2026-12-03"},db,alice,today);
  assert.equal((await loadStudy(db,alice)).revision,draft.expected_revision);
  await assert.rejects(()=>runIgnatTool("apply_replan",{settings:draft.settings,expected_revision:draft.expected_revision,signature:draft.signature,confirmed:false},db,alice,today));
  await runIgnatTool("apply_replan",{settings:draft.settings,expected_revision:draft.expected_revision,signature:draft.signature,confirmed:true},db,alice,today);
  assert.ok((await loadStudy(db,alice)).revision>draft.expected_revision);
  assert.equal((await loadStudy(db,bob)).revision,0);
});

test("all known base lessons are classified in a real catalog section",()=>{
  const groups=buildKnowledge(emptyWorkspace());
  assert.equal(new Set(groups.flatMap(g=>g.lessons.map(r=>r.lesson.id))).size,groups.reduce((n,g)=>n+g.lessons.length,0));
  assert.equal(knowledgeDefinitions.length,40);
  assert.ok(groups.filter(g=>g.subject==="math").some(g=>g.title==="Планиметрия"&&g.watched>0));
});


test("two different theories can share a day with exactly one substantive practice; other triples are rejected",()=>{
  const row=allAgenda(emptyWorkspace()).find(i=>i.kind==="webinar"&&i.subject==="physics")!;
  const math={...row,id:"test-math",subject:"math" as const,webinarPractice:false};
  const second={...row,id:"test-second",webinarPractice:true};
  const practice={...row,id:"test-practice",kind:"practice" as const,minutes:50,subject:"math" as const};
  const thirdPractice={...second,id:"test-fourth"};
  assert.equal(videoLoad([row,second]).overloaded,false);
  assert.equal(videoLoad([row,{...second,webinarPractice:false}]).overloaded,true);
  assert.equal(videoLoad([row,math,second]).overloaded,false);
  assert.equal(videoLoad([row,math,practice]).overloaded,false);
  assert.equal(videoLoad([row,math,second,practice]).overloaded,true);
  assert.equal(videoLoad([row,math,second,{...practice,minutes:20}]).overloaded,false);
  assert.equal(videoLoad([row,second,thirdPractice]).overloaded,true);
  assert.equal(videoLoad([row,math,{...row,id:"test-third-theory"}]).overloaded,true);
  assert.equal(videoLoad([row,{...row,kind:"homework",id:"hw-test"}]).overloaded,false);
  let state=apply(emptyWorkspace(),{type:"lessonFormat",id:row.lessonId!,format:"practice"});
  assert.equal(videoMode(allAgenda(state).find(i=>i.id===row.id)!),"practice");
});
