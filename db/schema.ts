import {sqliteTable,text,integer} from 'drizzle-orm/sqlite-core'
export const demos=sqliteTable('demos',{id:text('id').primaryKey(),version:integer('version').notNull(),state:text('state').notNull()})
