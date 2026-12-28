const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const visuals = require("./exercise-visuals.js");

const root = path.join(__dirname, "..");
const assetDir = path.join(root, "assets", "exercises");
const manifest = JSON.parse(fs.readFileSync(path.join(assetDir, "manifest.json"), "utf8"));

function assertWebp(file, label) {
    const full = path.join(assetDir, file);
    assert.equal(fs.existsSync(full), true, `${label} is missing ${file}`);
    assert.ok(fs.statSync(full).size > 0, `${label} is empty: ${file}`);
}

Object.keys(manifest.exercises).forEach((slug) => {
    const file = manifest.exercises[slug].file;
    assert.equal(file, `${slug}.webp`);
    assertWebp(file, slug);
});

Object.keys(manifest.byExactName).forEach((name) => {
    assertWebp(manifest.byExactName[name], name);
});

function mainExercises(file, kind) {
    const data = JSON.parse(fs.readFileSync(path.join(root, "data", file), "utf8"));
    const names = [];
    if (kind === "tewie") {
        (data.strengthDays || []).forEach((day) => {
            (day.exercises || []).forEach((exercise) => names.push(exercise.name));
        });
        (data.evening?.absCircuit?.exercises || []).forEach((exercise) => names.push(exercise.name));
    } else {
        (data.days || []).forEach((day) => {
            (day.exercises || []).forEach((exercise) => names.push(exercise.name));
        });
    }
    return names;
}

[
    ["programme.json", "tewie"],
    ["hotel-programme.json", "hotel"],
    ["brodette-built.json", "brodette"]
].forEach(([file, kind]) => {
    const names = mainExercises(file, kind);
    assert.ok(names.length > 0, `${file} has no main exercises`);
    names.forEach((name) => {
        const hit = visuals.lookup(name);
        assert.ok(hit, `${file} exercise did not resolve: ${name}`);
        assert.match(hit.src, /^assets\/exercises\/[a-z0-9-]+\.webp\?v=anime1$/);
        assert.ok(hit.label);
        assert.ok(hit.slug);
        assertWebp(path.basename(hit.src.split("?")[0]), name);
    });
});

const fullBodyClear = {
    "Barbell hip thrust": "hip-thrust",
    "Bulgarian split squat (glute bias)": "bulgarian-split-squat",
    "Incline dumbbell press": "incline-dumbbell-press",
    "Chest-supported row": "chest-supported-row",
    "Hanging leg raise": "hanging-leg-raises",
    "Lightly weighted strict pull-ups": "pull-ups",
    "Romanian deadlift (barbell or dumbbell)": "romanian-deadlift",
    "Seated or lying leg curl": "leg-curl",
    "Cable Pallof press": "pallof-press",
    "Lat pulldown": "lat-pulldown",
    "45-degree back extension (glute-biased)": "back-extension-45",
    "Goblet squat or leg press (feet high and wide)": "goblet-squat",
    "Pull-ups or lat pulldown (volume)": "pull-ups",
    "Seated cable row": "chest-supported-row",
    "Dumbbell lateral raise": "lateral-raise",
    "Hanging knee raise": "hanging-knee-raise",
    "Walking lunge (long stride, glute bias)": "walking-lunge",
    "Dumbbell push press or seated overhead press": "dumbbell-push-press",
    "Gymnastic ring row": "ring-rows",
    "Hip abduction machine": "hip-abduction-machine",
    "Dumbbell Romanian deadlift": "romanian-deadlift",
    "Lat pulldown or assisted pull-up": "lat-pulldown",
    "Cable face pull": "face-pulls",
    "Weighted cable crunch": "weighted-cable-crunch",
    "Dumbbell hammer curl": "hammer-curl",
    "Cable triceps pushdown": "triceps-pushdown",
    "Face pull": "face-pulls",
    "Side plank": "side-plank",
    "Muscle-up skill: explosive high pull-ups": "explosive-high-pull-ups",
    "Band-assisted or assisted-machine dip": "assisted-dip",
    "Cable glute kickback": "cable-glute-kickback",
    "Muscle-up skill: transition drills": "muscle-up-transition",
    "Flat dumbbell bench press": "flat-dumbbell-bench-press",
    "Slow dip negatives": "slow-dip-negatives",
    "Seated dumbbell shoulder press": "seated-dumbbell-shoulder-press",
    "Single-arm dumbbell row": "single-arm-dumbbell-row",
    "Step-up (knee-height box, glute bias)": "step-up",
    "Muscle-up skill: explosive high pull-ups + band-assisted muscle-up negatives": "band-assisted-muscle-up-negative",
    "Band-assisted or assisted-machine dip + top-support hold": "assisted-dip",
    "Push-ups (or ring push-ups)": "tempo-push-ups",
    "Dumbbell hammer curl + cable triceps pushdown superset": "hammer-curl",
    "Farmer carry": "farmer-carry",
    "Easy Zone 2 cardio": "zone-2-cardio",
    "Scapular pull-ups": "scapular-pull-ups"
};

const fullBody = JSON.parse(fs.readFileSync(path.join(root, "data", "muscle-mommy.json"), "utf8"));
const fullBodyNames = [];
(fullBody.days || []).forEach((day) => {
    (day.exercises || []).forEach((exercise) => fullBodyNames.push(exercise.name));
    (day.optionalExtras || []).forEach((exercise) => fullBodyNames.push(exercise.name));
    (day.activation?.exercises || []).forEach((exercise) => {
        if (exercise.name === "Scapular pull-ups") fullBodyNames.push(exercise.name);
    });
});
assert.ok(fullBodyNames.length > 0, "muscle-mommy.json has no main exercises");
fullBodyNames.forEach((name) => {
    const hit = visuals.lookup(name);
    assert.ok(fullBodyClear[name], `unexpected Muscle Mommy exercise without a mapped visual: ${name}`);
    assert.ok(hit, `clear match missing visual: ${name}`);
    assert.equal(hit.slug, fullBodyClear[name], `${name} resolved to ${hit.slug}`);
    assert.match(hit.src, /^assets\/exercises\/[a-z0-9-]+\.webp\?v=anime1$/);
    assertWebp(path.basename(hit.src.split("?")[0]), name);
});
assert.equal(visuals.lookup("Scapular pull-ups").slug, "scapular-pull-ups");
assert.equal(visuals.lookup("Pull-ups").slug, "pull-ups");

assert.equal(visuals.lookup("Barbell bench press").slug, "barbell-bench-press");
assert.equal(visuals.lookup("  PULL-UPS  ").slug, "pull-ups");
assert.equal(visuals.lookup("Barbell bench press (paused)").slug, "barbell-bench-press");
assert.equal(visuals.lookup("Walking lunge").slug, "walking-lunge");
assert.equal(visuals.lookup("Incline Dumbbell Press").slug, "incline-dumbbell-press");
assert.equal(visuals.lookup("Zercher squat"), null);
assert.equal(globalThis.BroExerciseVisuals, visuals);

console.log("exercise visual checks passed");
