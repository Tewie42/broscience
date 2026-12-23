import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
    customLogKey,
    isTewieProgrammeName,
    markTewieTemplate,
    normalizeProgramme,
    usesCustomLogs
} from "./programme-format.js";
import { deloadWeekNumber, plannedSets } from "./programme.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function readJson(name) {
    return JSON.parse(readFileSync(join(root, "data", name), "utf8"));
}

const tewie = markTewieTemplate(readJson("programme.json"));
assert.equal(tewie.programme, "Tewie's program");
assert.equal(tewie.logStyle, "tewie");
assert.equal(usesCustomLogs(tewie), false);
assert.ok(tewie.cutPlan);
assert.ok(tewie.athlete);
assert.ok(tewie.foodAndSteps);
assert.equal(deloadWeekNumber(tewie), 8);
assert.equal(isTewieProgrammeName("Tewie's program"), true);
assert.equal(isTewieProgrammeName("Tewie's program copy"), false);

const hotelJson = readJson("hotel-programme.json");
const hotel = normalizeProgramme({
    id: "builtin-hotel",
    name: hotelJson.programme,
    credit: hotelJson.credit,
    audience: hotelJson.audience,
    durationMin: hotelJson.durationMin,
    daysPerWeek: hotelJson.daysPerWeek,
    equipment: hotelJson.equipment,
    intensityRules: hotelJson.intensityRules,
    warmUp: hotelJson.warmUp,
    dailyTravelHabits: hotelJson.dailyTravelHabits,
    days: hotelJson.days.map((day, dayIndex) => ({
        id: `builtin-hotel-${day.day}`,
        day: day.day,
        name: `${day.day} · ${day.name}`,
        suggestedDay: day.suggestedDay,
        durationMin: day.durationMin,
        position: dayIndex,
        exercises: day.exercises.map((exercise, exerciseIndex) => ({
            id: `builtin-hotel-${day.day}-${exerciseIndex}`,
            ...exercise
        }))
    }))
});

assert.equal(hotel.programme, hotelJson.programme);
assert.equal(hotel.logStyle, "custom");
assert.equal(hotel.bodyweightOnly, true);
assert.equal(hotel.cutPlan, null);
assert.equal(hotel.athlete, null);
assert.equal(hotel.foodAndSteps, null);
assert.equal(hotel.nutritionAndRecovery, null);
assert.equal((hotel.dailyTravelHabits || []).length, 3);
assert.equal(hotel.weeklySchedule.length, 7);
assert.equal(hotel.strengthDays.find((day) => day.day === "Wed")?.name, "Upper Push & Core");
assert.equal(hotel.strengthDays[0].exercises[0].logKey, customLogKey("builtin-hotel", "builtin-hotel-Day 1-0"));
assert.equal(hotel.warmUp.exercises[0].name, "Arm circles & shoulder rolls");
assert.equal(deloadWeekNumber(hotel), 8);
assert.equal(plannedSets(hotel.strengthDays[0].exercises[0], { day: "Wed", week: 8, kind: "strength", deloadWeek: 8 }), 2);

const brodetteJson = readJson("brodette-built.json");
const brodette = normalizeProgramme({
    id: "builtin-brodette",
    name: brodetteJson.programme,
    credit: brodetteJson.credit,
    audience: brodetteJson.audience,
    blockWeeks: brodetteJson.blockWeeks,
    sessionDurationMin: brodetteJson.sessionDurationMin,
    daysPerWeek: brodetteJson.daysPerWeek,
    equipment: brodetteJson.equipment,
    intensityRules: brodetteJson.intensityRules,
    warmUp: brodetteJson.warmUp,
    weeklySchedule: brodetteJson.weeklySchedule,
    nutritionAndRecovery: brodetteJson.nutritionAndRecovery,
    days: brodetteJson.days.map((day, dayIndex) => ({
        id: `builtin-brodette-${day.day}`,
        day: day.day,
        name: `${day.day} · ${day.name}`,
        durationMin: day.durationMin,
        position: dayIndex,
        exercises: day.exercises.map((exercise, exerciseIndex) => ({
            id: `builtin-brodette-${day.day}-${exerciseIndex}`,
            ...exercise
        }))
    }))
});

assert.equal(brodette.programme, brodetteJson.programme);
assert.equal(brodette.cutPlan, null);
assert.equal(brodette.athlete, null);
assert.equal(brodette.foodAndSteps, null);
assert.ok(brodette.nutritionAndRecovery?.healthGuardrail);
assert.equal((brodette.dailyTravelHabits || []).length, 0);
assert.equal(brodette.weeklySchedule.find((item) => item.day === "Mon")?.morning.includes("Lower Body"), true);
assert.equal(brodette.strengthDays.find((day) => day.day === "Tue")?.exercises[3].superset, "A");
assert.equal(brodette.bodyweightOnly, false);
assert.match(brodette.intensityRules, /Week 8 is a deload/);

const custom = normalizeProgramme({
    id: "custom-1",
    name: "Garage strength",
    description: "Two simple days.",
    days: [
        {
            id: "day-a",
            name: "Day 1",
            position: 0,
            exercises: [{ id: "ex-1", name: "Squat", sets: 3, reps: "5", notes: "", position: 0 }]
        },
        {
            id: "day-b",
            name: "Day 2",
            position: 1,
            exercises: [{ id: "ex-2", name: "Press", sets: 3, reps: "8", notes: "Easy", position: 0 }]
        }
    ]
});

assert.equal(custom.programme, "Garage strength");
assert.equal(custom.cutPlan, null);
assert.equal(custom.athlete, null);
assert.equal(custom.warmUp, null);
assert.equal(custom.nutritionAndRecovery, null);
assert.deepEqual(custom.weeklySchedule.map((item) => item.day), ["Day 1", "Day 2"]);
assert.equal(custom.strengthDays[0].exercises[0].logKey, "custom|custom-1|ex-1");
assert.equal(custom.strengthDays[0].name, "Day 1");
assert.equal(custom.credit, "");

const tewieCopy = normalizeProgramme({
    id: "copy-tewie",
    name: "Tewie's program copy",
    days: [{
        id: "d1",
        name: "Mon · Upper",
        exercises: [{ id: "e1", name: "Barbell bench press", sets: 3, reps: "6-8", notes: "", position: 0 }]
    }]
});
assert.equal(tewieCopy.cutPlan, null);
assert.equal(tewieCopy.athlete, null);
assert.equal(tewieCopy.logStyle, "custom");
assert.equal(tewieCopy.strengthDays[0].day, "Mon");

console.log("programme format checks passed");
