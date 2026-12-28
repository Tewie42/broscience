import assert from "node:assert/strict";
import {
    suggestLoad,
    suggestProgression,
    parseRepRange,
    parseWorkTarget,
    parseTargetRpe,
    isPrehab,
    isPressingMovement,
    isBodyweightExercise,
    loadMode,
    blockPlan,
    formatSuggestion
} from "./progression.js";

const warning = "If the shoulder hurts (sharp pain, painful clicking, or pain that lingers after training), stop that movement and see a physio.";

function session(kg, reps, difficulty, extra = {}) {
    return {
        week: extra.week ?? 1,
        sets: reps.map((rep) => ({ kg, reps: String(rep) })),
        difficulty: difficulty ?? null,
        loggedRpe: extra.loggedRpe ?? null,
        shoulderOff: Boolean(extra.shoulderOff)
    };
}

function suggest(overrides) {
    return suggestLoad({
        name: "Barbell bench press",
        reps: "6-8",
        rpe: "7-8",
        startLoad: "~80 kg (estimate), not the 100x5 load",
        last: session(80, [8, 8, 8], "good"),
        week: 2,
        deloadWeek: 8,
        shoulderWarning: warning,
        ...overrides
    });
}

assert.deepEqual(parseRepRange("6-8"), { bottom: 6, top: 8 });
assert.deepEqual(parseRepRange("8-10 each leg"), { bottom: 8, top: 10 });
assert.equal(parseTargetRpe("7-8"), 8);
assert.equal(parseTargetRpe("at least 2 RIR"), 8);
assert.equal(parseTargetRpe("easy"), null);
assert.equal(isPrehab("Face pulls"), true);
assert.equal(isPrehab("Band pull-aparts"), true);
assert.equal(isPrehab("Cable external rotation"), true);
assert.equal(isPressingMovement("Barbell bench press"), true);
assert.equal(isPressingMovement("Incline dumbbell press"), true);
assert.equal(isPressingMovement("Landmine press"), true);
assert.equal(isPressingMovement("Seated neutral-grip dumbbell press"), true);
assert.equal(isPressingMovement("Leg press"), false);
assert.equal(isPressingMovement("Skip press and add a set of lateral raises"), false);

const up = suggest();
assert.equal(up.kind, "increase");
assert.equal(up.kg, 82.5);
assert.equal(up.delta, 2.5);

const squatEasy = suggest({
    name: "Back squat",
    reps: "5-8",
    last: session(80, [8, 8, 8], "easy")
});
assert.equal(squatEasy.kind, "increase");
assert.equal(squatEasy.kg, 85);

const squatGood = suggest({
    name: "Back squat",
    reps: "5-8",
    last: session(80, [8, 8, 8], "good")
});
assert.equal(squatGood.kg, 82.5);

const inRange = suggest({ last: session(80, [7, 7, 6], "good") });
assert.equal(inRange.kind, "hold");
assert.equal(inRange.kg, 80);

const grinder = suggest({ last: session(80, [8, 8, 8], "grinder") });
assert.equal(grinder.kind, "hold");

const missed = suggest({ last: session(80, [8, 8, 5], "good") });
assert.equal(missed.kind, "drop");
assert.equal(missed.kg, 75);

const grinderMiss = suggest({ last: session(80, [8, 6, 4], "grinder") });
assert.equal(grinderMiss.kind, "drop");

const hot = suggest({ last: session(80, [8, 8, 8], "good", { loggedRpe: 10 }) });
assert.equal(hot.kind, "drop");

const shoulder = suggest({ last: session(80, [8, 8, 8], "easy", { shoulderOff: true }) });
assert.equal(shoulder.kind, "hold");
assert.match(shoulder.warning, /sharp pain/);
assert.match(shoulder.reason, /don't add load/i);

const dumbbell = suggest({
    name: "Incline dumbbell press",
    startLoad: "22.5-26 kg each (estimate)",
    last: session(24, [8, 8, 8], "easy")
});
assert.equal(dumbbell.kind, "increase");
assert.equal(dumbbell.kg, 26);

const cable = suggest({
    name: "Neutral-grip lat pulldown",
    reps: "8-10",
    last: session(60, [10, 10, 10], "good")
});
assert.equal(cable.kg, 62.5);

assert.equal(suggest({ name: "Face pulls", rpe: "easy", startLoad: "light" }).kind, "none");
assert.equal(suggest({ name: "Cable external rotation", rpe: "easy" }).kind, "none");

const deload = suggest({
    week: 8,
    lastWorkingKg: 80,
    last: session(80, [8, 8, 8], "easy", { week: 7 })
});
assert.equal(deload.kind, "deload");
assert.equal(deload.kg, 70);
assert.match(deload.reason, /2 sets/);

const nextBlock = suggest({
    week: 1,
    weekOneKg: 80,
    last: session(70, [8, 8], "good", { week: 8 })
});
assert.equal(nextBlock.kind, "next-block");
assert.equal(nextBlock.kg, 82.5);

const fresh = suggest({ last: null });
assert.equal(fresh.kind, "start");
assert.equal(fresh.kg, 80);
assert.match(fresh.reason, /Coach start/);

const unrated = suggest({ last: session(80, [8, 8, 8], null) });
assert.equal(unrated.kind, "hold");

const byRpe = suggest({ last: session(80, [8, 8, 8], null, { loggedRpe: 7 }) });
assert.equal(byRpe.kind, "increase");

const legacy = {
    date: "2026-11-23",
    week: 1,
    sets: [
        { kg: 80, entered: "80", unit: "metric", reps: "8" },
        { kg: 80, entered: "80", unit: "metric", reps: "8" },
        { kg: 80, entered: "80", unit: "metric", reps: "8" }
    ]
};
const fromOldLog = suggest({ last: legacy });
assert.equal(fromOldLog.kind, "hold");
assert.equal(fromOldLog.kg, 80);

assert.deepEqual(parseRepRange("8-10"), { bottom: 8, top: 10 });
assert.deepEqual(parseRepRange("10-12"), { bottom: 10, top: 12 });
assert.deepEqual(parseRepRange("10-12 each leg"), { bottom: 10, top: 12 });
assert.deepEqual(parseWorkTarget("8-10"), { mode: "reps", bottom: 8, top: 10, unit: "reps" });
assert.deepEqual(parseWorkTarget("10-12 each leg"), { mode: "reps", bottom: 10, top: 12, unit: "reps" });
assert.deepEqual(parseWorkTarget("AMRAP"), { mode: "amrap", bottom: null, top: null, unit: "reps" });
assert.deepEqual(parseWorkTarget("45 sec"), { mode: "time", bottom: 45, top: 45, unit: "s" });
assert.deepEqual(parseWorkTarget("30-40 s"), { mode: "time", bottom: 30, top: 40, unit: "s" });
assert.deepEqual(parseWorkTarget("40 s each side"), { mode: "time", bottom: 40, top: 40, unit: "s" });
assert.equal(parseWorkTarget("45 s wall sit + 45 s brisk march/shadowbox").mode, "time");
assert.equal(parseWorkTarget("Odd min: 10 step-back burpees (no jump); Even min: 40 s plank").mode, "mixed");

assert.equal(isBodyweightExercise("Tempo push-ups"), true);
assert.equal(isBodyweightExercise("Hollow-body hold", { reps: "30-40 s" }), true);
assert.equal(isBodyweightExercise("Barbell hip thrust"), false);
assert.equal(isBodyweightExercise("Pull-ups (bodyweight or assisted)"), true);
assert.equal(loadMode({ name: "Tempo push-ups", reps: "8-15", bodyweightOnly: true }), "bodyweight");
assert.equal(loadMode({ name: "Hollow-body hold", reps: "30-40 s", bodyweightOnly: true }), "timed");
assert.equal(loadMode({
    name: "8-minute quiet EMOM",
    reps: "Odd min: 10 step-back burpees (no jump); Even min: 40 s plank",
    bodyweightOnly: true
}), "mixed");
assert.equal(loadMode({ name: "Barbell hip thrust", reps: "8-10" }), "weighted");
assert.equal(loadMode({
    name: "Pull-ups (bodyweight or assisted)",
    reps: "6-10",
    last: session(10, [8, 8, 8], "good")
}), "weighted");

assert.deepEqual(blockPlan({ blockWeeks: 8 }), { weeks: 8, deloadWeek: 8 });
assert.deepEqual(blockPlan({}), { weeks: 8, deloadWeek: 8 });

function hotelSession(reps, difficulty, extra = {}) {
    return {
        week: extra.week ?? 1,
        sets: reps.map((rep) => ({ kg: null, reps: String(rep) })),
        difficulty: difficulty ?? null,
        loggedRpe: extra.loggedRpe ?? null,
        shoulderOff: Boolean(extra.shoulderOff)
    };
}

const pushUpStart = suggestProgression({
    name: "Tempo push-ups",
    reps: "8-15",
    rpe: "8",
    last: null,
    week: 1,
    deloadWeek: 8,
    bodyweightOnly: true
});
assert.equal(pushUpStart.kind, "start");
assert.equal(pushUpStart.kg, null);
assert.equal(pushUpStart.reps, 8);
assert.match(pushUpStart.reason, /Start near 8 reps/);

const holdStart = suggestProgression({
    name: "Hollow-body hold",
    reps: "30-40 s",
    rpe: "8",
    last: null,
    week: 1,
    deloadWeek: 8,
    bodyweightOnly: true
});
assert.equal(holdStart.reps, 30);
assert.match(holdStart.reason, /seconds left/);
assert.doesNotMatch(holdStart.reason, /reps in reserve/);

const emomStart = suggestProgression({
    name: "8-minute quiet EMOM",
    reps: "Odd min: 10 step-back burpees (no jump); Even min: 40 s plank",
    rpe: "8",
    last: null,
    week: 1,
    deloadWeek: 8,
    bodyweightOnly: true
});
assert.equal(emomStart.kg, null);
assert.equal(emomStart.reps, null);
assert.match(emomStart.reason, /written circuit/);
assert.doesNotMatch(formatSuggestion(emomStart, (kg) => `${kg} kg`), /40 s/);
assert.doesNotMatch(formatSuggestion(pushUpStart, (kg) => `${kg} kg`), /kg/);

const pushUpUp = suggestProgression({
    name: "Tempo push-ups",
    reps: "8-15",
    rpe: "8",
    last: hotelSession([15, 15, 15, 15], "good"),
    week: 2,
    deloadWeek: 8,
    bodyweightOnly: true
});
assert.equal(pushUpUp.kind, "increase");
assert.equal(pushUpUp.kg, null);
assert.equal(pushUpUp.reps, 16);
assert.match(pushUpUp.reason, /harder variation|Add a rep/);
assert.equal(formatSuggestion(pushUpUp, (kg) => `${kg} kg`), "Next: 16 reps  ↑ +1");

const pushUpHold = suggestProgression({
    name: "Tempo push-ups",
    reps: "8-15",
    rpe: "8",
    last: hotelSession([12, 11, 10, 10], "good"),
    week: 2,
    deloadWeek: 8,
    bodyweightOnly: true
});
assert.equal(pushUpHold.kind, "hold");
assert.equal(pushUpHold.kg, null);

const pushUpDrop = suggestProgression({
    name: "Tempo push-ups",
    reps: "8-15",
    rpe: "8",
    last: hotelSession([8, 8, 6, 5], "good"),
    week: 2,
    deloadWeek: 8,
    bodyweightOnly: true
});
assert.equal(pushUpDrop.kind, "drop");
assert.equal(pushUpDrop.kg, null);

const holdUp = suggestProgression({
    name: "Hollow-body hold",
    reps: "30-40 s",
    rpe: "8",
    last: hotelSession([40, 40, 40], "easy"),
    week: 3,
    deloadWeek: 8,
    bodyweightOnly: true
});
assert.equal(holdUp.kind, "increase");
assert.equal(holdUp.kg, null);
assert.equal(holdUp.unit, "s");
assert.equal(holdUp.reps, 50);
assert.match(formatSuggestion(holdUp, (kg) => `${kg} kg`), /50 s/);

const holdDeload = suggestProgression({
    name: "Side plank",
    reps: "40 s each side",
    rpe: "8",
    last: hotelSession([40, 40], "good", { week: 7 }),
    week: 8,
    deloadWeek: 8
});
assert.equal(holdDeload.kind, "deload");
assert.equal(holdDeload.kg, null);
assert.ok(holdDeload.reps < 40);

const hipThrust = suggestProgression({
    name: "Barbell hip thrust",
    reps: "8-10",
    rpe: "8",
    last: session(60, [10, 10, 10, 10], "good"),
    week: 2,
    deloadWeek: 8
});
assert.equal(hipThrust.kind, "increase");
assert.equal(hipThrust.kg, 62.5);
assert.equal(hipThrust.mode, "weighted");

const customSquat = suggestProgression({
    name: "Squat",
    reps: "5",
    last: session(100, [5, 5, 5], "easy"),
    week: 2,
    deloadWeek: 8
});
assert.equal(customSquat.kind, "increase");
assert.equal(customSquat.kg, 105);

const customPressNoHistory = suggestProgression({
    name: "Incline dumbbell press",
    reps: "8-10",
    rpe: "8",
    last: null,
    week: 1,
    deloadWeek: 8
});
assert.equal(customPressNoHistory.kind, "start");
assert.equal(customPressNoHistory.kg, null);
assert.match(customPressNoHistory.reason, /No history yet/);

const pullUpGym = suggestProgression({
    name: "Pull-ups (bodyweight or assisted)",
    reps: "6-10",
    rpe: "8",
    last: hotelSession([10, 10, 10, 10], "good"),
    week: 2,
    deloadWeek: 8
});
assert.equal(pullUpGym.kind, "increase");
assert.equal(pullUpGym.kg, null);
assert.equal(pullUpGym.reps, 11);

const hotelDeload = suggestProgression({
    name: "Pike push-ups",
    reps: "8-12",
    rpe: "8",
    last: hotelSession([12, 12, 12], "good", { week: 7 }),
    week: 8,
    deloadWeek: 8,
    bodyweightOnly: true
});
assert.equal(hotelDeload.kind, "deload");
assert.equal(hotelDeload.kg, null);

const nextHotelBlock = suggestProgression({
    name: "Tempo push-ups",
    reps: "8-15",
    rpe: "8",
    last: hotelSession([12, 12, 12, 12], "good", { week: 8 }),
    week: 1,
    deloadWeek: 8,
    weekOneReps: 12,
    bodyweightOnly: true
});
assert.equal(nextHotelBlock.kind, "next-block");
assert.equal(nextHotelBlock.reps, 13);

const amrap = suggestProgression({
    name: "Push-ups",
    reps: "AMRAP",
    last: hotelSession([18, 16, 14], "good"),
    week: 2,
    deloadWeek: 8,
    bodyweightOnly: true
});
assert.equal(amrap.kind, "increase");
assert.equal(amrap.kg, null);
assert.equal(amrap.reps, 15);

assert.deepEqual(parseRepRange("2-3 explosive reps"), { bottom: 2, top: 3 });
assert.deepEqual(parseRepRange("8 each leg"), { bottom: 8, top: 8 });
assert.deepEqual(parseRepRange("6-8 reps, then a 10-15 s hold"), { bottom: 6, top: 8 });
assert.equal(parseTargetRpe("7-8"), 8);
assert.equal(parseTargetRpe("Fast and crisp, stop the set when speed drops"), null);
assert.equal(isPressingMovement("Incline dumbbell press"), true);
assert.equal(isPressingMovement("Band-assisted or assisted-machine dip"), true);
assert.equal(isPressingMovement("Barbell hip thrust"), false);
assert.equal(isBodyweightExercise("Lightly weighted strict pull-ups"), true);
assert.equal(isBodyweightExercise("Hanging leg raise"), true);

const skillHold = suggestProgression({
    name: "Muscle-up skill: explosive high pull-ups",
    reps: "2-3 explosive reps",
    rpe: "Fast and crisp, stop the set when speed drops",
    last: {
        week: 1,
        sets: [{ kg: null, reps: "3" }, { kg: null, reps: "3" }],
        difficulty: "good"
    },
    week: 2,
    deloadWeek: 8
});
assert.ok(skillHold.kind);

console.log("progression checks passed");
