-- Rest of GT's usual foods list (GT wants everything they eat in the menu, each in the right place).
-- Adds "fuel" (before and during runs) and "drink" items. Per portion; "label" = from packaging, rest estimated.
-- Pre-run bagel and toast move from snacks to run fuel.
UPDATE "app"."menu_items" SET "slot" = 'fuel' WHERE "title" IN ('Pre-run bagel with honey', 'Pre-run toast or sourdough with honey') AND "slot" = 'snack';
--> statement-breakpoint
INSERT INTO "app"."menu_items" ("slot", "title", "details", "carbs_g", "protein_g", "fat_g", "kcal")
SELECT v.* FROM (VALUES
  -- Breakfast
  ('breakfast', 'Kefir protein pot, blueberries and honey', 'Biotiful Kefir Protein 250 g, no banana. Easy days', 37, 31, 4, 270),
  -- Run fuel
  ('fuel', 'Lucozade Sport 500 ml', 'Sipped in the warm-up; before long runs', 32, 0, 0, 140),
  ('fuel', 'SiS Beta Fuel gel', 'Long runs, every ~35 min. Building to 60-90 g carbs an hour', 40, 0, 0, 160),
  ('fuel', 'Electrolyte tab in water', '400-600 ml an hour on long runs', 1, 0, 0, 10),
  (NULL, 'Medjool dates ×2', 'Before long runs, or after dinner', 36, 1, 0, 130),
  -- Drinks
  ('drink', 'Flat white, whole milk', 'Kiss the Hippo. Up to 3 a day, none after 2 pm', 9, 6, 6, 120),
  ('drink', 'Kefir drink 250 ml', NULL, 12, 9, 5, 140),
  ('drink', 'Pint of lager', 'Weekends. 1-2 max the night before a long run', 13, 2, 0, 200),
  ('drink', 'Glass of wine', '175 ml', 4, 0, 0, 160),
  -- Lunch
  ('lunch', 'Atis Seiz''a Caesar + blackened chicken + easy peeler', 'Lower carb (estimate): rest days', 28, 36, 30, 580),
  -- Snacks
  ('snack', 'Easy peeler', NULL, 8, 1, 0, 35),
  ('snack', 'Ember beef biltong 25 g', NULL, 1, 13, 2, 80),
  ('snack', 'Skyr 150 g', NULL, 6, 16, 0, 95),
  ('snack', 'Biotiful Kefir Protein pot 250 g', 'Label', 9, 30, 3, 166),
  ('snack', 'Lindahls protein cottage cheese 150 g', NULL, 5, 18, 3, 120),
  ('snack', 'Babybel Light', NULL, 0, 5, 3, 42),
  ('snack', 'Apple', NULL, 17, 0, 0, 70),
  ('snack', 'Kallo plain rice cake', 'Each', 6, 1, 0, 28),
  ('snack', 'Kallo dark chocolate rice cake thin', 'Each (label)', 7, 1, 3, 60),
  ('snack', 'Honey, 1 tbsp', NULL, 17, 0, 0, 60),
  ('snack', 'Propercorn Sweet & Salty 30 g', NULL, 19, 2, 5, 135),
  ('snack', 'Cadbury Pick Up', 'Worth checking the label for a nut warning', 18, 2, 7, 135),
  ('snack', 'Lindt Excellence sea salt dark, 10 g', 'Label', 5, 1, 4, 53),
  ('snack', 'M&S 10% Greek yoghurt 100 g', 'Label', 4, 6, 10, 134),
  -- Dinner building blocks and extras
  ('dinner', 'Chicken breast or thighs ~150 g', 'Protein only: add a starch', 0, 45, 9, 250),
  ('dinner', 'Mowi salmon fillet ~120 g', 'Protein only. Oily fish', 0, 25, 16, 250),
  ('dinner', 'Sea bass fillets ×2 (~180 g)', 'Protein only', 0, 36, 6, 200),
  ('dinner', 'Daylesford 5% beef mince 150 g', 'Protein only', 0, 31, 8, 190),
  ('dinner', 'Eggs ×2', NULL, 1, 12, 10, 140),
  ('dinner', 'Tuna steak ~150 g', 'Protein only', 0, 40, 2, 180),
  ('dinner', 'Canned tuna, 1 tin', 'Protein only', 0, 25, 1, 110),
  ('dinner', 'Rice or pasta, 1 fist', '~150 g cooked. 1 fist on easy days, 2-3 on quality days', 42, 6, 1, 200),
  ('dinner', 'Potatoes, 1 fist', '~150 g', 26, 3, 0, 115),
  ('dinner', 'Homemade veg soup, a bowl', 'Broccoli, cauliflower, onion, carrot', 10, 4, 1, 80),
  ('dinner', 'Grapes ~100 g', NULL, 17, 1, 0, 70),
  ('dinner', '90% dark chocolate, 10 g', NULL, 2, 1, 5, 60),
  -- Eating out (rough estimates, they vary a lot)
  ('dinner', 'Pasta Evangelists', 'Rough estimate. Friday, before the long run', 95, 30, 25, 750),
  ('dinner', 'Miznon', 'Rough estimate. Friday, before the long run', 90, 40, 30, 800),
  ('dinner', 'Saturday dinner out', 'Rough estimate. Edit the numbers when you log', 90, 45, 40, 950),
  ('lunch', 'Sunday roast', 'Rough estimate', 80, 50, 40, 900),
  ('lunch', 'Client lunch, steakhouse', 'Rough estimate. Then a lighter, carb-led dinner', 40, 70, 60, 1000)
) AS v("slot", "title", "details", "carbs_g", "protein_g", "fat_g", "kcal")
WHERE NOT EXISTS (SELECT 1 FROM "app"."menu_items" m WHERE m."title" = v."title");
