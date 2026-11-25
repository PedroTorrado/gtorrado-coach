CREATE TABLE "app"."menu_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"slot" text,
	"title" text NOT NULL,
	"details" text,
	"carbs_g" integer,
	"protein_g" integer,
	"fat_g" integer,
	"kcal" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."meal_logs" ADD COLUMN "fat_g" integer;--> statement-breakpoint
ALTER TABLE "app"."meal_logs" ADD COLUMN "kcal" integer;--> statement-breakpoint
ALTER TABLE "app"."meal_logs" ADD COLUMN "menu_item_id" integer;