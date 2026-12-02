import { addDays, allAgenda, allLessons, allTopics, lessonClass, lessonMarks, masteryPassed, reserveById, type AgendaItem, type Lesson, type MasteryAttempt, type MockResult, type MockTaskScore, type WeakTopic, type Workspace } from "./ignat-core";
import { assessmentLabels, classifyKnowledge, knowledgeDefinitions, type KnowledgeAssessment, type KnowledgeDefinition, type KnowledgeSubject } from "./ignat-knowledge-data";

export type KnowledgeStatus="notStarted"|"inProgress"|"theory"|"weak"|"guided"|"independent"|"practice";
export const knowledgeStatusLabels:Record<KnowledgeStatus,string>={notStarted:"Не начато",inProgress:"В процессе",theory:"Теория пройдена",weak:"Нужно повторить",guided:"С подсказкой",independent:"Самооценка: решаю сам",practice:"Есть выполненная практика"};
export type MasteryStatus={stage:"sample"|"repeat"|"confirmed";due:string|null;last?:MasteryAttempt;history:MasteryAttempt[]};
export function lessonMastery(state:Workspace,id:string):MasteryStatus{
  const history=state.mastery?.[id]??[],last=history.at(-1);
  if(!last)return {stage:"sample",due:null,history};
  if(!masteryPassed(last))return {stage:"sample",due:last.day,last,history};
  if(last.kind==="sample")return {stage:"repeat",due:addDays(last.day,7),last,history};
  return {stage:"confirmed",due:null,last,history};
}
export function masteryQueue(state:Workspace){
  return allLessons(state).filter(l=>!state.skipped?.[l.id]&&lessonMarks(state,l).watched&&lessonMarks(state,l).homework).map(lesson=>({lesson,...lessonMastery(state,lesson.id)})).filter(r=>r.stage!=="confirmed").sort((a,b)=>(a.due??"9999").localeCompare(b.due??"9999")||a.lesson.id.localeCompare(b.lesson.id));
}
export type KnowledgeCard = KnowledgeDefinition & {
  lessons: {lesson:Lesson;watched:boolean;homework:boolean;optional:boolean;skipped:boolean}[];
  required:number;watched:number;homework:number;practice:number;practiceDone:number;
  weak:WeakTopic[];legacyWeak:number;assessment?:KnowledgeAssessment;
  mockAttempts:number;mockEarned:number;mockMax:number;mockLatestDay?:string;mockRecentErrors:number;status:KnowledgeStatus;
};
export function knowledgeForWeak(state:Workspace,topic:WeakTopic,items:AgendaItem[]=allAgenda(state)){
  if(topic.subject==="mixed")return undefined;
  if(topic.knowledgeKey&&knowledgeDefinitions.some(d=>d.id===topic.knowledgeKey&&d.subject===topic.subject))return topic.knowledgeKey;
  const entry=items.find(i=>i.id===topic.entryId||i.lessonId===topic.entryId);
  const lessonId=entry?.lessonId??topic.entryId?.replace(/^(web|hw)-/,"");
  if(entry?.subject===topic.subject&&entry.lessonId)return classifyKnowledge(topic.subject,entry.title,entry.lessonId);
  return classifyKnowledge(topic.subject,topic.title,lessonId);
}
export function buildKnowledge(state:Workspace,items:AgendaItem[]=allAgenda(state)):KnowledgeCard[]{
  const rows=allLessons(state).filter(l=>!/^презентация курса/iu.test(l.title));
  const groups=knowledgeDefinitions.map(def=>({...def,lessons:[],required:0,watched:0,homework:0,practice:0,practiceDone:0,weak:[],legacyWeak:0,assessment:state.knowledge?.[def.id],mockAttempts:0,mockEarned:0,mockMax:0,mockRecentErrors:0,status:"notStarted"} as KnowledgeCard));
  const map=new Map(groups.map(g=>[g.id,g]));
  const links=new Map(Object.entries(state.assigned??{}).map(([slotId,lessonId])=>[lessonId,reserveById(slotId)]));
  for(const lesson of rows){
    const key=classifyKnowledge(lesson.subject,lesson.title,lesson.id);
    const group=map.get(key);if(!group)continue;
    const marks=lessonMarks(state,lesson);
    const slot=links.get(lesson.id);
    const optional=!!(slot?.kind==="click"||(!slot&&lessonClass(lesson.id)?.optional));
    const skipped=!!state.skipped?.[lesson.id];
    group.lessons.push({lesson,...marks,optional,skipped});
    if(!optional&&!skipped){group.required++;group.watched+=Number(marks.watched);group.homework+=Number(marks.homework)}
    else if(optional&&!skipped){group.practice++;if(marks.homework)group.practiceDone++;}
  }
  for(const item of items){
    if(item.kind!=="practice"||item.subject==="mixed"||item.skipped)continue;
    if(/полный вариант|пробник|разбор варианта/i.test(item.title))continue;
    const key=classifyKnowledge(item.subject,item.title);
    const group=map.get(key);if(group){group.practice++;if(item.checked)group.practiceDone++}
  }
  for(const topic of Object.values(state.weakTopics??{})){
    if(topic.due){
      const key=knowledgeForWeak(state,topic,items);if(key)map.get(key)?.weak.push(topic);
    }
  }
  for(const topic of allTopics(state)){
    if(state.reviews[topic.id]?.weak&&state.reviews[topic.id]?.due){
      const key=classifyKnowledge(topic.subject,topic.title,topic.lessonId);
      const group=map.get(key);if(group)group.legacyWeak++;
    }
  }
  for(const mock of Object.values(state.mockResults??{})){
    for(const task of mock.taskScores??[]){
      if(task.topicKey&&task.status==="checked"){
        const group=map.get(task.topicKey);
        if(group&&group.subject===mock.subject){
          group.mockAttempts++;group.mockEarned+=task.earned;group.mockMax+=task.max;
          if(!group.mockLatestDay||mock.day>group.mockLatestDay){group.mockLatestDay=mock.day;group.mockRecentErrors=0}
          if(mock.day===group.mockLatestDay&&task.earned<task.max)group.mockRecentErrors++;
        }
      }
    }
  }
  for(const group of groups){
    const a=group.assessment;
    if(group.weak.length||group.legacyWeak||a?.level==="needsReview"||group.mockRecentErrors>0&&!(a?.level==="independent"&&a.day>=(group.mockLatestDay??"")))group.status="weak";
    else if(a?.level==="independent")group.status="independent";
    else if(a?.level==="guided")group.status="guided";
    else if(group.required>0&&group.homework===group.required&&group.watched===group.required)group.status="theory";
    else if(group.practiceDone>0||group.mockAttempts>0)group.status="practice";
    else if(group.watched>0||group.homework>0)group.status="inProgress";
    else group.status="notStarted";
  }
  return groups;
}
export type TaskStats={number:string;checked:number;notStudied:number;earned:number;maximum:number;errors:number;percent:number|null;last:string;latest?:MockTaskScore;latestTitle?:string;lastError?:MockTaskScore;topics:string[]};
export function mockTaskAnalytics(state:Workspace,subject:KnowledgeSubject,kind:"all"|"full"|"thematic"="all"):TaskStats[]{
  const mocks=Object.values(state.mockResults??{}).filter(r=>r.subject===subject&&(kind==="all"||r.kind===kind)).sort((a,b)=>a.day.localeCompare(b.day)||a.id.localeCompare(b.id));
  const counts=new Map<string,TaskStats>();
  for(const mock of mocks){
    for(const task of mock.taskScores??[]){
      const current=counts.get(task.number)??{number:task.number,checked:0,notStudied:0,earned:0,maximum:0,errors:0,percent:null,last:mock.day,topics:[]};
      if(task.status==="notStudied")current.notStudied++;
      else{
        current.checked++;current.earned+=task.earned;current.maximum+=task.max;
        if(task.earned<task.max){current.errors++;current.lastError=task;}
      }
      current.last=mock.day;current.latest=task;current.latestTitle=mock.title;
      if(task.topicKey&&!current.topics.includes(task.topicKey))current.topics.push(task.topicKey);
      current.percent=current.maximum>0?Math.round(100*current.earned/current.maximum):null;
      counts.set(task.number,current);
    }
  }
  return [...counts.values()].sort((a,b)=>a.number.localeCompare(b.number,"ru",{numeric:true}));
}
