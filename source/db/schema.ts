import { integer, sqliteTable, text, primaryKey } from 'drizzle-orm/sqlite-core';
export const revisions=sqliteTable('revisions',{
 workspace:text('workspace').notNull(),version:integer('version').notNull(),state:text('state').notNull(),event:text('event').notNull(),previousHash:text('previous_hash').notNull(),hash:text('hash').notNull(),createdAt:text('created_at').notNull()
},t=>[primaryKey({columns:[t.workspace,t.version]})]);
