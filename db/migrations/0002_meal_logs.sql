CREATE TABLE "app"."meal_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"slot" text NOT NULL,
	"title" text NOT NULL,
	"details" text,
	"carbs_g" integer,
	"protein_g" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "meal_logs_date" ON "app"."meal_logs" USING btree ("date");