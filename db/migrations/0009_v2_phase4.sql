CREATE TABLE "app"."drink_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"kind" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."lesson_progress" (
	"lesson_id" text PRIMARY KEY NOT NULL,
	"shown_on" date NOT NULL,
	"answered_on" date,
	"answer" integer,
	"correct" boolean,
	"times" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."reds_checks" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"answers" jsonb NOT NULL,
	"flags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."sweat_tests" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"activity_id" bigint,
	"before_kg" double precision NOT NULL,
	"after_kg" double precision NOT NULL,
	"fluid_ml" integer DEFAULT 0 NOT NULL,
	"minutes" integer NOT NULL,
	"temp_c" double precision,
	"rate_lph" double precision NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "drink_logs_date" ON "app"."drink_logs" USING btree ("date");