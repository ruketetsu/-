import assert from "node:assert/strict";
import {test} from "node:test";
import {allAgenda,allLessons,applyAction,dayLoad,dayLimit,emptyWorkspace,lessonById,monday,studyPlan,videoLoad} from "../lib/ignat-core";
import {fipiArchivedLessons} from "../lib/ignat-content";
import {plannerDefaults,previewReplan} from "../lib/ignat-planner";
import {buildKnowledge} from "../lib/ignat-knowledge";

const excluded=["M019","M042","M052","M062"];
test("FIPI exclusion removes four video/homework pairs, even with old personal calendar overrides; archive and marks are retained",()=>{
 const state={...emptyWorkspace(),schedule:Object.fromEntries(excluded.map(id=>[id,"2027-01-20"])),blockDates:Object.fromEntries(excluded.map(id=>["hw-"+id,"2027-01-21"])),notes:{M019:{text:"Исходная заметка",day:"2027-01-20"}}};
 assert.deepEqual(fipiArchivedLessons.map(l=>l.id),excluded);
 assert.equal(fipiArchivedLessons.reduce((m,l)=>m+l.video+l.homework,0),1040);
 for(const id of excluded){
   assert(lessonById(state,id)); // original record remains available for history
   assert(!allLessons(state).some(l=>l.id===id));
   assert(!allAgenda(state).some(r=>r.lessonId===id));
   assert.throws(()=>applyAction(state,{type:"schedule",id,day:"2027-02-01"},"2026-11-28"),/исключена/);
 }
 assert.equal(state.notes.M019.text,"Исходная заметка");
 assert(!buildKnowledge(state).flatMap(g=>g.lessons).some(l=>excluded.includes(l.lesson.id)));
 assert.equal(allAgenda(state).filter(r=>r.subject==="math"&&r.kind==="webinar"&&r.priority==="required").length,83);
});
test("FIPI-2027 extrema practice uses the derivative lesson as prerequisite, and the filtered plan retains forecasts and limits",()=>{
 let state=emptyWorkspace(), rows=allAgenda(state);
 const block=rows.find(r=>r.id==="fipi-2027-math-12-practice")!;
 assert.equal(block.minutes,25);
 assert.equal(block.blocked,true);
 assert.equal(buildKnowledge(state).find(g=>g.id==="m-derivative")!.practice>=1,true);
 state=applyAction(state,{type:"mark",id:"M014",field:"watched",value:true},"2027-01-07");
 state=applyAction(state,{type:"mark",id:"M014",field:"homework",value:true},"2027-01-08");
 assert.equal(allAgenda(state).find(r=>r.id===block.id)!.blocked,false);
 assert(rows.some(r=>r.id==="web-M020"));
 assert(rows.some(r=>r.id.startsWith("weekly-math")));
 assert.equal(studyPlan.slots.filter(s=>s.subject==="math"&&s.kind==="forecast").length,18);
 assert.equal(studyPlan.slots.filter(s=>s.subject==="math"&&s.kind==="click").length,6);
 for(const d of new Set(rows.map(r=>r.day))){
  const daily=rows.filter(r=>r.day===d);
  assert(dayLoad(daily).total<=dayLimit(d),d);
  assert(!videoLoad(daily).overloaded,d);
 }
 for(const w of new Set(rows.map(r=>monday(r.day))))assert(dayLoad(rows.filter(r=>monday(r.day)===w)).total<=3240,w);
 const p=previewReplan(emptyWorkspace(),studyPlan.start,plannerDefaults(emptyWorkspace(),studyPlan.start));
 assert.equal(p.issues.length,0);
 assert.equal(p.unscheduled.length,0);
 assert.equal(p.subjects.math.knownCount,83);
 assert.equal(p.subjects.math.forecastCount,18);
 assert.equal(p.subjects.physics.knownCount,114);
});
