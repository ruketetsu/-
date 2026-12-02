import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addDays, allAgenda, dayLimit, dayLoad, emptyWorkspace, homeworkDay, lessonById, lessonClass,
  matchingProbe, monday, shifted, studyPlan, videoLoad,
} from "../lib/ignat-core";
import { upgradeCalendar } from "../lib/ignat-calendar-upgrade";

test("the December baseline covers the approved course, finite release dates and June revision", () => {
  const state = emptyWorkspace();
  const rows = allAgenda(state);
  const byId = new Map(rows.map(row => [row.id, row]));
  assert.equal(rows.length, byId.size);
  assert.equal(studyPlan.start, "2026-12-01");
  assert.equal(studyPlan.finish, "2027-06-19");
  assert.equal(rows.filter(row => row.day === studyPlan.start).length, 5);
  assert.equal(dayLoad(rows.filter(row => row.day === "2026-12-02")).total, 285);
  for (const day of ["2026-11-30", "2026-12-31", "2027-01-01", "2027-01-05"]) {
    assert(!rows.some(row => row.day === day));
  }
  const weeks = new Map<string, number>();
  for (const day of new Set(rows.map(row => row.day))) {
    const daily = rows.filter(row => row.day === day);
    const minutes = dayLoad(daily).total;
    assert(minutes <= Math.min(510, dayLimit(day)), day);
    assert(!videoLoad(daily).overloaded, day);
    const week = monday(day);
    weeks.set(week, (weeks.get(week) ?? 0) + minutes);
  }
  assert(Math.max(...weeks.values()) <= 3120);
  for (const row of rows) {
    assert(row.day >= studyPlan.start && row.day <= studyPlan.finish, row.id);
    if (row.kind === "webinar") {
      const lesson = lessonById(state, row.lessonId!)!;
      assert(!lesson.release || lesson.release <= row.day, row.id);
      assert.equal(byId.get("hw-" + lesson.id)?.day, homeworkDay(row.day), row.id);
      for (const dependency of lessonClass(lesson.id)?.requires ?? []) {
        assert(byId.get("hw-" + dependency)!.day <= row.day, row.id);
      }
    }
    const probe = matchingProbe(state, row.id);
    if (probe) assert.equal(row.day, homeworkDay(probe.day), row.id);
  }
  const mocks = rows.filter(row => /^mock-(math|physics|russian)-/.test(row.id));
  assert.equal(mocks.length, 24);
  assert(mocks.every(row => !shifted(row.day)));
  assert(byId.get("web-F013")!.day < byId.get("web-F014")!.day);
  for (const block of studyPlan.practice.filter(block => block.reviewLagDays)) {
    const dependencies = typeof block.requires === "string" ? [block.requires] : block.requires ?? [];
    for (const dependency of dependencies) {
      assert(addDays(byId.get("web-" + dependency)!.day, block.reviewLagDays!) <= block.day, block.id);
    }
  }
});

test("moving older calendar dates does not lose confirmed work, notes or a manual override", () => {
  const initial = emptyWorkspace();
  initial.curriculumVersion = 1;
  initial.schedule = { F006: "2026-11-30", K03: "2026-11-30", K04: "2027-03-20" };
  initial.blockDates = { "hw-F006": "2026-12-01", "practice-1": "2026-11-30" };
  initial.marks = { F006: { watched:true }, K03: { watched:true } };
  initial.extras = { return:true, "practice-1":true, "rus-0":true };
  initial.notes = { F006: { text:"Проверить ось y", day:"2026-12-01" } };
  const merged = upgradeCalendar(initial);
  const rows = allAgenda(merged);
  assert.equal(rows.filter(row => row.day === "2026-12-01" && row.checked).length, 5);
  assert.equal(rows.find(row => row.id === "hw-F006")?.day, "2026-12-02");
  assert.equal(rows.find(row => row.id === "web-K04")?.day, "2027-03-20");
  assert.deepEqual(merged.notes, initial.notes);
  assert.equal(upgradeCalendar(merged), merged);
});
