CREATE TABLE "app"."hevy_exercise_map" (
	"plan_name" text PRIMARY KEY NOT NULL,
	"hevy_title" text NOT NULL,
	"template_id" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."hevy_workouts" (
	"id" text PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"title" text NOT NULL,
	"start_time" timestamp with time zone NOT NULL,
	"data" jsonb NOT NULL,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "hevy_workouts_date" ON "app"."hevy_workouts" USING btree ("date");