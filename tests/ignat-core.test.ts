import assert from "node:assert/strict";
import { test } from "node:test";
import {
  actionSchema, addDays, allAgenda, applyAction, dayActual, dayLimit, dayLoad, emptyWorkspace,
  homeworkDay, lessonById, lessonMarks, matchingReview, studyPlan, transferAction, type Workspace,
} from "../lib/ignat-core";

const today="2026-11-26";
const now=Date.parse("2026-11-26T09:00:00+05:00");
const fresh=()=>emptyWorkspace();
const act=(s:Workspace,a:Parameters<typeof applyAction>[1],day=today,time=now)=>applyAction(s,a,day,time);

test("base timetable keeps all originally planned lessons, practice, reserves and limits",()=>{
  const rows=allAgenda(fresh());
  assert.equal(rows.length,studyPlan.lessons.length*2+studyPlan.practice.length+studyPlan.slots.length*2);
  for(const d of new Set(rows.map(r=>r.day))) assert.ok(dayLoad(rows.filter(r=>r.day===d)).total<=dayLimit(d),d);
  assert.equal(dayLoad(rows.filter(r=>r.day===studyPlan.start)).required,385);
  assert.equal(rows.filter(r=>r.day==="2026-11-28").length,0);
  assert.ok(rows.find(r=>r.id==="hw-F006")!.blocked);
});

test("timer persists through JSON serialization, pause, resume, stop and correct completion",()=>{
  let s=fresh();
  s.notes={F006:{text:"Старые данные",day:today}};s.marks.K02={watched:true,homework:true};
  s=act(s,{type:"timerStart",id:"session1",subject:"physics",title:"Баллистика",entryId:"web-F006"});
  s=JSON.parse(JSON.stringify(s)) as Workspace;
  assert.throws(()=>act(s,{type:"timerStart",id:"session2",subject:"math",title:"Другая сессия"}),/останови/);
  s=act(s,{type:"timerControl",id:"session1",command:"pause"},today,now+90_000);
  assert.equal(s.timer!.parts[today],90);
  s=act(s,{type:"timerControl",id:"session1",command:"resume"},today,now+600_000);
  s=act(s,{type:"timerControl",id:"session1",command:"stop",complete:true},today,now+720_000);
  assert.equal(s.timer,null);assert.equal(s.sessions!.session1.seconds,210);assert.equal(dayActual(s,today).physics,210);
  assert.equal(lessonMarks(s,lessonById(s,"F006")!).watched,true);
  assert.equal(lessonMarks(s,lessonById(s,"F006")!).homework,false);
  assert.equal(lessonMarks(s,lessonById(s,"K02")!).homework,true);assert.equal(s.notes!.F006.text,"Старые данные");
  s=act(s,{type:"timerControl",id:"session1",command:"stop"});
  assert.equal(Object.keys(s.sessions!).length,1);
});

test("timer separates the days at local midnight",()=>{
  const t=Date.parse("2026-11-26T23:59:30+05:00");
  let s=act(fresh(),{type:"timerStart",id:"midnight",subject:"math",title:"Late session"},today,t);
  s=act(s,{type:"timerControl",id:"midnight",command:"stop"},"2026-11-27",t+90000);
  assert.equal(dayActual(s,today).math,30);assert.equal(dayActual(s,"2026-11-27").math,60);
});

test("YPT totals replace only the corresponding subject and date, can be cleared",()=>{
  let s=act(fresh(),{type:"logTime",id:"m1",subject:"math",title:"Алгебра",minutes:75,day:today});
  s=act(s,{type:"logTime",id:"p1",subject:"physics",title:"Физика",minutes:60,day:today});
  s=act(s,{type:"yptTotal",day:today,totals:{math:90}});
  assert.deepEqual(dayActual(s,today),{math:5400,physics:3600,russian:0,mixed:0});
  s=act(s,{type:"yptTotal",day:today,totals:{}});
  assert.equal(dayActual(s,today).math,4500);
  assert.throws(()=>act(s,{type:"yptTotal",day:today,totals:{math:1000,physics:600}}),/24 часа/);
});

test("transfer respects rest days, homework next-day rule, and daily limits",()=>{
  let s=fresh();const entry=allAgenda(s).find(r=>r.id==="web-K05")!;
  assert.throws(()=>act(s,transferAction(entry,"2026-11-28")!),/учебный день/);
  // The first webinar F006 has a dated dependent practice; move a webinar
  // without such a dependency to an otherwise open date.
  const moved=act(s,transferAction(entry,"2027-07-01")!);
  const web=allAgenda(moved).find(r=>r.id===entry.id)!;
  const hw=allAgenda(moved).find(r=>r.id==="hw-K05")!;
  assert.notEqual(web.day,entry.day);assert.equal(hw.day,homeworkDay(web.day));
  assert.throws(()=>act(moved!,{type:"moveBlock",id:hw.id,day:web.day}),/не раньше/);
  for(const d of [web.day,hw.day])assert.ok(dayLoad(allAgenda(moved).filter(r=>r.day===d)).total<=dayLimit(d));
  assert.throws(()=>act(s,{type:"customPractice",block:{id:"own1",day:"2026-12-04",title:"Extra",minutes:480,subject:"math",detail:"",optional:true}}),/лимите/);
  s=act(s,{type:"customPractice",block:{id:"own1",day:studyPlan.start,title:"Тест практики",minutes:20,subject:"math",detail:"Учебная задача",optional:true}});
  assert.ok(allAgenda(s).find(r=>r.id==="own1"));
  s=act(s,{type:"extra",id:"own1",value:true});
  assert.ok(allAgenda(s).find(r=>r.id==="own1")!.checked);
});

test("a mock review is blocked until its probe is completed",()=>{
  let s=fresh();
  const mock=studyPlan.practice.find(p=>p.id.startsWith("mock-")&&!p.id.startsWith("mock-check-"))!;
  const review=matchingReview(s,mock.id)!;
  assert.ok(review);
  assert.ok(allAgenda(s).find(r=>r.id===review.id)!.blocked);
  assert.throws(()=>act(s,{type:"extra",id:review.id,value:true},review.day),/Сначала/);
  s=act(s,{type:"extra",id:mock.id,value:true},mock.day);
  assert.equal(allAgenda(s).find(r=>r.id===review.id)!.blocked,false);
});

test("weak topics schedule repeated checks without touching the original plan",()=>{
  let s=act(fresh(),{type:"weakTopic",id:"weak1",title:"Проекции скорости",subject:"physics",note:"Проверить знак"});
  assert.equal(s.weakTopics!.weak1.due,"2026-11-27");
  s=act(s,{type:"weakReview",id:"weak1",result:"clean"},"2026-11-27");
  assert.equal(s.weakTopics!.weak1.due,"2026-12-01");
  assert.throws(()=>act(s,{type:"weakReview",id:"weak1",result:"clean"},"2026-11-27"),/сегодня/);
  s=act(s,{type:"weakReview",id:"weak1",result:"error"},"2026-11-27");
  assert.equal(s.weakTopics!.weak1.stage,0);
  assert.equal(s.weakTopics!.weak1.due,"2026-11-29");
  assert.equal(allAgenda(s).length,allAgenda(fresh()).length);
});

test("links, mock results and input validation",()=>{
  assert.equal(actionSchema.safeParse({type:"lessonLink",id:"F006",url:"javascript:alert(1)"}).success,false);
  assert.equal(actionSchema.safeParse({type:"lessonLink",id:"F006",url:"https://example.com/lesson"}).success,true);
  let s=act(fresh(),{type:"mockResult",result:{id:"result1",day:today,title:"Вариант",subject:"math",kind:"full",score:73,note:"Ошибки"}});
  assert.equal(s.mockResults!.result1.score,73);
  assert.equal(actionSchema.safeParse({type:"mockResult",result:{id:"result2",day:today,title:"Вариант",subject:"math",kind:"full",score:101,note:""}}).success,false);
  s=act(s,{type:"bookmark",id:"F006",value:true});assert.equal(s.bookmarks!.F006,true);
});
