CREATE TABLE "app"."note_replies" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"note_code" text NOT NULL,
	"note_text" text NOT NULL,
	"reply" text NOT NULL,
	"response" text,
	"response_source" text,
	"resolved" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."supplement_logs" (
	"date" date NOT NULL,
	"item" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supplement_logs_date_item_pk" PRIMARY KEY("date","item")
);
--> statement-breakpoint
CREATE INDEX "note_replies_date" ON "app"."note_replies" USING btree ("date","note_code");