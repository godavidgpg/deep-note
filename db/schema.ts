import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const dailyAiUsage = sqliteTable('daily_ai_usage', {
  day: text('day').primaryKey(),
  requests: integer('requests').notNull().default(0),
  updatedAt: text('updated_at').notNull(),
});
