CREATE TABLE "app"."run_checkins" (
	"activity_id" bigint PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"kind" text,
	"minutes" integer,
	"km" double precision,
	"data" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."meal_logs" ADD COLUMN "plan_status" text;--> statement-breakpoint
CREATE INDEX "run_checkins_date" ON "app"."run_checkins" USING btree ("date");