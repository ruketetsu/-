import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const studyWorkspaces = sqliteTable("study_workspaces", {
  userId: text("user_id").primaryKey(),
  revision: integer("revision").notNull(),
  document: text("document").notNull(),
});
