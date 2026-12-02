import previous from "./ignat-calendar-legacy.json";
import archivedPractice from "./ignat-practice-archive.json";
import { homeworkDay, lessonById, lessonMarks, studyPlan, type Workspace, type PracticeBlock } from "./ignat-core";
import { defaultPlannerPreferences } from "./ignat-planner-types";

function datesById(groups: Record<string,string>): Map<string,string> {
  return new Map(Object.entries(groups).flatMap(([day, ids]) =>
    ids.split(" ").map(id => [id,day] as const)));
}
const previousDefaults = datesById(previous.defaults);
const previousOverrides = datesById(previous.personalDates);
const knownPractice = new Map(studyPlan.practice.map(block => [block.id, block]));

/** Keep the dates of history and custom appointments. Replace only dates that
 * still belong to the former published calendar or its approved November shift.
 * This projection also works across reloads before the user's next write. */
export function upgradeCalendar(saved: Workspace): Workspace {
  if ((saved.curriculumVersion ?? 1) >= 3) return saved;
  const schedule = {...saved.schedule}, blockDates = {...saved.blockDates};
  const customPractice = {...saved.customPractice};
  const assigned = new Set(Object.values(saved.assigned ?? {}));
  const matchesOldDate = (id: string, day: string, fallback?: string) =>
    day === previousOverrides.get(id) || day === (previousDefaults.get(id) ?? fallback);

  for (const lesson of studyPlan.lessons) {
    const id = lesson.lessonId, videoId = "web-"+id, hwId = "hw-"+id;
    if (assigned.has(id) || saved.lessons[id] || !previousDefaults.has(videoId)) continue;
    const item = lessonById(saved,id);
    if (!item || saved.schedule[id] === null) continue;
    const marks = lessonMarks(saved,item);
    const oldDay = schedule[id] ?? previousDefaults.get(videoId)!;
    const oldHomework = blockDates[hwId] ?? homeworkDay(oldDay);
    if (lesson.day === studyPlan.start && matchesOldDate(videoId,oldDay)) {
      delete schedule[id];
      if (!marks.homework) delete blockDates[hwId];
    } else if (marks.watched || marks.homework || saved.completedAt?.[videoId] || saved.skipped?.[id]) {
      schedule[id] = oldDay;
      blockDates[hwId] = oldHomework;
    } else {
      if (schedule[id] && matchesOldDate(videoId,schedule[id]!)) delete schedule[id];
      if (blockDates[hwId] && matchesOldDate(hwId,blockDates[hwId],homeworkDay(oldDay))) delete blockDates[hwId];
    }
  }
  for (const slot of studyPlan.slots) {
    const id = slot.id, hwId = id+"-hw";
    if (saved.assigned?.[id]) continue;
    const oldDay = blockDates[id] ?? previousDefaults.get(id);
    if (!oldDay) continue;
    if (saved.reserveOutcome?.[id] || saved.extras[hwId]) {
      blockDates[id] = oldDay;
      blockDates[hwId] ??= homeworkDay(oldDay);
    } else {
      if (blockDates[id] && matchesOldDate(id,blockDates[id])) delete blockDates[id];
      if (blockDates[hwId] && matchesOldDate(hwId,blockDates[hwId],homeworkDay(oldDay))) delete blockDates[hwId];
    }
  }
  for (const [id, block] of knownPractice) {
    if (saved.customPractice?.[id]) continue;
    if (block.day === studyPlan.start && (!blockDates[id] || matchesOldDate(id,blockDates[id]))) delete blockDates[id];
    else if (saved.extras[id] && previousDefaults.has(id)) blockDates[id] ??= previousDefaults.get(id)!;
    else if (blockDates[id] && matchesOldDate(id,blockDates[id])) delete blockDates[id];
  }
  for (const archived of archivedPractice as PracticeBlock[]) {
    const id = archived.id;
    if (saved.extras[id] && !customPractice[id]) {
      customPractice[id] = {...archived, day:blockDates[id] ?? previousOverrides.get(id) ?? archived.day};
    }
  }
  const next:Workspace = {...saved, curriculumVersion:3, schedule, blockDates, customPractice};
  // Undo records describe the former baseline and are guarded by that calendar revision.
  delete next.replanUndo;
  if (next.plannerPreferences?.dailyMinutes === 660 && next.plannerPreferences.weeklyMinutes === 3240)
    next.plannerPreferences = {...defaultPlannerPreferences, includePastOptional:next.plannerPreferences.includePastOptional};
  return next;
}
