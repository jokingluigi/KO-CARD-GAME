import {integer,jsonb,pgTable,text,timestamp} from 'drizzle-orm/pg-core';

/** 전장 설정만 저장한다. 카드·챔피언 정의와 보상 설정은 참조하지 않는다. */
export const battlefieldSettingsTable=pgTable('battlefield_settings',{
 id:text('id').primaryKey().default('global'),
 revision:integer('revision').notNull().default(0),
 rules:jsonb('rules').$type<unknown[]>().notNull(),
 updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
}).enableRLS();
