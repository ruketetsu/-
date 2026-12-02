import { adaptivePracticeDetail } from "./ignat-advice";
import { z } from "zod";
import { baseTopics, baseWeeks, catalog, excludedByFipiReview, firstWeek, lastWeek } from "./ignat-content";
import rawCalendar from "./ignat-calendar.json";
import { defaultPlannerPreferences, plannerSettingsSchema, type PlanningPreferences, type PlanUndo } from "./ignat-planner-types";
import { knowledgeDefinitions, type KnowledgeAssessment } from "./ignat-knowledge-data";
import {isTheme,type Theme} from "./ignat-themes";

const subjectSchema = z.enum(["math", "physics"]);
export const idSchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/).refine(v=>!Object.hasOwn(Object.prototype,v)&&v!=="prototype");
export const subjectNames = { math: "Профильная математика", physics: "Физика" } as const;
export type Subject = z.infer<typeof subjectSchema>;

const text = (max: number) => z.string().trim().min(1).max(max);
export const dateSchema = z.string().regex(/^20\d\d-\d\d-\d\d$/).refine((value) => {
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
});
const optionalText = (max: number) => z.string().trim().max(max).optional();

const taskSchema = z.object({
  id: idSchema, kind: text(90), level: z.enum(["База", "Следующий шаг", "Повторение"]),
  prompt: text(1600), answer: text(240), solution: text(3200), code: optionalText(90), review: z.boolean().optional(),
});
export const topicSchema = z.object({
  id: idSchema, subject: subjectSchema, title: text(110), lessonId: idSchema.optional(), gate: z.boolean(),
  summary: text(420), formulas: z.array(text(250)).max(14), mistakes: z.array(text(250)).max(14),
  tasks: z.array(taskSchema).min(1).max(28),
});
export const weekSchema = z.object({
  start: dateSchema, title: text(100), focus: z.string().trim().max(500), topicIds: z.array(idSchema).max(28),
});
export const durationSchema = z.object({ video: z.number().int().min(10).max(480), homework: z.number().int().min(10).max(300) });
export const lessonSchema = durationSchema.extend({
  id: idSchema, subject: subjectSchema, title: text(210), release: dateSchema.nullable(), format:z.enum(["theory","practice"]).optional(),
});
export const knownSchema = z.object({ id: idSchema, subject: subjectSchema, code: optionalText(90), prompt: optionalText(1600) })
  .refine((entry) => entry.code || entry.prompt, "Укажи ID задачи или вставь её условие.");

export type Task = z.infer<typeof taskSchema>;
export type Topic = z.infer<typeof topicSchema>;
export type StudyWeek = z.infer<typeof weekSchema>;
export type Lesson = z.infer<typeof lessonSchema> & { watched?: boolean; doneHomework?: boolean; sourceFormat?:string; sourceNote?:string };
export type ScheduledLesson = { lessonId: string; day: string };
export type KnownEntry = z.infer<typeof knownSchema>;

export const practiceSubjects = ["math", "physics", "russian", "mixed"] as const;
export const practiceSubjectSchema = z.enum(practiceSubjects);
export type PracticeSubject = typeof practiceSubjects[number];
export const trackNames: Record<PracticeSubject, string> = { math: "Математика", physics: "Физика", russian: "Русский", mixed: "Математика + физика" };
export type SessionSource = "timer" | "manual";
export type StudySession = { id: string; title: string; subject: PracticeSubject; day: string; seconds: number; source: SessionSource; entryId?: string; parts?: Record<string, number> };
export type ActiveTimer = { id: string; title: string; subject: PracticeSubject; day: string; startedAt: number; runningSince: number | null; parts: Record<string, number>; entryId?: string };
export type YptTotals = Partial<Record<PracticeSubject, number>>;
export type WeakTopic = { id: string; title: string; subject: PracticeSubject; note: string; created: string; due: string | null; stage: number; entryId?: string; knowledgeKey?: string; log: { day: string; result: "clean" | "error" }[] };
export const mockTaskSchema = z.object({number:z.string().regex(/^[1-9]\d?(?:\.[1-9]\d?)?$/), max:z.number().int().min(1).max(30), earned:z.number().int().min(0).max(30), status:z.enum(["checked","notStudied"]), topicKey:idSchema.optional(), note:z.string().trim().max(280).optional()}).refine(t=>t.earned<=t.max && (t.status==="checked"||t.earned===0),"Проверь баллы за задание.");
export type MockTaskScore = z.infer<typeof mockTaskSchema>;
export type MockResult = { id: string; title: string; subject: Exclude<PracticeSubject, "mixed">; day: string; kind: "full" | "thematic"; score?: number; points?: string; note: string; taskScores?: MockTaskScore[] };
export const masteryAttemptSchema=z.object({
  kind:z.enum(["sample","repeat"]), day:dateSchema, solved:z.number().int().min(0).max(50),
  total:z.number().int().min(1).max(50), source:text(420),
}).refine(a=>a.solved<=a.total&&(a.kind==="sample"?a.total>=5:a.total===1),"Укажи минимум 5 новых задач для выборки или одну для повторной проверки.");
export type MasteryAttempt=z.infer<typeof masteryAttemptSchema>;
export const masterySourceKey=(source:string)=>source.trim().toLocaleLowerCase("ru").replace(/\s+/g," ");
export function masteryPassed(a:MasteryAttempt){return a.solved*5>=a.total*4}
export const masteryHistorySchema=z.array(masteryAttemptSchema).min(1).max(100).refine(history=>{
  const seen=new Set<string>();
  let expected:"sample"|"repeat"|"done"="sample", previous:MasteryAttempt|undefined;
  for(const attempt of history){
    const key=masterySourceKey(attempt.source);
    if(attempt.kind!==expected||seen.has(key)||previous&&attempt.day<previous.day)return false;
    if(attempt.kind==="repeat"&&(!previous||attempt.day<addDays(previous.day,7)))return false;
    seen.add(key);
    expected=masteryPassed(attempt)?attempt.kind==="repeat"?"done":"repeat":"sample";
    previous=attempt;
  }
  return true;
},"Неверная последовательность самостоятельных проверок.");
const timerFields = { id: idSchema, title: text(240), subject: practiceSubjectSchema, entryId: idSchema.optional() };
export const yptSchema = z.object({math: z.number().int().min(0).max(1440).optional(), physics: z.number().int().min(0).max(1440).optional(), russian: z.number().int().min(0).max(1440).optional(), mixed: z.number().int().min(0).max(1440).optional()});
export const mockSchema = z.object({id:idSchema, title:text(160), subject:z.enum(["math","physics","russian"]), day:dateSchema, kind:z.enum(["full","thematic"]), score:z.number().int().min(0).max(100).optional(), points:optionalText(80), note:z.string().trim().max(650), taskScores:z.array(mockTaskSchema).max(50).optional()}).refine(r=>!r.taskScores || new Set(r.taskScores.map(t=>t.number)).size===r.taskScores.length,"Номер задания не должен повторяться.");
export const customPracticeSchema = z.object({id:idSchema, day:dateSchema, title:text(210), minutes:z.number().int().min(5).max(480), subject:practiceSubjectSchema, detail:z.string().trim().max(650), optional:z.boolean()});

export type PlannedLesson = ScheduledLesson & { onDemand?: boolean; sequence?: number; optional: boolean; practice: boolean; possibleMatch?: string; phase?: "theory"|"final"; requires?: string[] };
export type PracticeBlock = {
  id: string; day: string; title: string; minutes: number; subject: PracticeSubject;
  detail: string; optional: boolean; reviewLagDays?: number; requires?: string | string[]; phase?: "theory"|"final";
};
export type Reserve = {
  id: string; day: string; title: string; video: number; homework: number;
  subject: Subject; kind: "forecast" | "click"; sequence?: number; detail: string; notBefore?: string; assumedFormat?: "theory"|"practice";
};
export const studyPlan = {
  ...rawCalendar,
  lessons: (rawCalendar.lessons as PlannedLesson[]).filter(entry=>!excludedByFipiReview(entry.lessonId)),
  practice: rawCalendar.practice as PracticeBlock[],
  slots: rawCalendar.slots as Reserve[],
};
const defaultDates = Object.fromEntries(studyPlan.lessons.filter(entry => !entry.onDemand).map((entry) => [entry.lessonId, entry.day]));
const classById = new Map(studyPlan.lessons.map((entry) => [entry.lessonId, entry]));
const practiceById = new Map(studyPlan.practice.map((entry) => [entry.id, entry]));
const slotById = new Map(studyPlan.slots.map((entry) => [entry.id, entry]));

export function reserveById(id: string) {
  return slotById.get(id);
}

export function lessonClass(id: string) {
  return classById.get(id);
}

export type TaskStatus = "open" | "done" | "error" | "known";
export type Attempt = { status: TaskStatus; at: string; note?: string; errorAt?: string };
export type Repeat = {
  due: string | null; stage: number; weak: boolean; note: string;
  log: { date: string; result: "clean" | "error" }[];
};
export type Workspace = {
  curriculumVersion?: number;
  topics: Record<string, Topic>;
  weeks: Record<string, StudyWeek>;
  lessons: Record<string, Lesson>;
  schedule: Record<string, string | null>;
  durations?: Record<string, z.infer<typeof durationSchema>>;
  marks: Record<string, { watched?: boolean; homework?: boolean }>;
  attempts: Record<string, Attempt>;
  reviews: Record<string, Repeat>;
  known: Record<string, KnownEntry>;
  extras: Record<string, boolean>;
  skipped?: Record<string, string>;
  assigned?: Record<string, string>;
  reserveOutcome?: Record<string, "duplicate" | "practiced">;
  notes?: Record<string, { text: string; day: string }>;
  blockDates?: Record<string, string>;
  customPractice?: Record<string, PracticeBlock>;
  sessions?: Record<string, StudySession>;
  timer?: ActiveTimer | null;
  yptTotals?: Record<string, YptTotals>;
  weakTopics?: Record<string, WeakTopic>;
  mockResults?: Record<string, MockResult>;
  lessonLinks?: Record<string, string>;
  bookmarks?: Record<string, boolean>;
  knowledge?: Record<string, KnowledgeAssessment>;
  mastery?: Record<string, MasteryAttempt[]>;
  plannerPreferences?: PlanningPreferences;
  replanUndo?: PlanUndo;
  completedAt?: Record<string, string>;
  lessonDifficulty?: Record<string,{level:"easy"|"normal"|"hard";day:string}>;
  lessonFormats?: Record<string,"theory"|"practice">;
  appearanceTheme?: Theme;
};
export type StudySnapshot = { revision: number; state: Workspace };

export const actionSchema = z.discriminatedUnion("type", [
  z.object({type:z.literal("appearance"),theme:z.custom<Theme>(isTheme),onlyIfUnset:z.boolean().optional()}),
  z.object({ type: z.literal("mark"), id: idSchema, field: z.enum(["watched", "homework"]), value: z.boolean() }),
  z.object({ type: z.literal("extra"), id: idSchema, value: z.boolean() }),
  z.object({ type: z.literal("attempt"), topicId: idSchema, taskId: idSchema, status: z.enum(["open", "done", "error", "known"]), note: optionalText(420) }),
  z.object({ type: z.literal("review"), topicId: idSchema, result: z.enum(["queue", "clean", "error"]), taskId: idSchema.optional(), note: optionalText(420) }),
  z.object({ type: z.literal("week"), week: weekSchema }),
  z.object({ type: z.literal("topic"), topic: topicSchema, weekStart: dateSchema.optional() }),
  z.object({ type: z.literal("lesson"), lesson: lessonSchema, day: dateSchema.nullable(), slotId: idSchema.optional() }),
  z.object({ type: z.literal("schedule"), id: idSchema, day: dateSchema.nullable(), duration: durationSchema.optional(), slotId: idSchema.optional() }),
  z.object({ type: z.literal("skip"), id: idSchema, reason: z.string().trim().max(280) }),
  z.object({ type: z.literal("reserve"), id: idSchema, outcome: z.enum(["open", "duplicate", "practiced"]) }),
  z.object({ type: z.literal("note"), id: idSchema, note: z.string().trim().max(650) }),
  z.object({ type: z.literal("known"), entry: knownSchema }),
  z.object({ type: z.literal("removeKnown"), id: idSchema }),
  z.object({ type: z.literal("moveBlock"), id: idSchema, day: dateSchema }),
  z.object({ type: z.literal("customPractice"), block: customPracticeSchema }),
  z.object({ type: z.literal("removePractice"), id: idSchema }),
  z.object({ type: z.literal("timerStart"), ...timerFields }),
  z.object({ type: z.literal("timerControl"), id: idSchema, command: z.enum(["pause", "resume", "stop", "cancel"]), complete: z.boolean().optional() }),
  z.object({ type: z.literal("logTime"), ...timerFields, day: dateSchema, minutes: z.number().int().min(1).max(1440), insertOnly:z.boolean().optional() }),
  z.object({ type: z.literal("removeSession"), id: idSchema }),
  z.object({ type: z.literal("yptTotal"), day: dateSchema, totals: yptSchema }),
  z.object({ type: z.literal("weakTopic"), id: idSchema, subject: practiceSubjectSchema, title: text(210), note: z.string().trim().max(650), entryId: idSchema.optional(), knowledgeKey:idSchema.nullable().optional(), insertOnly:z.boolean().optional() }),
  z.object({ type: z.literal("weakReview"), id: idSchema, result: z.enum(["clean", "error", "snooze", "archive", "reopen"]) }),
  z.object({ type: z.literal("mockResult"), result: mockSchema }),
  z.object({ type: z.literal("removeMock"), id: idSchema }),
  z.object({ type: z.literal("lessonLink"), id: idSchema, url: z.string().trim().max(1200).refine(v => !v || /^https?:\/\//i.test(v) && URL.canParse(v), "Вставь ссылку http или https.") }),
  z.object({ type: z.literal("bookmark"), id: idSchema, value: z.boolean() }),
  z.object({type:z.literal("lessonFormat"),id:idSchema,format:z.enum(["theory","practice","auto"])}),
  z.object({ type: z.literal("lessonDifficulty"), id:idSchema, level:z.enum(["easy","normal","hard","clear"]) }),
  z.object({ type: z.literal("knowledge"), id:idSchema, level:z.enum(["needsReview","guided","independent","clear"]), evidence:z.string().trim().max(420) }),
  z.object({ type:z.literal("mastery"), id:idSchema, kind:z.enum(["sample","repeat"]), solved:z.number().int().min(0).max(50), total:z.number().int().min(1).max(50), source:text(420) }),
  z.object({ type: z.literal("replan"), settings:plannerSettingsSchema, expectedRevision:z.number().int().min(0), signature:z.string().regex(/^[a-f0-9]{8}$/) }),
  z.object({ type: z.literal("undoReplan"), id:z.string().max(80), expectedRevision:z.number().int().min(0) }),
  z.object({ type: z.literal("restoreBackup"), payload:z.string().min(2).max(1_500_000), includeCalendar:z.boolean(), expectedRevision:z.number().int().min(0), signature:z.string().regex(/^[a-f0-9]{8}$/) }),
]);
export type StudyAction = z.infer<typeof actionSchema>;

export function emptyWorkspace(): Workspace {
  return { curriculumVersion: 3, topics: {}, weeks: {}, lessons: {}, schedule: {}, marks: {}, attempts: {}, reviews: {}, known: {}, extras: {} };
}

export function dateAt(date: Date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Yekaterinburg", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function addDays(day: string, days: number): string {
  const result = new Date(day + "T00:00:00Z");
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

export function monday(day: string): string {
  const weekday = new Date(day + "T00:00:00Z").getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

export function formatDay(day: string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" }) {
  return new Intl.DateTimeFormat("ru-RU", { ...options, timeZone: "UTC" }).format(new Date(day + "T00:00:00Z"));
}

export function weekLabel(start: string, shortened = true) {
  const begin = shortened && start === firstWeek ? studyPlan.start : start;
  const end = addDays(start, 6);
  const sameMonth = begin.slice(0, 7) === end.slice(0, 7);
  return sameMonth ? `${Number(begin.slice(-2))}–${formatDay(end)}` : `${formatDay(begin)} – ${formatDay(end)}`;
}

export function minutesLabel(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${h} ч` : "", m || !h ? `${m} мин` : ""].filter(Boolean).join(" ");
}

const breaks = new Set(["2026-11-28", "2026-11-30", "2026-12-31", "2027-01-01", "2027-01-05"]);

export function dayLimit(day: string) {
  if (breaks.has(day)) return 0;
  if (new Date(day + "T00:00:00Z").getUTCDay() === 0) return 240;
  return day >= "2026-12-27" && day <= "2027-01-10" ? 360 : 660;
}

export function shifted(day: string) {
  if (day < "2026-12-01" || day > studyPlan.finish) return false;
  const offset = (Date.parse(day + "T00:00:00Z") - Date.parse("2026-12-01T00:00:00Z")) / 86400000;
  return offset % 4 < 2;
}

function onStudyDay(day: string) {
  let next = day;
  while (breaks.has(next)) next = addDays(next, 1);
  return next;
}

export function homeworkDay(day: string) {
  return onStudyDay(addDays(day, 1));
}

export function allTopics(state: Workspace): Topic[] {
  return [...baseTopics.filter((topic) => !state.topics[topic.id]), ...Object.values(state.topics)];
}

export function allLessons(state: Workspace): Lesson[] {
  return [...catalog, ...Object.values(state.lessons)].filter(lesson=>!excludedByFipiReview(lesson.id)).map((lesson) => applyDuration(state, lesson));
}

export function topicById(state: Workspace, id: string) {
  return state.topics[id] ?? baseTopics.find((topic) => topic.id === id);
}

function applyDuration(state: Workspace, lesson: Lesson) {
  const duration = state.durations?.[lesson.id];
  return duration ? { ...lesson, ...duration } : lesson;
}

export function lessonById(state: Workspace, id: string) {
  const lesson = Object.hasOwn(state.lessons, id) ? state.lessons[id] : catalog.find((item) => item.id === id);
  return lesson ? applyDuration(state, lesson) : undefined;
}

export function getWeek(state: Workspace, start: string): StudyWeek | undefined {
  return state.weeks[start] ?? baseWeeks.find((entry) => entry.start === start);
}

export function weeksFor(state: Workspace, current: string) {
  const dates = new Set([...Object.keys(state.weeks), current]);
  for (let date = firstWeek; date <= lastWeek; date = addDays(date, 7)) dates.add(date);
  return [...dates].sort();
}

export function lessonMarks(state: Workspace, lesson: Lesson) {
  return {
    watched: state.marks[lesson.id]?.watched ?? !!lesson.watched,
    homework: state.marks[lesson.id]?.homework ?? !!lesson.doneHomework,
  };
}

export function topicReady(state: Workspace, topic: Topic) {
  if (!topic.gate) return true;
  const lesson = topic.lessonId ? lessonById(state, topic.lessonId) : undefined;
  return !!(lesson && lessonMarks(state, lesson).watched && lessonMarks(state, lesson).homework);
}

export function scheduledLessons(state: Workspace): ScheduledLesson[] {
  return Object.entries({ ...defaultDates, ...state.schedule }).flatMap(([lessonId, day]) => day && !excludedByFipiReview(lessonId) ? [{ lessonId, day }] : []);
}

export interface AgendaItem {
  id: string; day: string; title: string; minutes: number;
  kind: "webinar" | "homework" | "practice" | "reserve" | "reserve-homework";
  subject: PracticeSubject; priority: "required" | "optional" | "reserved";
  checked: boolean; detail: string; lessonId?: string; slotId?: string; blocked?: boolean;
  skipped?: boolean; webinarPractice?: boolean;
}

export function getPractice(state: Workspace, id: string) { return state.customPractice?.[id] ?? practiceById.get(id); }
export function allPractice(state: Workspace) { return [...studyPlan.practice, ...Object.values(state.customPractice ?? {})]; }
export function practiceDate(state: Workspace, block: PracticeBlock) { return state.blockDates?.[block.id] ?? block.day; }
export function matchingProbe(state: Workspace, id: string) {
  if (id.startsWith("mock-check-")) return getPractice(state, id.replace("mock-check-", "mock-"));
  if (!id.includes("-review-")) return undefined;
  return getPractice(state, id.replace("-review-", "-mock-"));
}
export function matchingReview(state: Workspace, id: string) {
  if (id.startsWith("mock-") && !id.startsWith("mock-check-")) return getPractice(state, id.replace(/^mock-/, "mock-check-"));
  if (!id.includes("-mock-")) return undefined;
  return getPractice(state, id.replace("-mock-", "-review-"));
}
export function reserveDate(state: Workspace, slot: Reserve) {
  return state.blockDates?.[slot.id] ?? slot.day;
}
export function lessonPracticeReady(state: Workspace, id:string): boolean {
  return (lessonClass(id)?.requires??[]).every(req=>{
    const lesson=lessonById(state,req);
    return !!(lesson&&(lessonMarks(state,lesson).homework||state.skipped?.[req]));
  });
}
function practiceReady(state: Workspace, block: PracticeBlock): boolean {
  const probe = matchingProbe(state, block.id);
  if (probe && !state.extras[probe.id]) return false;
  if (!block.requires) return true;
  const ids = Array.isArray(block.requires) ? block.requires : [block.requires];
  return ids.every((id) => {
    const lesson = lessonById(state, id);
    return !lesson || lessonMarks(state, lesson).homework || !!state.skipped?.[id];
  });
}

export function allAgenda(state: Workspace): AgendaItem[] {
  const entries: AgendaItem[] = [];
  const linked = new Map(Object.entries(state.assigned ?? {}).map(([slotId, lessonId]) => [lessonId, slotById.get(slotId)]));
  for (const item of scheduledLessons(state)) {
    const lesson = lessonById(state, item.lessonId);
    if (!lesson) continue;
    const marks = lessonMarks(state, lesson);
    const placement = lessonClass(lesson.id);
    const slot = linked.get(lesson.id);
    const format=state.lessonFormats?.[lesson.id]??lesson.format;
    const webinarPractice = format ? format==="practice" : !!(placement?.practice || slot?.kind === "click");
    const common = {
      title: lesson.title, lessonId: lesson.id, subject: lesson.subject,
      priority: (!slot && placement?.optional ? "optional" : "required") as AgendaItem["priority"],
      skipped: !!state.skipped?.[lesson.id],
    };
    entries.push({
      ...common, day: item.day, id: "web-" + lesson.id, kind: "webinar", minutes: lesson.video,
      checked: marks.watched, blocked: webinarPractice&&!lessonPracticeReady(state,lesson.id), detail: webinarPractice ? slot?.kind === "click" ? "Щелчок · просмотр целиком" : "Вебинар-практикум целиком" : "Вебинар целиком",
      webinarPractice,
    }, {
      ...common, day: state.blockDates?.["hw-" + lesson.id] ?? homeworkDay(item.day), id: "hw-" + lesson.id, kind: "homework", minutes: lesson.homework,
      checked: marks.homework, blocked: !marks.watched, detail: "ДЗ",
    });
  }
  for (const block of allPractice(state)) {
    entries.push({
      ...block, day: practiceDate(state, block), kind: "practice", priority: block.optional ? "optional" : "required",
      detail: block.subject === "russian" && block.id.startsWith("rus-") && !/-(mock|review)-/.test(block.id)
        ? adaptivePracticeDetail(state, "russian", practiceDate(state, block), block.detail, "russian") : block.detail,
      blocked: !practiceReady(state, block), checked: !!state.extras[block.id],
    });
  }
  for (const slot of studyPlan.slots) {
    if (state.assigned?.[slot.id] && !excludedByFipiReview(state.assigned[slot.id])) continue;
    const result = state.reserveOutcome?.[slot.id];
    const isDuplicate = result === "duplicate";
    const isPracticed = result === "practiced";
    entries.push({
      id: slot.id, day: reserveDate(state, slot), title: slot.title, subject: slot.subject, slotId: slot.id,
      minutes: slot.video, kind: "reserve", priority: "reserved", detail: slot.kind === "click" ? adaptivePracticeDetail(state, slot.subject, reserveDate(state,slot), slot.detail, "click") : slot.detail, checked: isPracticed, skipped: isDuplicate,
    }, {
      id: slot.id + "-hw", day: state.blockDates?.[slot.id+"-hw"] ?? homeworkDay(reserveDate(state,slot)), title: "ДЗ · " + slot.title, subject: slot.subject, slotId: slot.id,
      minutes: slot.homework, kind: "reserve-homework", priority: "reserved",
      detail: "Окно для ДЗ на следующий учебный день", checked: isPracticed && !!state.extras[slot.id + "-hw"], skipped: isDuplicate,
    });
  }
  const sequence = (row: AgendaItem) => row.slotId ? slotById.get(row.slotId)?.sequence :
    row.lessonId ? linked.get(row.lessonId)?.sequence ?? classById.get(row.lessonId)?.sequence : undefined;
  return entries.sort((a, b) => a.day.localeCompare(b.day) || agendaOrder(a) - agendaOrder(b)
    || (sequence(a) ?? Number.MAX_SAFE_INTEGER) - (sequence(b) ?? Number.MAX_SAFE_INTEGER));
}

function agendaOrder(entry: AgendaItem) {
  if (entry.priority === "optional") return 4;
  if (entry.kind === "homework" || entry.kind === "reserve-homework") return 0;
  if (entry.kind === "webinar" || entry.kind === "reserve") return 1;
  return entry.priority === "reserved" ? 3 : 2;
}

export function agenda(state: Workspace, weekStart: string): AgendaItem[] {
  const end = addDays(weekStart, 6);
  return allAgenda(state).filter((item) => item.day >= weekStart && item.day <= end);
}

export function videoMode(entry:AgendaItem):"theory"|"practice"|null {
  if(entry.kind==="webinar")return entry.webinarPractice?"practice":"theory";
  if(entry.kind==="reserve"){
    const slot=entry.slotId?reserveById(entry.slotId):undefined;
    return slot?.kind==="click"?"practice":slot?.assumedFormat??"theory";
  }
  return null;
}
// A substantial independent math/physics practice is the alternative to the
// extra prototype video. Homework and brief retrieval reminders are not videos.
export function substantialPractice(r:AgendaItem){
  return r.kind==="practice"&&r.subject!=="russian"&&r.minutes>=40&&!r.skipped;
}
export function videoLoad(entries:AgendaItem[]){
  const videos=entries.filter(r=>!r.skipped&&videoMode(r)!==null);
  const theory=Object.fromEntries(["math","physics","russian","mixed"].map(s=>[s,videos.filter(v=>v.subject===s&&videoMode(v)==="theory").length])) as Record<PracticeSubject,number>;
  const theoryCount=Object.values(theory).reduce((a,b)=>a+b,0);
  const practiceVideos=videos.length-theoryCount;
  const independentPractice=entries.filter(substantialPractice).length;
  const distinctTheory=theory.math===1&&theory.physics===1&&theoryCount===2;
  const bad=Object.entries(theory).filter(([,n])=>n>1).map(([s])=>trackNames[s as PracticeSubject]);
  const tooMany=videos.length>2&&!(videos.length===3&&distinctTheory&&practiceVideos===1);
  const extraPractice=distinctTheory&&(practiceVideos+independentPractice>1);
  const reasons=[tooMany?"Больше двух вебинаров допустимо только в сочетании: теория математики + теория физики + один вебинар-практикум":null,bad.length?"Повторная новая теория одного предмета: "+bad.join(", "):null,theoryCount>2?"Больше двух теоретических вебинаров":null,extraPractice?"При двух теориях оставь один существенный практический блок: видео или самостоятельную нарешку":null].filter(Boolean);
  return {total:videos.length,theory,theoryCount,practiceVideos,independentPractice,overloaded:reasons.length>0,reason:reasons.join(". ")};
}
export function dayLoad(entries: AgendaItem[]) {
  const result = { required: 0, optional: 0, reserved: 0, done: 0, count: 0 };
  for (const entry of entries) {
    if (entry.skipped) continue;
    result[entry.priority] += entry.minutes;
    if (entry.priority !== "reserved") {
      result.count += 1;
      if (entry.checked) result.done += 1;
    }
  }
  return { ...result, total: result.required + result.optional + result.reserved };
}

export function displayLesson(title: string) {
  return title.replace(/\. Задания №.*$/u, "").replace(/\s*\|\s*№.*$/u, "")
    .replace(/^(Планиметрия|Стереометрия|Теория вероятностей|Теория чисел|Тригонометрия|Векторы) №[\d/–-]+/u, "$1");
}

function fingerprint(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/ё/g, "е").replace(/[‐‑‒–—−]/g, "-")
    .replace(/(?<=\d),(?=\d)/g, ".").replace(/[^\p{L}\p{N}+\-*/=√<>≤≥.]/gu, "").replace(/\.+$/g, "");
}

function duplicates(a: { code?: string; prompt?: string }, b: { code?: string; prompt?: string }) {
  const left = fingerprint(a.code ?? "");
  const right = fingerprint(b.code ?? "");
  if (left && left === right) return true;
  const question = fingerprint(a.prompt ?? "");
  return !!(question && question === fingerprint(b.prompt ?? ""));
}

export function taskKnown(state: Workspace, topic: Topic, task: Task) {
  return state.attempts[task.id]?.status === "known" || Object.values(state.known).some(
    (entry) => entry.subject === topic.subject && duplicates(entry, task),
  );
}

export function topicProgress(state: Workspace, topic: Topic) {
  const required = topic.tasks.filter((task) => !task.review && !taskKnown(state, topic, task));
  return { done: required.filter((task) => state.attempts[task.id]?.status === "done").length, total: required.length };
}

export function reviewQueue(state: Workspace) {
  return Object.entries(state.reviews)
    .flatMap(([id, repeat]) => {
      const topic = topicById(state, id);
      return topic && repeat.due ? [{ topic, repeat, due: repeat.due }] : [];
    })
    .sort((a, b) => a.due.localeCompare(b.due) || Number(b.repeat.weak) - Number(a.repeat.weak));
}

export class StudyRuleError extends Error {}

function requireRule(value: unknown, message: string): asserts value {
  if (!value) throw new StudyRuleError(message);
}

function ensureWeek(state: Workspace, start: string) {
  requireRule(start === monday(start), "Комплект начинается в понедельник.");
  return getWeek(state, start) ?? { start, title: "Закрепление вебинаров", focus: "", topicIds: [] };
}

function dueAfter(day: string, interval: number) {
  return onStudyDay(addDays(day, interval));
}

function scheduleFirstReview(state: Workspace, id: string, day: string) {
  if (!state.reviews[id]) state.reviews[id] = { due: dueAfter(day, 3), stage: 0, weak: false, note: "", log: [] };
}

function putLessonDay(state: Workspace, lesson: Lesson, day: string | null) {
  if (day) {
    requireRule(dayLimit(day) > 0 && day >= studyPlan.start, "Выбери учебный день начиная с 1 декабря.");
    requireRule(!lesson.release || lesson.release <= day, "Дата просмотра раньше даты выхода записи.");
  }
  const previous = scheduledLessons(state).find(entry => entry.lessonId === lesson.id)?.day ?? null;
  if (previous !== day && state.blockDates) delete state.blockDates["hw-" + lesson.id];
  state.schedule[lesson.id] = day;
}

function assignSlot(state: Workspace, slotId: string, lesson: Lesson, date: string | null) {
  const slot = reserveById(slotId);
  requireRule(slot && slot.subject === lesson.subject, "Выбери запись по предмету резервного окна.");
  requireRule(date, "Укажи дату просмотра.");
  requireRule(!state.skipped?.[lesson.id] && !lessonMarks(state, lesson).watched, "Выбери новую запись, которую ещё предстоит посмотреть.");
  requireRule(!state.assigned?.[slotId] || excludedByFipiReview(state.assigned[slotId]) || state.assigned[slotId] === lesson.id, "В этом окне уже есть другой вебинар.");
  const previous = Object.entries(state.assigned ?? {}).find(([key, id]) => id === lesson.id && key !== slotId);
  requireRule(!previous, "Запись уже заполняет другое окно.");
  state.assigned = { ...state.assigned, [slotId]: lesson.id };
  if (state.reserveOutcome) delete state.reserveOutcome[slotId];
}

type CalendarViolation={severity:number;message:string};
function calendarViolations(state:Workspace,rows:AgendaItem[]){
  const violations=new Map<string,CalendarViolation>();
  const put=(id:string,severity:number,message:string)=>{if(severity>0)violations.set(id,{severity,message})};
  const daily=new Map<string,AgendaItem[]>(),weekly=new Map<string,number>();
  const byId=new Map<string,AgendaItem>();
  const lessons=new Map(allLessons(state).map(l=>[l.id,l]));
  const prefs={...defaultPlannerPreferences,...state.plannerPreferences};
  const gap=(earliest:string,date:string)=>Math.max(0,(Date.parse(earliest)-Date.parse(date))/86400000);
  for(const row of rows){
    if(byId.has(row.id))put("duplicate:"+row.id,1,"Два блока имеют один ID: "+row.id+".");
    byId.set(row.id,row);
    if(row.skipped)continue;
    const list=daily.get(row.day)??[];list.push(row);daily.set(row.day,list);
    const week=monday(row.day);weekly.set(week,(weekly.get(week)??0)+row.minutes);
  }
  for(const [day,list] of daily){
    const total=dayLoad(list).total,cap=Math.min(dayLimit(day),prefs.dailyMinutes);
    if(total>cap)put("day:"+day,total-cap,`На ${formatDay(day)} набирается ${minutesLabel(total)} при лимите ${minutesLabel(cap)}. Выбери другую дату или освободи дополнительное окно.`);
    const load=videoLoad(list);
    if(!load.overloaded)continue;
    const distinct=load.theory.math===1&&load.theory.physics===1&&load.theoryCount===2;
    const message="На "+formatDay(day)+": "+load.reason+". Выбери другую дату.";
    for(const subject of practiceSubjects)put("theory:"+day+":"+subject,load.theory[subject]-1,message);
    put("theories:"+day,load.theoryCount-2,message);
    if(load.total>2&&!(load.total===3&&distinct&&load.practiceVideos===1))put("videos:"+day,load.total-2,message);
    if(distinct)put("practice:"+day,load.practiceVideos+load.independentPractice-1,message);
  }
  for(const [week,total] of weekly)if(total>prefs.weeklyMinutes)put("week:"+week,total-prefs.weeklyMinutes,`Неделя с ${formatDay(week)}: ${minutesLabel(total)} при недельном лимите ${minutesLabel(prefs.weeklyMinutes)}. Выбери другое окно.`);
  const checkDependency=(row:AgendaItem,id:string,nextDay:boolean,message:string)=>{
    const before=byId.get(id);
    const key="dependency:"+row.id+":"+id;
    if(!before||before.skipped){put(key,Number.MAX_SAFE_INTEGER,message);return}
    put(key,gap(nextDay?homeworkDay(before.day):before.day,row.day),message);
  };
  for(const row of rows){
    if(row.skipped)continue;
    if(row.kind==="webinar"&&row.lessonId){
      const lesson=lessons.get(row.lessonId);
      if(lesson?.release)put("release:"+row.id,gap(lesson.release,row.day),"Дата просмотра раньше даты выхода записи: "+row.title+".");
    }
    if(row.kind==="reserve"&&row.slotId){
      const slot=reserveById(row.slotId);
      if(slot?.notBefore)put("release:"+row.id,gap(slot.notBefore,row.day),"Дата резерва раньше оценённого окна выхода: "+row.title+".");
    }
    if(row.kind==="homework"||row.kind==="reserve-homework"){
      const lead=row.lessonId?"web-"+row.lessonId:row.slotId!;
      checkDependency(row,lead,true,"ДЗ не раньше следующего учебного дня после вебинара: "+row.title+".");
    }
    const block=row.kind==="practice"?getPractice(state,row.id):undefined;
    const ids=row.kind==="webinar"&&row.lessonId?lessonClass(row.lessonId)?.requires??[]:
      typeof block?.requires==="string"?[block.requires]:block?.requires??[];
    for(const id of ids){
      const lesson=lessons.get(id);
      const watched=state.completedAt?.["web-"+id] ?? byId.get("web-"+id)?.day;
      if(block?.reviewLagDays && watched && !row.checked && !state.skipped?.[id]) {
        put("repeat:"+row.id+":"+id,gap(addDays(watched,block.reviewLagDays),row.day),"Квиз запланирован раньше срока повторения: "+row.title+".");
      }
      if(lesson&&(lessonMarks(state,lesson).homework||state.skipped?.[id]))continue;
      checkDependency(row,"hw-"+id,false,"Практикум или практический вебинар — после ДЗ по исходной теме: "+row.title+". Сначала согласуй связанные даты.");
    }
    if(block){
      const probe=matchingProbe(state,row.id);
      if(probe&&!state.extras[probe.id])checkDependency(row,probe.id,true,"Разбор ставится после пробника: "+row.title+".");
    }
  }
  return violations;
}

// Calendar edits compare changes rather than blocking unrelated actions because of
// historical overload. Real logged/YPT time is not another scheduled block.
export function calendarChangeIssues(previous:Workspace,next:Workspace,allowUncheck:ReadonlySet<string>=new Set()):string[]{
  const before=allAgenda(previous),after=allAgenda(next);
  const old=calendarViolations(previous,before),updated=calendarViolations(next,after);
  const issues:string[]=[];
  const nextRows=new Map(after.map(r=>[r.id,r]));
  for(const row of before){
    if(!row.checked||row.skipped||allowUncheck.has(row.id))continue;
    const current=nextRows.get(row.id);
    if(!current||current.day!==row.day||current.subject!==row.subject||!current.checked||current.skipped)
      issues.push("Нельзя скрывать или переносить выполненный блок: "+row.title+". Сначала исправь ошибочную отметку.");
  }
  // Lessons already watched in the source archive may have no scheduled date.
  const oldDates=new Map(scheduledLessons(previous).map(r=>[r.lessonId,r.day]));
  const newDates=new Map(scheduledLessons(next).map(r=>[r.lessonId,r.day]));
  for(const lesson of allLessons(previous)){
    const marks=lessonMarks(previous,lesson);
    if(!marks.watched&&!marks.homework)continue;
    const current=lessonById(next,lesson.id),newMarks=current?lessonMarks(next,current):undefined;
    if(!current||current.subject!==lesson.subject||oldDates.get(lesson.id)!==newDates.get(lesson.id)||(!previous.skipped?.[lesson.id]&&!!next.skipped?.[lesson.id])||
      marks.watched&&!newMarks?.watched||marks.homework&&!newMarks?.homework)
      issues.push("Нельзя изменять дату, предмет или скрывать просмотренный вебинар: "+lesson.title+".");
  }
  for(const lesson of allLessons(next)){
    const marks=lessonMarks(next,lesson);
    if(!next.skipped?.[lesson.id]||(!marks.watched&&!marks.homework))continue;
    const oldLesson=lessonById(previous,lesson.id);
    if(!previous.skipped?.[lesson.id]||!oldLesson||!lessonMarks(previous,oldLesson).watched&&!lessonMarks(previous,oldLesson).homework)
      issues.push("Нельзя отнести просмотренный вебинар к пропущенным: "+lesson.title+".");
  }
  // If a personal probe is removed, do not silently leave its known review.
  for(const row of after){
    if(row.kind!=="practice"||row.skipped||row.checked)continue;
    const probe=matchingProbe(previous,row.id);
    if(probe&&!previous.extras[probe.id]&&!matchingProbe(next,row.id))
      issues.push("Сначала согласуй зависимый разбор пробника: "+row.title+".");
  }
  issues.push(...[...updated].filter(([id,v])=>v.severity>(old.get(id)?.severity??0)).map(([,v])=>v.message));
  return [...new Set(issues)];
}

export function isActionable(entry: AgendaItem) {
  return !entry.skipped && !entry.checked && !entry.blocked && entry.priority !== "reserved";
}
export function completionAction(entry: AgendaItem, value: boolean): StudyAction {
  return entry.lessonId ? {type:"mark", id:entry.lessonId, field: entry.kind === "homework" ? "homework" : "watched", value} : {type:"extra",id:entry.id,value};
}
export function transferAction(entry: AgendaItem, day: string): StudyAction | null {
  if (entry.checked || entry.skipped || entry.priority === "reserved") return null;
  return entry.kind === "webinar" && entry.lessonId ? {type:"schedule",id:entry.lessonId,day} : entry.kind === "homework" || entry.kind === "practice" ? {type:"moveBlock",id:entry.id,day} : null;
}
function validateStudyDay(date: string) {
  requireRule(date >= studyPlan.start && dayLimit(date) > 0, "Выбери учебный день. На выходные занятия не переносятся.");
}
function moveBlock(state: Workspace, id: string, date: string) {
  const entry = allAgenda(state).find(i => i.id === id);
  requireRule(entry && (entry.kind === "homework" || entry.kind === "practice"), "Этот блок переносится вместе с вебинаром.");
  requireRule(!entry.checked && !entry.skipped, "Выполненные и пропущенные блоки не переносятся.");
  validateStudyDay(date);
  if (entry.kind === "practice") {
    const review = matchingReview(state,id);
    if (review && practiceDate(state,review) <= date) {
      requireRule(!state.extras[review.id], "Разбор уже отмечен выполненным.");
      const next = homeworkDay(date);
      state.blockDates = {...state.blockDates,[review.id]:next};
    }
  }
  state.blockDates = {...state.blockDates, [id]:date};
}

// Only journalled time is included in the statistics. Imported YPT totals are authoritative for that day/subject.
export const sumSeconds = (parts: Record<string, number>) => Object.values(parts).reduce((sum,n) => sum+n,0);
const maxTimerSeconds = 24 * 3600;
export function timerParts(timer: ActiveTimer, now: number = Date.now()): Record<string,number> {
  const parts = {...timer.parts};
  let left = Math.min(Math.max(0,maxTimerSeconds-sumSeconds(parts)), timer.runningSince === null ? 0 : Math.max(0, Math.floor((now-timer.runningSince)/1000)));
  let cursor = timer.runningSince ?? now;
  while (left > 0) {
    const key = dateAt(new Date(cursor));
    const midnight = Date.parse(key + "T00:00:00+05:00") + 86400000;
    const count = Math.min(left, Math.max(1, Math.ceil((midnight-cursor)/1000)));
    parts[key] = (parts[key] ?? 0) + count;
    cursor += count * 1000;
    left -= count;
  }
  return parts;
}
export function elapsedTimer(timer: ActiveTimer, now: number = Date.now()) { return sumSeconds(timerParts(timer, now)); }
export function dayActual(state: Workspace, date: string): Record<PracticeSubject, number> {
  const result = {math:0,physics:0,russian:0,mixed:0};
  for (const session of Object.values(state.sessions ?? {})) {
    result[session.subject] += session.parts ? session.parts[date] ?? 0 : session.day === date ? session.seconds : 0;
  }
  for (const subject of practiceSubjects) {
    const imported = state.yptTotals?.[date]?.[subject];
    if (imported !== undefined) result[subject] = imported*60;
  }
  return result;
}
export function totalActual(state: Workspace, dates: string[]) {
  return dates.reduce((total,date)=>total+sumSeconds(dayActual(state,date)),0);
}
export function pendingReviews(state: Workspace, date: string) {
  return Object.values(state.weakTopics ?? {}).filter(t => t.due && t.due <= date).sort((a,b) => a.due!.localeCompare(b.due!));
}
export function studyProgress(entries: AgendaItem[]) {
  const blocks = entries.filter(i => i.priority==="required" && !i.skipped);
  const done = blocks.filter(i=>i.checked);
  return {total:blocks.length,done:done.length,minutes:blocks.reduce((n,i)=>n+i.minutes,0),doneMinutes:done.reduce((n,i)=>n+i.minutes,0)};
}
export function timerLabel(seconds: number) {
  const t = Math.max(0,Math.floor(seconds));
  return [Math.floor(t/3600),Math.floor((t%3600)/60),t%60].map(n=>String(n).padStart(2,"0")).join(":");
}
export function actualLabel(seconds: number) {
  return seconds > 0 && seconds < 60 ? "<1 мин" : minutesLabel(Math.floor(seconds/60));
}

function saveTopic(state: Workspace, topic: Topic, weekStart?: string) {
  const old = topicById(state, topic.id);
  requireRule(!old || old.subject === topic.subject, "Предмет существующей темы закреплён.");
  if (topic.lessonId) {
    requireRule(lessonById(state, topic.lessonId)?.subject === topic.subject, "Выбери вебинар из этого предмета.");
  }
  requireRule(!topic.gate || topic.lessonId, "Для открытия после ДЗ укажи вебинар.");
  requireRule(topic.tasks.some((task) => !task.review), "Добавь хотя бы одну задачу для первой попытки.");
  requireRule(!old || old.tasks.every((task) => topic.tasks.some((item) => item.id === task.id)), "Сохрани задачи, которые уже были в теме.");
  const other = allTopics(state).filter((entry) => entry.id !== topic.id).flatMap((entry) =>
    entry.tasks.map((task) => ({ ...task, subject: entry.subject })),
  );
  const presaved = Object.values(state.known).filter((entry) => entry.subject === topic.subject);
  for (const [index, task] of topic.tasks.entries()) {
    const taken = other.some((item) => item.id === task.id || (item.subject === topic.subject && duplicates(item, task)));
    requireRule(!taken, `Задача ${index + 1} уже есть в другой карточке. Добавь в комплект готовую тему.`);
    requireRule(!topic.tasks.slice(0, index).some((item) => item.id === task.id || duplicates(item, task)), `В комплекте повторяется задача ${index + 1}.`);
    const previouslyIncluded = old?.tasks.some((item) => item.id === task.id && item.code === task.code && item.prompt === task.prompt);
    requireRule(previouslyIncluded || !presaved.some((entry) => duplicates(entry, task)), `Задача ${index + 1} отмечена как знакомая.`);
  }
  state.topics[topic.id] = topic;
  if (weekStart) {
    const week = ensureWeek(state, weekStart);
    state.weeks[weekStart] = { ...week, topicIds: [...new Set([...week.topicIds, topic.id])] };
  }
}

export function applyAction(previous: Workspace, action: StudyAction, day: string, now: number = Date.now()): Workspace {
  const state = structuredClone(previous);
  switch (action.type) {
    case "mark": {
      const lesson = lessonById(state, action.id);
      requireRule(lesson, "Вебинар не найден.");
      requireRule(!excludedByFipiReview(lesson.id), "Запись исключена из учебного плана после сверки с ФИПИ.");
      requireRule(!state.skipped?.[lesson.id], "Сначала верни запись из подтверждённых повторов.");
      const marks = lessonMarks(state, lesson);
      if(action.field==="watched"&&action.value&&!marks.watched)requireRule(lessonPracticeReady(state,lesson.id),"Сначала отметь ДЗ по исходным темам практического вебинара.");
      if (action.field === "homework" && action.value) requireRule(marks.watched, "Сначала отметь просмотр вебинара.");
      state.marks[action.id] = { ...state.marks[action.id], [action.field]: action.value };
      state.completedAt ??= {};
      const blockId=(action.field==="watched"?"web-":"hw-")+action.id;
      if(action.value){if(!marks[action.field])state.completedAt[blockId]=day;}
      else delete state.completedAt[blockId];
      if (action.field === "watched" && !action.value) {state.marks[action.id].homework = false;delete state.completedAt["hw-"+action.id];}
      if (action.field === "homework" && action.value) {
        for (const topic of allTopics(state)) if (topic.lessonId === action.id) scheduleFirstReview(state, topic.id, day);
      }
      break;
    }
    case "extra":
      {
        const entry = getPractice(state, action.id);
        const pendingSlot = action.id.endsWith("-hw") && reserveById(action.id.slice(0, -3));
        requireRule(entry || (pendingSlot && state.reserveOutcome?.[pendingSlot.id] === "practiced"), "Учебный блок не найден.");
        if (action.value && entry) requireRule(practiceReady(state, entry), "Сначала отметь ДЗ к темам практикума.");
        state.completedAt ??= {};
        if(action.value&&!state.extras[action.id])state.completedAt[action.id]=day;
        if(!action.value)delete state.completedAt[action.id];
        state.extras[action.id] = action.value;
      }
      break;
    case "attempt": {
      const topic = topicById(state, action.topicId);
      requireRule(topic && topicReady(state, topic), "Сначала заверши вебинар и ДЗ.");
      requireRule(topic.tasks.some((task) => task.id === action.taskId), "Задача не найдена.");
      const old = state.attempts[action.taskId];
      const attempt: Attempt = { ...old, status: action.status, at: day };
      if (action.note) attempt.note = action.note;
      if (action.status === "error") {
        attempt.errorAt = day;
        const repeat = state.reviews[topic.id];
        state.reviews[topic.id] = { due: dueAfter(day, 1), stage: 0, weak: true, note: action.note || repeat?.note || "", log: repeat?.log ?? [] };
      }
      state.attempts[action.taskId] = attempt;
      const progress = topicProgress(state, topic);
      if (progress.total && progress.done === progress.total) scheduleFirstReview(state, topic.id, day);
      break;
    }
    case "review": {
      const topic = topicById(state, action.topicId);
      requireRule(topic && topicReady(state, topic), "Сначала заверши вебинар и ДЗ.");
      const repeat = state.reviews[topic.id] ?? { stage: 0, due: null, weak: false, note: "", log: [] };
      if (action.result === "queue") {
        state.reviews[topic.id] = { ...repeat, due: dueAfter(day, 1), stage: 0, weak: true, note: action.note ?? repeat.note };
        break;
      }
      requireRule(repeat.due, "Сначала добавь тему в очередь повторений.");
      requireRule(repeat.due <= day, "Эта проверка назначена на другой день.");
      if (action.result === "clean") requireRule(!repeat.log.some((entry) => entry.date === day && entry.result === "clean"), "Успешное повторение уже отмечено сегодня.");
      if (action.result === "clean" && action.taskId) {
        const task = topic.tasks.find((item) => item.id === action.taskId && item.review);
        requireRule(task && !taskKnown(state, topic, task), "Выбери новую задачу для повторения.");
        requireRule(state.attempts[task.id]?.status !== "done", "Эта задача для повторения уже решена.");
        state.attempts[task.id] = { ...state.attempts[task.id], status: "done", at: day };
      }
      const stage = action.result === "clean" ? repeat.stage + 1 : 0;
      const next = stage === 0 ? 1 : stage === 1 ? 7 : stage === 2 ? 14 : null;
      state.reviews[topic.id] = {
        due: next ? dueAfter(day, next) : null, stage, weak: stage === 0, note: action.note || repeat.note,
        log: [...repeat.log, { date: day, result: action.result }].slice(-24),
      };
      break;
    }
    case "week":
      ensureWeek(state, action.week.start);
      requireRule(action.week.topicIds.every((id) => topicById(state, id)), "Одна из тем больше не найдена.");
      state.weeks[action.week.start] = { ...action.week, topicIds: [...new Set(action.week.topicIds)] };
      break;
    case "topic":
      saveTopic(state, action.topic, action.weekStart);
      break;
    case "lesson":
      requireRule(!catalog.some((entry) => entry.id === action.lesson.id), "Запись уже есть в архиве.");
      requireRule(!allLessons(state).some((entry) => entry.id !== action.lesson.id && entry.subject === action.lesson.subject && fingerprint(entry.title) === fingerprint(action.lesson.title)), "Вебинар с таким названием уже добавлен.");
      requireRule(!/видеоконспект|разбор.*для\s+10\s*(?:-?го\s*)?класс/iu.test(action.lesson.title), "Выбери занятие из программы ЕГЭ.");
      state.lessons[action.lesson.id] = action.lesson;
      if (action.slotId) assignSlot(state, action.slotId, action.lesson, action.day);
      putLessonDay(state, action.lesson, action.day);
      break;
    case "schedule": {
      const lesson = lessonById(state, action.id);
      requireRule(lesson, "Вебинар не найден.");
      requireRule(!excludedByFipiReview(lesson.id), "Запись исключена из учебного плана после сверки с ФИПИ.");
      if (action.slotId) assignSlot(state, action.slotId, lesson, action.day);
      const assigned = Object.entries(state.assigned ?? {}).find(([, id]) => id === lesson.id);
      const opened = !action.day && assigned ? reserveById(assigned[0]) : undefined;
      if (opened && state.assigned) delete state.assigned[opened.id];
      putLessonDay(state, lesson, action.day);
      if (action.duration) state.durations = { ...state.durations, [lesson.id]: action.duration };
      break;
    }
    case "skip": {
      const lesson = lessonById(state, action.id);
      requireRule(lesson, "Вебинар не найден.");
      state.skipped ??= {};
      if (action.reason) {
        state.skipped[lesson.id] = action.reason;
      } else {
        delete state.skipped[lesson.id];
      }
      break;
    }
    case "reserve": {
      const slot = reserveById(action.id);
      requireRule(slot && (!state.assigned?.[action.id] || excludedByFipiReview(state.assigned[action.id])), "Окно уже заполнено вебинаром.");
      if (state.assigned?.[slot.id] && excludedByFipiReview(state.assigned[slot.id])) delete state.assigned[slot.id];
      requireRule(action.outcome !== "practiced" || slot.kind === "click", "Тема вебинара появится после публикации.");
      state.reserveOutcome ??= {};
      if (action.outcome === "open") {
        delete state.reserveOutcome[slot.id];
      } else {
        state.reserveOutcome[slot.id] = action.outcome;
      }
      state.completedAt ??= {};
      if(action.outcome==="practiced"){if(!state.completedAt[slot.id])state.completedAt[slot.id]=day;}
      else{delete state.completedAt[slot.id];delete state.completedAt[slot.id+"-hw"];}
      if (action.outcome !== "practiced") delete state.extras[slot.id + "-hw"];
      break;
    }
    case "note": {
      const entryId = action.id.replace(/^(web|hw)-/, "");
      requireRule(lessonById(state, entryId) || getPractice(state, entryId), "Блок для заметки не найден.");
      state.notes ??= {};
      if (action.note) state.notes[action.id] = { text: action.note, day };
      else delete state.notes[action.id];
      break;
    }
    case "moveBlock":
      moveBlock(state, action.id, action.day);
      break;
    case "customPractice": {
      const block = action.block;
      requireRule(!practiceById.has(block.id) && !slotById.has(block.id) && !lessonById(state,block.id), "ID уже используется.");
      requireRule(!state.extras[block.id], "Выполненный практикум не нужно менять.");
      validateStudyDay(block.day);
      state.customPractice = {...state.customPractice,[block.id]:block};
      if (state.blockDates) delete state.blockDates[block.id];
      break;
    }
    case "removePractice":
      requireRule(state.customPractice?.[action.id] && !state.extras[action.id], "Можно убрать только свой невыполненный практикум.");
      delete state.customPractice![action.id];
      if (state.blockDates) delete state.blockDates[action.id];
      break;
    case "timerStart": {
      if (state.timer?.id === action.id || state.sessions?.[action.id]) break;
      requireRule(!state.timer, "Сначала останови или сохрани текущий таймер.");
      if (action.entryId) {
        const entry = allAgenda(state).find(i => i.id === action.entryId);
        requireRule(entry && !entry.skipped && !entry.blocked && entry.priority !== "reserved", "Сначала открой доступный учебный блок.");
      }
      state.timer = {id:action.id,title:action.title,subject:action.subject,entryId:action.entryId,day,startedAt:now,runningSince:now,parts:{}};
      break;
    }
    case "timerControl": {
      const timer = state.timer;
      if (!timer || timer.id !== action.id) {
        requireRule(action.command === "stop" && !!state.sessions?.[action.id], "Этот таймер уже изменён на другом устройстве.");
        break;
      }
      if (action.command === "cancel") { state.timer = null; break; }
      if (action.command === "resume") {
        if (timer.runningSince === null) {
          requireRule(sumSeconds(timer.parts) < maxTimerSeconds, "Достигнут предел одной сессии — сохрани время.");
          timer.runningSince = now;
        }
        break;
      }
      timer.parts = timerParts(timer,now);
      timer.runningSince = null;
      if (action.command === "stop") {
        const seconds = sumSeconds(timer.parts);
        if (seconds) state.sessions = {...state.sessions,[timer.id]:{id:timer.id,title:timer.title,subject:timer.subject,day:timer.day,source:"timer",seconds,entryId:timer.entryId,parts:timer.parts}};
        state.timer = null;
        if (action.complete && timer.entryId) {
          const entry=allAgenda(state).find(i=>i.id===timer.entryId);
          requireRule(entry && !entry.skipped && !entry.blocked && entry.priority!=="reserved","Сохрани время отдельно: статус учебного блока изменился.");
          if (!entry.checked) return applyAction(state,completionAction(entry,true),day,now);
        }
      }
      break;
    }
    case "logTime": {
      const oldSession=state.sessions?.[action.id];
      if(action.insertOnly&&oldSession){
        requireRule(oldSession.title===action.title&&oldSession.subject===action.subject&&oldSession.day===action.day&&oldSession.seconds===action.minutes*60,"Эта запись уже существует с другими данными.");
        break;
      }
      requireRule(action.day <= day, "Укажи дату уже проведённого занятия.");
      requireRule(action.id !== state.timer?.id, "Этот ID занят активным таймером.");
      state.sessions = {...state.sessions,[action.id]:{id:action.id,title:action.title,subject:action.subject,entryId:action.entryId,day:action.day,seconds:action.minutes*60,source:"manual"}};
      break;
    }
    case "removeSession":
      if (state.sessions) delete state.sessions[action.id];
      break;
    case "yptTotal":
      requireRule(action.day <= day, "Итог YPT можно занести за сегодня или прошлый день.");
      requireRule(Object.values(action.totals).reduce((a,b)=>a+b,0) <= 1440, "Сумма времени по предметам не должна превышать 24 часа.");
      state.yptTotals ??= {};
      if (Object.keys(action.totals).length) state.yptTotals[action.day] = action.totals;
      else delete state.yptTotals[action.day];
      break;
    case "weakTopic": {
      const previousTopic = state.weakTopics?.[action.id];
      if(action.insertOnly&&previousTopic){
        requireRule(previousTopic.title===action.title&&previousTopic.subject===action.subject,"Тема с таким ID уже существует.");
        break;
      }
      const knowledgeKey=action.knowledgeKey===null?undefined:(action.knowledgeKey ?? previousTopic?.knowledgeKey);
      if(knowledgeKey)requireRule(knowledgeDefinitions.some(k=>k.id===knowledgeKey&&k.subject===action.subject),"Выбери тему этого предмета.");
      state.weakTopics = {...state.weakTopics,[action.id]:{id:action.id,subject:action.subject,title:action.title,note:action.note,entryId:action.entryId,knowledgeKey,created:previousTopic?.created ?? day,due:previousTopic ? previousTopic.due : dueAfter(day,1),stage:previousTopic?.stage ?? 0,log:previousTopic?.log ?? []}};
      break;
    }
    case "weakReview": {
      const topic = state.weakTopics?.[action.id];
      requireRule(topic, "Тема не найдена.");
      if (action.result === "archive") {topic.due=null; break;}
      if (action.result === "reopen") {topic.stage=0; topic.due=dueAfter(day,1); break;}
      requireRule(topic.due, "Верни тему в очередь повторения.");
      if (action.result === "snooze") {topic.due=dueAfter(day,1); break;}
      requireRule(!topic.log.some(l=>l.day===day && l.result==="clean") || action.result==="error", "Успешное повторение уже было сегодня.");
      topic.stage=action.result==="error" ? 0 : topic.stage+1;
      const delay=[1,3,7,14][topic.stage];
      topic.due=delay ? dueAfter(day,delay) : null;
      topic.log=[...topic.log,{day,result:action.result}].slice(-32);
      break;
    }
    case "mockResult":
      requireRule(action.result.day <= day, "Дата пробника ещё не наступила.");
      requireRule((action.result.taskScores??[]).every(t=>!t.topicKey||knowledgeDefinitions.some(k=>k.id===t.topicKey&&k.subject===action.result.subject)),"Проверь разделы заданий пробника.");
      state.mockResults={...state.mockResults,[action.result.id]:action.result};
      break;
    case "removeMock":
      if (state.mockResults) delete state.mockResults[action.id];
      break;
    case "lessonLink":
      requireRule(lessonById(state,action.id), "Вебинар не найден.");
      state.lessonLinks ??= {};
      if (action.url) state.lessonLinks[action.id]=action.url;
      else delete state.lessonLinks[action.id];
      break;
    case "bookmark":
      requireRule(lessonById(state,action.id), "Вебинар не найден.");
      state.bookmarks = {...state.bookmarks,[action.id]:action.value};
      break;
    case "appearance": {
      if(!action.onlyIfUnset||!isTheme(state.appearanceTheme))state.appearanceTheme=action.theme;
      break;
    }
    case "lessonFormat": {
      requireRule(lessonById(state,action.id),"Вебинар не найден.");
      state.lessonFormats??={};
      if(action.format==="auto")delete state.lessonFormats[action.id];else state.lessonFormats[action.id]=action.format;
      break;
    }
    case "lessonDifficulty": {
      requireRule(lessonById(state,action.id),"Вебинар не найден.");
      state.lessonDifficulty ??= {};
      if(action.level==="clear")delete state.lessonDifficulty[action.id];
      else state.lessonDifficulty[action.id]={level:action.level,day};
      break;
    }
    case "knowledge": {
      requireRule(knowledgeDefinitions.some(k=>k.id===action.id),"Раздел карты знаний не найден.");
      state.knowledge ??= {};
      if(action.level==="clear")delete state.knowledge[action.id];
      else {
        requireRule(action.level!=="independent"||action.evidence.trim().length>=3,"Укажи, как ты проверил навык: задачи, практикум или пробник.");
        state.knowledge[action.id]={level:action.level,day,evidence:action.evidence};
      }
      break;
    }
    case "mastery": {
      const lesson=lessonById(state,action.id);
      requireRule(lesson,"Вебинар не найден.");
      requireRule(!state.skipped?.[action.id]&&lessonMarks(state,lesson).watched&&lessonMarks(state,lesson).homework,"Сначала отметь просмотр и выполненное ДЗ.");
      const attempt=masteryAttemptSchema.safeParse({kind:action.kind,day,solved:action.solved,total:action.total,source:action.source});
      requireRule(attempt.success,"Укажи минимум пять новых задач для выборки или одну для повторной проверки.");
      const history=[...(state.mastery?.[action.id]??[]),attempt.data];
      requireRule(masteryHistorySchema.safeParse(history).success,"Проверь этап, срок (не менее 7 дней для повторения) и источник новых задач. Не используй прежнюю выборку.");
      state.mastery??={};
      state.mastery[action.id]=history;
      break;
    }
    case "replan":
    case "undoReplan":
    case "restoreBackup":
      throw new StudyRuleError("Используй подтверждённое изменение данных.");
    case "known":
      requireRule(!Object.values(state.known).some((entry) => entry.subject === action.entry.subject && duplicates(entry, action.entry)), "Эта задача уже есть в списке знакомых.");
      state.known[action.entry.id] = action.entry;
      break;
    case "removeKnown":
      delete state.known[action.id];
      break;
  }
  // Format corrections intentionally remain possible: a truthful classification
  // can reveal a conflict, which the calendar and planner then diagnose.
  if(["lesson","schedule","skip","reserve","moveBlock","customPractice","removePractice"].includes(action.type)){
    const ignored=action.type==="reserve"&&action.outcome==="open"?new Set([action.id,action.id+"-hw"]):undefined;
    const issues=calendarChangeIssues(previous,state,ignored);
    requireRule(!issues.length,issues[0]);
  }
  return state;
}
