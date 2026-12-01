CREATE TABLE "app"."body_entries" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"source" text NOT NULL,
	"weight_kg" double precision,
	"muscle_kg" double precision,
	"fat_pct" double precision,
	"waist_cm" double precision,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."metric_snapshots" (
	"date" date PRIMARY KEY NOT NULL,
	"version" integer NOT NULL,
	"data" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."proposals" (
	"id" serial PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"date" date,
	"dedupe_key" text,
	"title" text NOT NULL,
	"body" text,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"runna_done" boolean,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "proposals_dedupe_key_unique" UNIQUE("dedupe_key")
);
--> statement-breakpoint
CREATE TABLE "app"."session_notes" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"session_ref" text,
	"kind" text NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"text" text,
	"reply" text,
	"reply_source" text,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "body_entries_date" ON "app"."body_entries" USING btree ("date");--> statement-breakpoint
CREATE INDEX "proposals_status" ON "app"."proposals" USING btree ("status","date");--> statement-breakpoint
CREATE INDEX "session_notes_date" ON "app"."session_notes" USING btree ("date");