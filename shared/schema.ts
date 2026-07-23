import { pgTable, text, serial, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const sessions = pgTable("sessions", {
  id: serial("id").primaryKey(),
  difficulty: text("difficulty").notNull(),
  duration: integer("duration").notNull(),
  bpm: integer("bpm").notNull(),
  song: text("song").notNull().default(""),
  score: integer("score").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertSessionSchema = createInsertSchema(sessions).omit({ id: true, createdAt: true });

export type Session = typeof sessions.$inferSelect;
export type InsertSession = z.infer<typeof insertSessionSchema>;

export type CreateSessionRequest = InsertSession;
export type SessionResponse = Session;
export type SessionsListResponse = Session[];
