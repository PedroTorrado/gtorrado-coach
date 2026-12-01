// Short coaching cues for each exercise in GT's plan and the home sessions: how to do it, one tip, and why a marathoner bothers.
export type Guide = { name: string; how: string; tip: string; why: string };

const G: [RegExp, Omit<Guide, "name">][] = [
  [/warm-?up.*(lateral|clam)|lateral band walks/i, {
    how: "Band above the knees. Small side steps with soft knees, 10-15 each way. Then clamshells lying on your side, and leg swings front-to-back and side-to-side.",
    tip: "Keep tension in the band the whole time: feet never come fully together.",
    why: "Wakes up the glutes that keep your knees and pelvis steady on every stride.",
  }],
  [/hip abduction/i, {
    how: "Sit tall, push the pads out slowly, hold a second, return under control.",
    tip: "Light weight: this is to switch the glutes on, not to tire them.",
    why: "Primes the side glutes before hip thrusts, and those muscles stop your knee collapsing inwards when you run.",
  }],
  [/^warm-?up/i, {
    how: "5-8 minutes: easy bike or row, then a few bodyweight squats, lunges and leg swings.",
    tip: "You should be warm and loose, not tired.",
    why: "Warm muscles move better and the first heavy set feels safer.",
  }],
  [/single-leg balance/i, {
    how: "Stand on one leg, knee soft, for 30 seconds. Once that's easy, close your eyes, then stand on a cushion or folded towel. Do the left side first.",
    tip: "Small wobbles at the ankle are the point: let the ankle do the work, don't grab with the hip.",
    why: "After an ankle sprain the joint's balance sense drops, and that's what makes the next sprain likely. A few minutes each session retrains it.",
  }],
  [/eversion/i, {
    how: "Sit with a band looped round the outside of your foot and anchored to the side. Turn the sole of the foot outwards against the band, hold 1 s, return slowly.",
    tip: "Only the ankle moves: keep the knee and hip still.",
    why: "These muscles (the peroneals) stop the ankle rolling inwards. They're weakened by every sprain, so the left side needs them most.",
  }],
  [/hop and stick/i, {
    how: "Small hop forwards on one leg, land softly and hold still for 2 seconds. Then sideways, then backwards.",
    tip: "A quiet landing with the knee over the toes. If you wobble a lot, make the hop smaller.",
    why: "Sprains happen on landing. This trains the ankle to catch you, which balance on the spot can't.",
  }],
  [/tibialis/i, {
    how: "Back against a wall, heels about a foot out. Lift your toes towards your shins, then lower slowly.",
    tip: "Slow on the way down. 15-20 reps should burn at the front of the shin.",
    why: "Strengthens the front of the shin, which steadies the ankle and protects against shin splints.",
  }],
  [/pogo/i, {
    how: "Stand on one leg, stiff ankle, bounce quickly on the ball of the foot. Short ground contact, like the floor is hot.",
    tip: "Height doesn't matter, speed off the ground does. Stop the set when it gets slow.",
    why: "Trains the Achilles and calf to act like a spring, which is free speed late in a marathon.",
  }],
  [/bound/i, {
    how: "Exaggerated running strides: drive the knee up, push off hard, land and go again. Walk back between sets.",
    tip: "Land under your hips, not out in front.",
    why: "Builds power and stride length with the same pattern as running.",
  }],
  [/back squat|squat \(barbell\)|^squat/i, {
    how: "Bar on your upper back, feet shoulder-width. Brace, sit down between your hips until thighs are about parallel, then drive up.",
    tip: "Big breath and brace before each rep. Knees track over toes.",
    why: "The main strength lift for your legs: stronger quads and glutes mean each stride costs less at marathon pace.",
  }],
  [/bulgarian|split squat/i, {
    how: "Back foot on a bench or sofa, front foot a big step forward. Lower until the back knee nearly touches, push through the front heel.",
    tip: "Still learning it: bodyweight or light dumbbells first, 3 reps in reserve. Slight forward lean is fine; go slow on the way down and stop if the front knee caves in.",
    why: "Single-leg strength, like running, and it shows up any left-right imbalance.",
  }],
  [/step-?up/i, {
    how: "Whole foot on a knee-height box. Push through that heel to stand tall, then lower slowly. Don't push off the back foot.",
    tip: "Control the way down: count two seconds.",
    why: "Single-leg strength in a running-like position, and it protects the knees on hills.",
  }],
  [/calf raise/i, {
    how: "Rise onto the balls of your feet as high as you can, pause a second, lower slowly below the step if you can.",
    tip: "Full range and slow: no bouncing.",
    why: "Calves take several times your bodyweight each stride. Strong calves and Achilles are the best defence against the classic runner injuries.",
  }],
  [/copenhagen/i, {
    how: "Side plank with your top leg on a bench (knee for easier, foot for harder) and the bottom leg hanging. Lift the hips into a straight line and hold.",
    tip: "Start with the knee on the bench if you feel your groin straining.",
    why: "Strengthens the inner thigh (adductors), which cuts groin injuries as mileage climbs.",
  }],
  [/hip thrust|glute bridge/i, {
    how: "Upper back on a bench (or the machine pad), feet flat. Drive the hips up until your body is a straight line, squeeze the glutes for a second, lower.",
    tip: "Chin tucked, ribs down: the movement comes from the hips, not the lower back.",
    why: "The glutes are your main running engine, and strong ones take load off the hamstrings and lower back.",
  }],
  [/leg curl/i, {
    how: "One leg at a time. Curl the pad towards your glutes, pause, lower slowly over 2-3 seconds.",
    tip: "The slow lowering is the important part: don't let the weight drop.",
    why: "Hamstrings that are strong when lengthening are the best protection against hamstring strains at speed.",
  }],
  [/back extension/i, {
    how: "Hips on the pad, hinge forward with a flat back, then rise until your body is straight. No arching past straight.",
    tip: "Squeeze the glutes at the top. Hold a plate when 12 is easy.",
    why: "Strengthens the lower back and glutes that hold your posture late in a long run.",
  }],
  [/incline.*press/i, {
    how: "Bench at about 30°. Press the dumbbells up over your chest, lower them to the sides of your chest with elbows about 45° from your body.",
    tip: "Shoulder blades squeezed back and down on the bench throughout.",
    why: "Upper-body strength keeps your arm drive and posture strong when you're tired.",
  }],
  [/bench press/i, {
    how: "Eyes under the bar, feet planted, shoulder blades pinched. Lower to mid-chest, press back up.",
    tip: "Leave 1-2 reps in reserve on the heavy set. Use a spotter or safeties.",
    why: "Keeps overall strength up, and supports bone health while running volume is high.",
  }],
  [/shoulder press/i, {
    how: "Seated or standing, dumbbells at shoulder height. Press straight up, lower to the start.",
    tip: "Ribs down: don't lean back to finish the rep.",
    why: "Strong shoulders help you hold your arm swing and posture in the last miles.",
  }],
  [/pulldown/i, {
    how: "Grip a little wider than shoulders. Pull the bar to the top of your chest by driving the elbows down, then let it up slowly.",
    tip: "Lean back only slightly. Think elbows to back pockets.",
    why: "Strengthens the upper back for good running posture.",
  }],
  [/pull-?ups?/i, {
    how: "Hang with straight arms, pull until your chin is over the bar, lower all the way down under control.",
    tip: "Stop one rep short of failure. Use a band if you can't get the reps.",
    why: "Back strength that keeps you upright when you're fatigued.",
  }],
  [/row/i, {
    how: "One hand and knee on a bench, back flat. Pull the dumbbell to your hip, pause, lower slowly.",
    tip: "Pull with the elbow, not the hand, and don't twist the torso.",
    why: "Balances all the pressing and builds the upper back that holds posture late in a race.",
  }],
  [/preacher curl|curl/i, {
    how: "Upper arms on the pad, curl the bar up, lower slowly to almost straight.",
    tip: "Don't drop the bar at the bottom: control it.",
    why: "Accessory work: arms that don't tire help a strong arm swing.",
  }],
  [/triceps|pushdown/i, {
    how: "Elbows pinned to your sides, push the rope down and spread it apart at the bottom, return slowly.",
    tip: "Only the forearms move.",
    why: "Accessory work for balanced, injury-resistant arms and shoulders.",
  }],
  [/rear delt|reverse fly/i, {
    how: "Chest on the pad, arms slightly bent. Open the arms out wide, squeeze the upper back, return slowly.",
    tip: "Light weight and slow. Feel it at the back of the shoulders.",
    why: "Counters hunching forward, which helps posture on long runs.",
  }],
  [/pallof/i, {
    how: "Band or cable at chest height, stand side-on. Press your hands straight out, hold 2 seconds without letting the band twist you, bring them back.",
    tip: "Hips and shoulders stay square: the point is to resist the rotation.",
    why: "Anti-rotation core strength keeps your trunk steady so leg power isn't wasted late in a race.",
  }],
  [/tibialis/i, {
    how: "Back against a wall, heels about a foot out. Lift your toes as high as you can, lower slowly.",
    tip: "Slow and full range. It burns quickly: that's normal.",
    why: "Strong shins are the best defence against shin splints as mileage climbs.",
  }],
  [/rdl|romanian/i, {
    how: "Dumbbell in the opposite hand, stand on one leg with a soft knee. Hinge forward with a flat back until you feel the hamstring stretch, then stand tall.",
    tip: "Hips stay level: imagine a glass of water on your lower back.",
    why: "Hamstring and glute strength on one leg, plus balance, exactly what each stride asks for.",
  }],
  [/hanging leg raise/i, {
    how: "Hang from a bar, curl your knees or straight legs up by tilting the pelvis, lower slowly without swinging.",
    tip: "Knees bent is fine. No momentum.",
    why: "A strong core keeps your pelvis stable and your form intact when you're tired.",
  }],
  [/crunch/i, {
    how: "Curl your ribs towards your hips, pause, return slowly.",
    tip: "Add a little load each week, as your plan says.",
    why: "Core strength transfers force from your legs efficiently.",
  }],
  [/dead bug/i, {
    how: "On your back, arms up and knees at 90°. Lower the opposite arm and leg slowly while pressing your lower back into the floor.",
    tip: "If your back lifts, don't go as low.",
    why: "Teaches the core to stay still while the limbs move, which is what running asks of it.",
  }],
  [/side plank/i, {
    how: "On your forearm and the side of your feet, lift the hips into a straight line and hold.",
    tip: "Don't let the hips sag or roll forward.",
    why: "Strengthens the side core and hips that stop your pelvis dropping each stride.",
  }],
  [/pike push/i, {
    how: "Hips high in an upside-down V. Bend the elbows to lower your head towards the floor, push back up.",
    tip: "Feet on a step makes it harder.",
    why: "Shoulder strength at home without weights.",
  }],
  [/push-?ups?/i, {
    how: "Hands under the shoulders, body straight. Lower the chest to just above the floor, push back up.",
    tip: "Squeeze the glutes so your hips don't sag.",
    why: "Upper-body and core strength with no kit.",
  }],
];

const PREFIX = /^(superset|plyos|abs|ankle primer)\s*:\s*/i;

/** Guides for an exercise row. Supersets and "A + B" rows get one guide per part. */
export function guideFor(row: string): Guide[] {
  const parts = /^warm-?up/i.test(row) ? [row] : row.replace(PREFIX, "").split(/\s\+\s/).map((s) => s.replace(/\s*\(.*?\)\s*/g, " ").trim());
  const out: Guide[] = [];
  for (const p of parts) {
    const hit = G.find(([re]) => re.test(p));
    if (hit && !out.some((g) => g.how === hit[1].how)) out.push({ name: p, ...hit[1] });
  }
  return out;
}
