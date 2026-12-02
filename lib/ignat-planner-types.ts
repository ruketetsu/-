import { z } from "zod";

export const calendarDateSchema = z.string().regex(/^20\d\d-\d\d-\d\d$/).refine(date => {
  const parsed = new Date(date + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
});
export const planningPreferencesSchema = z.object({
  dailyMinutes: z.number().int().min(240).max(660),
  weeklyMinutes: z.number().int().min(1200).max(4200),
  includePastOptional: z.boolean(),
});
export const plannerSettingsSchema = planningPreferencesSchema.extend({ start: calendarDateSchema });
export type PlanningPreferences = z.infer<typeof planningPreferencesSchema>;
export type PlannerSettings = z.infer<typeof plannerSettingsSchema>;
export const defaultPlannerPreferences: PlanningPreferences = { dailyMinutes: 510, weeklyMinutes: 3120, includePastOptional: false };
export type PlanMove = { id: string; title: string; from: string; to: string; minutes: number; priority: "required" | "optional" | "reserved"; kind: string; subject: string };
export type DatePatch = { field: "schedule" | "blockDates"; key: string; had: boolean; before?: string | null; after: string };
export type PlanUndo = { id: string; day: string; changes: PlanMove[]; patch: DatePatch[]; previousPreferences?: PlanningPreferences };
