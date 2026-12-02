import type { Workspace } from "./ignat-core";
import { knowledgeDefinitions } from "./ignat-knowledge-data";

/** Recommend what to do inside a dated practice window using only recorded evidence. */
export function adaptivePracticeDetail(
  state: Workspace, subject: "math" | "physics" | "russian", day: string,
  detail: string, kind: "click" | "russian",
): string {
  const latest = Object.values(state.mockResults ?? {})
    .filter(result => result.subject === subject && result.kind === "full" && result.day <= day)
    .sort((a, b) => b.day.localeCompare(a.day) || b.id.localeCompare(a.id))[0];
  const weak = Object.values(state.weakTopics ?? {})
    .filter(topic => topic.subject === subject && topic.created <= day && topic.due)
    .sort((a, b) => a.due!.localeCompare(b.due!) || a.created.localeCompare(b.created))[0];
  const error = latest?.taskScores?.filter(t => t.status === "checked" && t.earned < t.max)
    .sort((a, b) => (b.max - b.earned) - (a.max - a.earned))[0];
  const errorName = error && knowledgeDefinitions.find(d => d.id === error.topicKey && d.subject === subject)?.title;
  const focus = weak?.title ?? (error ? "задание №" + error.number + (errorName ? " · " + errorName : "") : "");
  if (kind === "click") {
    if (!focus) return detail;
    return "По журналу и результатам пробников приоритет — " + focus +
      ". Выбери соответствующий разбор «Щелчка» или реши новые задачи по этой теме самостоятельно в этом окне. После попытки проверь оформление. " + detail;
  }
  if (latest?.score !== undefined && latest.score < 70) {
    return "Последний полный пробник — " + latest.score + " баллов. В этом блоке отработай " +
      (focus || "задание, где потеряно больше всего баллов по проверенной работе") +
      ". Разбери причину и реши свежий пример. Следующая точка контроля — очередной пробник.";
  }
  if (latest?.score !== undefined) {
    return "Последний полный пробник — " + latest.score + " баллов. Поддерживающая практика на 70+: " +
      (focus ? "вернись к теме «" + focus + "» и проверь её на новом примере. " : "") + detail;
  }
  return focus ? "Приоритет по твоим записям — " + focus + ". Проверь его на новом примере в этом блоке. " + detail : detail;
}
