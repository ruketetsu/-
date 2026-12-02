import assert from "node:assert/strict";
import { test } from "node:test";
import { allAgenda, applyAction, calendarChangeIssues, dayLoad, addDays, emptyWorkspace, lessonById, lessonMarks, monday, studyPlan, type StudyAction, type Workspace } from "../lib/ignat-core";
import { defaultPlannerPreferences } from "../lib/ignat-planner-types";
import { applyWorkspaceAction, plannerDefaults, previewReplan } from "../lib/ignat-planner";
import { previewBackup } from "../lib/ignat-backup";
import { assistantContext } from "../lib/ignat-assistant";

const today=studyPlan.start;
const act=(s:Workspace,a:StudyAction)=>applyAction(s,a,today);
const own=(day:string,minutes:number,id="calendar-test"):StudyAction=>({type:"customPractice",block:{id,day,minutes,title:"Самостоятельная практика",subject:"russian",optional:false,detail:""}});
const newLesson=(day:string,id="added-math"):StudyAction=>({type:"lesson",lesson:{id,subject:"math",title:"Новый математический вебинар "+id,video:30,homework:10,release:null},day});

test("manual add uses the week's selected limit without conflating logged time",()=>{
  const state=emptyWorkspace();
  const rows=allAgenda(state);
  const start=monday(today);
  const minutes=rows.filter(r=>monday(r.day)===start&&!r.skipped).reduce((sum,r)=>sum+r.minutes,0);
  const extra=31;
  assert.ok(extra>0);
  const limited={...state,plannerPreferences:{...defaultPlannerPreferences,weeklyMinutes:minutes+extra-1}};
  assert.throws(()=>act(limited,own("2026-12-02",extra)),/недельном лимите/);
  const existing=act(limited,own("2026-12-02",extra-1));
  assert.equal(dayLoad(allAgenda(existing).filter(r=>monday(r.day)===start)).total,minutes+extra-1);
  const limits={...state,plannerPreferences:{dailyMinutes:540,weeklyMinutes:minutes+10,includePastOptional:false}};
  assert.throws(()=>act(limits,own("2026-12-02",11)),/недельном лимите/);
  const daily={...state,plannerPreferences:{dailyMinutes:320,weeklyMinutes:3120,includePastOptional:false}};
  assert.throws(()=>act(daily,own(today,5)),/при лимите/);
  const diary=act(state,{type:"yptTotal",day:today,totals:{math:1000}});
  assert.doesNotThrow(()=>act(diary,own(today,20)));
});

test("moving or removing watched entries is rejected; durations and unfinished homework are independently editable",()=>{
  let s=act(emptyWorkspace(),{type:"mark",id:"K05",field:"watched",value:true});
  const current=allAgenda(s).find(r=>r.id==="web-K05")!;
  const lesson=lessonById(s,"K05")!;
  assert.throws(()=>act(s,{type:"schedule",id:lesson.id,day:null}),/выполненный|просмотренный/);
  assert.throws(()=>act(s,{type:"schedule",id:lesson.id,day:"2027-07-01"}),/выполненный|просмотренный/);
  assert.throws(()=>act(s,{type:"skip",id:lesson.id,reason:"Повтор"}),/выполненный|просмотренный/);
  s=act(s,{type:"schedule",id:lesson.id,day:current.day,duration:{video:lesson.video-1,homework:lesson.homework}});
  assert.equal(lessonMarks(s,lesson).watched,true);
  s=act(s,{type:"moveBlock",id:"hw-K05",day:"2027-07-02"});
  s=act(s,{type:"mark",id:"K05",field:"homework",value:true});
  assert.throws(()=>act(s,{type:"moveBlock",id:"hw-K05",day:"2027-07-03"}),/Выполненные/);
  const historical=lessonById(s,"K01")!;
  assert.equal(lessonMarks(s,historical).watched,true);
  assert.throws(()=>act(s,{type:"schedule",id:historical.id,day:"2027-07-01"}),/просмотренный/);
});

test("moving a prerequisite cannot strand dependent practice; known homework removes the barrier",()=>{
  const state=emptyWorkspace();
  assert.throws(()=>act(state,{type:"moveBlock",id:"hw-F009",day:"2027-07-01"}),/Практикум или практический вебинар/);
  assert.throws(()=>act(state,{type:"schedule",id:"F009",day:null}),/Практикум или практический вебинар/);
  assert.throws(()=>act(state,{type:"schedule",id:"F009",day:"2027-07-01"}),/Практикум или практический вебинар/);
  let done=act(state,{type:"mark",id:"F009",field:"watched",value:true});
  done=act(done,{type:"mark",id:"F009",field:"homework",value:true});
  assert.doesNotThrow(()=>act(done,{type:"mark",id:"F010",field:"watched",value:true}));
});

test("undo does not put a theoretical webinar back into a new three-theory day",()=>{
  const state=emptyWorkspace();
  const settings={...plannerDefaults(state,today),start:"2026-12-03",weeklyMinutes:3300};
  const preview=previewReplan(state,today,settings);
  assert.equal(preview.issues.length,0);
  const shifted=applyWorkspaceAction({state,revision:0},{type:"replan",settings,expectedRevision:0,signature:preview.signature},today);
  assert.deepEqual(calendarChangeIssues(state,shifted),[]);
  const extended=act(act(shifted,newLesson(today)),{type:"lesson",lesson:{id:"added-physics",subject:"physics",title:"Новый вебинар физики",release:null,video:30,homework:10},day:today});
  assert.throws(()=>applyWorkspaceAction({state:extended,revision:1},{type:"undoReplan",id:shifted.replanUndo!.id,expectedRevision:1},today),/теори|вебинаров/);
});

test("backup preview detects reverse dependencies, reduced caps, and completed history",()=>{
  const state=emptyWorkspace();
  assert.ok(previewBackup(state,JSON.stringify({state:{blockDates:{"hw-F009":"2027-07-01"}}}),true,today).issues.some(x=>x.includes("после ДЗ")));
  const extra=own("2026-12-02",131);
  const limited={...state,plannerPreferences:{...defaultPlannerPreferences,weeklyMinutes:dayLoad(allAgenda(state).filter(r=>monday(r.day)===monday(today))).total+100}};
  if(extra.type!=="customPractice")throw new Error();
  assert.ok(previewBackup(limited,JSON.stringify({state:{customPractice:{[extra.block.id]:extra.block}}}),true,today).issues.some(x=>x.includes("недельном лимите")));
  const watched=act(state,{type:"mark",id:"F006",field:"watched",value:true});
  const preview=previewBackup(watched,JSON.stringify({state:{schedule:{F006:null}}}),true,today);
  assert.ok(preview.issues.some(x=>x.includes("выполненный")||x.includes("просмотренный")));
  assert.ok(previewBackup(state,JSON.stringify({state:{schedule:{K01:"2027-07-01"}}}),true,today).issues.some(x=>x.includes("просмотренный")));
});

test("historical overload permits calendar corrections which improve rather than worsen it",()=>{
  const state:Workspace={...emptyWorkspace(),customPractice:{old:{id:"old",day:"2026-12-04",minutes:300,title:"Старая практика",subject:"russian",optional:false,detail:""}}};
  assert.doesNotThrow(()=>act(state,own("2026-12-04",290,"old")));
  assert.throws(()=>act(state,own("2026-12-04",301,"old")),/лимите/);
  assert.doesNotThrow(()=>act(state,own("2027-07-01",20)));
});


test("assistant context follows the saved limits and finds the next planned date on a rest day",()=>{
  const rest="2026-11-28",start=studyPlan.start,state=emptyWorkspace(),settings={...plannerDefaults(state,rest),start,includePastOptional:true};
  const preview=previewReplan(state,rest,settings);
  const shifted=applyWorkspaceAction({state,revision:0},{type:"replan",settings,expectedRevision:0,signature:preview.signature},rest);
  const personal={...shifted,plannerPreferences:{dailyMinutes:540,weeklyMinutes:3000,includePastOptional:true}};
  const context=assistantContext({state:personal,revision:10},rest,rest);
  assert.equal(context.dailyBlocks.length,0);
  assert.equal(context.nextStudy?.date,start);
  assert.equal(context.dayLimitMinutes,0);
  assert.equal(context.constraints.maxDailyMinutes,540);
  assert.equal(context.constraints.weeklyMinutes,3000);
});
