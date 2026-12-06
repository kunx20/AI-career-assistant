import { relations } from 'drizzle-orm';
import {
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type {
  ResumeContent,
  ResumeAnalysisReport,
} from '../lib/schemas.ts';

// 1. User — connects Firebase Auth login to PostgreSQL data
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. Profile — user career profile (1--1 with User)
export const profiles = pgTable('profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  fullName: text('full_name').default('').notNull(),
  phone: text('phone').default('').notNull(),
  education: text('education').default('').notNull(),
  skills: jsonb('skills').$type<string[]>().default([]).notNull(),
  experience: text('experience').default('').notNull(),
  linkedin: text('linkedin').default('').notNull(),
  github: text('github').default('').notNull(),
  targetRole: text('target_role').default('').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 3. Resume — BUILT or UPLOADED, stored in one common 7-section shape
export const resumes = pgTable('resumes', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').default('Untitled Resume').notNull(),
  source: text('source').notNull(), // 'BUILT' | 'UPLOADED'
  content: jsonb('content').$type<ResumeContent>().notNull(),
  fileUrl: text('file_url'),
  extractedText: text('extracted_text'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 4. ResumeAnalysis — ATS score + structured analysis report
export const resumeAnalyses = pgTable('resume_analyses', {
  id: serial('id').primaryKey(),
  resumeId: integer('resume_id')
    .references(() => resumes.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  atsScore: integer('ats_score').notNull(),
  report: jsonb('report').$type<ResumeAnalysisReport>().notNull(),
  modelName: text('model_name').default('gemini-4-hydrogen').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5. SkillGapAnalysis — what the user has and lacks for a target role
export const skillGapAnalyses = pgTable('skill_gap_analyses', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  resumeId: integer('resume_id').references(() => resumes.id, {
    onDelete: 'set null',
  }),
  targetRole: text('target_role').notNull(),
  existingSkills: jsonb('existing_skills').$type<string[]>().default([]).notNull(),
  missingSkills: jsonb('missing_skills').$type<string[]>().default([]).notNull(),
  recommendedSkills: jsonb('recommended_skills').$type<string[]>().default([]).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 6. Roadmap — personalised career roadmap (ACTIVE or ARCHIVED)
export const roadmaps = pgTable('roadmaps', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  skillGapId: integer('skill_gap_id').references(() => skillGapAnalyses.id, {
    onDelete: 'set null',
  }),
  status: text('status').default('ACTIVE').notNull(), // 'ACTIVE' | 'ARCHIVED'
  targetRole: text('target_role').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 7. RoadmapItem — individual step inside a roadmap; progress computed in code
export const roadmapItems = pgTable('roadmap_items', {
  id: serial('id').primaryKey(),
  roadmapId: integer('roadmap_id')
    .references(() => roadmaps.id, { onDelete: 'cascade' })
    .notNull(),
  phaseNumber: integer('phase_number').notNull(),
  phaseTitle: text('phase_title').notNull(),
  itemOrder: integer('item_order').notNull(),
  title: text('title').notNull(),
  description: text('description').default('').notNull(),
  status: text('status').default('NOT_STARTED').notNull(), // 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED'
  completedAt: timestamp('completed_at'),
});

// 8. ChatMessage — AI Career Guide conversation history
export const chatMessages = pgTable('chat_messages', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(), // 'USER' | 'ASSISTANT'
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 9. Company — real curated directory (AI cannot invent companies)
export const companies = pgTable('companies', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  industry: text('industry').notNull(),
  location: text('location').notNull(),
  careerPageUrl: text('career_page_url').notNull(),
  roles: jsonb('roles').$type<string[]>().default([]).notNull(),
});

// 10. CompanySuggestion — matched company from Company table with AI reason
export const companySuggestions = pgTable('company_suggestions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  companyId: integer('company_id')
    .references(() => companies.id, { onDelete: 'cascade' })
    .notNull(),
  reason: text('reason').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(profiles, { fields: [users.id], references: [profiles.userId] }),
  resumes: many(resumes),
  skillGapAnalyses: many(skillGapAnalyses),
  roadmaps: many(roadmaps),
  chatMessages: many(chatMessages),
  companySuggestions: many(companySuggestions),
}));

export const resumesRelations = relations(resumes, ({ one, many }) => ({
  user: one(users, { fields: [resumes.userId], references: [users.id] }),
  analyses: many(resumeAnalyses),
}));

export const roadmapsRelations = relations(roadmaps, ({ one, many }) => ({
  user: one(users, { fields: [roadmaps.userId], references: [users.id] }),
  items: many(roadmapItems),
}));

export const roadmapItemsRelations = relations(roadmapItems, ({ one }) => ({
  roadmap: one(roadmaps, { fields: [roadmapItems.roadmapId], references: [roadmaps.id] }),
}));

export const companySuggestionsRelations = relations(companySuggestions, ({ one }) => ({
  user: one(users, { fields: [companySuggestions.userId], references: [users.id] }),
  company: one(companies, { fields: [companySuggestions.companyId], references: [companies.id] }),
}));

