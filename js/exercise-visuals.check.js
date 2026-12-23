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

assert.equal(visuals.lookup("Barbell bench press").slug, "barbell-bench-press");
assert.equal(visuals.lookup("  PULL-UPS  ").slug, "pull-ups");
assert.equal(visuals.lookup("Barbell bench press (paused)").slug, "barbell-bench-press");
assert.equal(visuals.lookup("Walking lunge").slug, "walking-lunge");
assert.equal(visuals.lookup("Incline Dumbbell Press").slug, "incline-dumbbell-press");
assert.equal(visuals.lookup("Zercher squat"), null);
assert.equal(globalThis.BroExerciseVisuals, visuals);

console.log("exercise visual checks passed");
