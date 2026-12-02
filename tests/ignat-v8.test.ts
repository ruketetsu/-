import assert from "node:assert/strict";
import {test} from "node:test";
import {dailyQuote,realQuotes,realQuoteCount,quoteAuthorCount} from "../lib/ignat-authors";
import {assistantContext,bridgePrompt,responseText,assistantPrompts} from "../lib/ignat-assistant";
import {addDays,emptyWorkspace,allAgenda,studyPlan} from "../lib/ignat-core";
import {dailyThought} from "../lib/ignat-quotes";
const today=studyPlan.start;
test("every quote has a real author or traditional attribution, traceable source and life context; rotation is stable",()=>{
 assert.equal(realQuoteCount,62);assert.equal(quoteAuthorCount,24);
 const ids=new Set<string>(),texts=new Set<string>();
 for(let i=0;i<realQuoteCount;i++){
  const day=addDays(today,i),q=dailyQuote(day);
  assert.equal(q,dailyQuote(day));assert(q.author.name&&q.author.role&&q.author.story.length>25);
  assert(q.source.length>8&&new URL(q.url).protocol==="https:");
  assert(!ids.has(q.id)&&!texts.has(q.text));ids.add(q.id);texts.add(q.text);
 }
 assert.equal(dailyQuote(addDays(today,realQuoteCount)).id,dailyQuote(today).id);
 assert.equal(new Set(Array.from({length:studyPlan.summary.days},(_,i)=>dailyThought(addDays(today,i)))).size,studyPlan.summary.days)
});
test("assistant context uses real dated blocks and a read-only current snapshot, not fictitious progress",()=>{
 const state=emptyWorkspace(),snapshot={state,revision:7},original=JSON.stringify(snapshot);
 const context=assistantContext(snapshot,today,today);
 assert.equal(JSON.stringify(snapshot),original);
 assert.equal(context.revision,7);assert.equal(context.date,today);assert.equal(context.quote.author,dailyQuote(today).author.name);
 assert.equal(context.dailyBlocks.length,allAgenda(state).filter(r=>r.day===today).length);
 assert(context.dailyBlocks.some(r=>r.id==="web-F006"));
 assert.equal(context.progress.done,0);
 assert.equal(context.forecast.theory,studyPlan.summary.theoryMathForecastFinish);
 assert.equal(context.forecast.final,studyPlan.finish);
 assert.equal(context.constraints.weeklyMinutes,3120);
});
test("quick prompts use the real ChatGPT integration and model response parser handles absent responses",()=>{
 assert.equal(assistantPrompts.length,6);
 const prompt=bridgePrompt("Объясни дальность",today);
 assert(prompt.includes("Игнат")&&prompt.includes(today)&&prompt.includes("Объясни дальность"));
 assert.equal(responseText({output:[{type:"reasoning"},{type:"message",content:[{type:"output_text",text:"Решение."},{type:"output_text",text:"Следующий шаг."}]}]}),"Решение.\nСледующий шаг.");
 assert.equal(responseText({output:[]}),"");
 assert.equal(responseText(null),"");
});
