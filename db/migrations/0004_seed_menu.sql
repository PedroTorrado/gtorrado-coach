-- GT's usual meals (from "GT's usual foods menu", 25 Nov 2026), reviewed and trimmed.
-- Per usual portion. "label" values are from packaging; the rest are estimates (±10-15%).
-- A fist of cooked rice or pasta is taken as ~150 g: ~200 kcal, 6 g protein, 42 g carbs.
-- Only seeds an empty menu, so it never duplicates or brings back items GT has removed.
INSERT INTO "app"."menu_items" ("slot", "title", "details", "carbs_g", "protein_g", "fat_g", "kcal")
SELECT v.* FROM (VALUES
  -- Breakfast (after the morning run)
  ('breakfast', 'Protein porridge, skyr, blueberries and honey', 'Quaker Oat So Simple Protein sachet + 190 ml milk, 90 g skyr, 80 g blueberries, 1 tbsp honey', 60, 26, 5, 400),
  ('breakfast', 'Protein porridge + 2 toast with honey', 'Hard days: the porridge combo plus 2 slices of toast and honey, to close the carb gap', 115, 33, 7, 660),
  ('breakfast', 'Kefir protein pot, blueberries, honey and banana', 'Biotiful Kefir Protein 250 g (label 166 kcal, 30 g protein)', 62, 31, 4, 375),
  ('breakfast', 'Mango Sunrise shake 500 ml', 'Natural Fitness Food (label). Busy mornings', 44, 39, 9, 423),
  ('breakfast', 'Long-run breakfast: toast, honey, banana and 2 dates', '45-60 min before the long run. Sip a Lucozade Sport in the warm-up for another ~32 g', 116, 8, 2, 495),
  -- Pre-run and snacks
  ('snack', 'Pre-run bagel with honey', 'New York Bakery Co plain bagel + 1 tbsp honey, ~30 min before tempo or intervals', 62, 9, 2, 290),
  ('snack', 'Pre-run toast or sourdough with honey', '2 slices + honey. Bagel alternative', 55, 7, 2, 260),
  ('snack', 'Rice cakes and honey', '4 Kallo plain rice cakes + 1 tbsp honey. Snack or before an easy run', 41, 3, 1, 170),
  ('snack', 'Pre-gym snack: rice cakes, honey, banana and biltong', '4 rice cakes + honey + banana + 25 g Ember biltong. Hard days, 4-5 pm', 67, 17, 3, 355),
  ('snack', 'Skyr 150 g and a banana', 'Easy days, 4-5 pm', 31, 17, 0, 200),
  ('snack', 'Protein cottage cheese and an apple', 'Lindahls 150 g + apple', 22, 18, 3, 190),
  ('snack', 'Sardines on 2 Ryvita', 'M&S sardines in olive oil. Counts as oily fish', 13, 22, 13, 270),
  (NULL, 'Banana', NULL, 25, 1, 0, 105),
  -- Office lunches (each with the usual easy peeler)
  ('lunch', 'Farmer J harissa chicken, 2 bases + easy peeler', 'Rice, grains or sweet potato + veg. Best hard-day lunch', 108, 41, 25, 835),
  ('lunch', 'Atis Blackened Chicken Grains + easy peeler', 'Label 877 kcal. High carb but 40 g fat: on hard days add a banana', 92, 45, 41, 912),
  ('lunch', 'Leon black bean box + chicken + easy peeler', 'Label. 12 g fibre: not the day before a long run', 84, 40, 23, 727),
  ('lunch', 'Joe''s Club + extra chicken + easy peeler', 'Joe & the Juice (label). Moderate carbs: easy days', 52, 40, 24, 585),
  ('lunch', 'Atis Blackened Chicken Caesar wrap + easy peeler', 'Label. Moderate carbs: easy days', 53, 34, 27, 603),
  -- Dinners at home (~9-9:30 pm, with soup and veg)
  ('dinner', 'Beef bolognese, 2 fists of pasta', 'Daylesford 5% mince 150 g, parmesan, plus soup and veg. Easy days', 112, 57, 16, 830),
  ('dinner', 'Beef bolognese, 3 fists of pasta, grapes and dates', 'Quality and pre-long-run days: bolognese plus soup, ~100 g grapes, 2 Medjool dates', 207, 64, 17, 1230),
  ('dinner', 'Beef chilli, rice and black beans', '2 fists of rice, plus soup and veg. Beans are high fibre: not the night before a long run', 130, 55, 13, 880),
  ('dinner', 'Salmon and rice, 2 fists', 'Mowi fillet ~120 g, plus soup and veg. Oily fish', 104, 40, 18, 770),
  ('dinner', 'Salmon and rice, 3 fists, grapes and dates', 'Night before the long run: low fibre and carb-heavy', 201, 46, 19, 1170),
  ('dinner', 'Sea bass and potatoes', '2 fillets (~180 g), ~300 g potatoes, plus soup and veg. Lower carb: add bread on hard days', 68, 49, 12, 595),
  ('dinner', 'Chicken and sweet potato', '~150 g chicken, ~300 g sweet potato, plus soup and veg', 76, 57, 15, 675),
  ('dinner', 'Chicken, dhal and rice', '~150 g chicken, a bowl of dhal, 1 fist of rice, veg', 95, 70, 15, 780),
  ('dinner', 'Takeaway pizza (Friday)', 'A whole simple pizza, e.g. margherita. Good the night before the long run. Avoid pesto (often has nuts)', 110, 35, 28, 850)
) AS v("slot", "title", "details", "carbs_g", "protein_g", "fat_g", "kcal")
WHERE NOT EXISTS (SELECT 1 FROM "app"."menu_items");
