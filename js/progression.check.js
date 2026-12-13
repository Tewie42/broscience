import assert from "node:assert/strict";
import {
    suggestLoad,
    parseRepRange,
    parseTargetRpe,
    isPrehab,
    isPressingMovement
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

console.log("progression checks passed");
