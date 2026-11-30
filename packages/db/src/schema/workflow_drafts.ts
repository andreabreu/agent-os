import { index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { agents } from "./agents.js";
import { companies } from "./companies.js";
import { workflowVersions } from "./workflow_versions.js";
import { workflows } from "./workflows.js";

export const workflowDrafts = pgTable(
  "workflow_drafts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    workflowId: uuid("workflow_id").notNull().references(() => workflows.id, { onDelete: "cascade" }),
    spec: jsonb("spec").$type<unknown>().notNull(),
    layout: jsonb("layout").$type<Record<string, unknown>>().notNull(),
    baseVersionId: uuid("base_version_id").references(() => workflowVersions.id, { onDelete: "set null" }),
    revision: integer("revision").notNull().default(1),
    updatedByUserId: text("updated_by_user_id"),
    updatedByAgentId: uuid("updated_by_agent_id").references(() => agents.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    workflowUq: uniqueIndex("workflow_drafts_workflow_uq").on(table.workflowId),
    companyIdx: index("workflow_drafts_company_idx").on(table.companyId),
  }),
);
