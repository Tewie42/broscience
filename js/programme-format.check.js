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
assert.equal(brodette.nutritionAndRecovery.caloriesKcal, "About 250-300 kcal a day below your own maintenance for a gentle deficit. Estimate your maintenance with the Calorie Calculator.");
assert.equal(brodette.nutritionAndRecovery.proteinG, "About 2 g per kg of bodyweight a day to preserve lean muscle and build ab thickness");
assert.equal(/1,850-2,000|130-145 g\/day/.test(JSON.stringify(brodetteJson)), false);
assert.equal((brodette.dailyTravelHabits || []).length, 0);
assert.equal(brodette.weeklySchedule.find((item) => item.day === "Mon")?.morning.includes("Lower Body"), true);
assert.equal(brodette.strengthDays.find((day) => day.day === "Tue")?.exercises[3].superset, "A");
assert.equal(brodette.bodyweightOnly, false);
assert.match(brodette.intensityRules, /Week 8 is a deload/);
assert.equal(brodette.programme, "Brodette Built — 4-Day Athletic Strength & Core Sculpt");
assert.equal(brodette.strengthDays[0].exercises[0].logKey.startsWith("custom|builtin-brodette|"), true);

const muscleMommyJson = readJson("muscle-mommy.json");
const muscleMommy = normalizeProgramme({
    id: "muscle-mommy",
    name: "Muscle Mommy — 6-Day Full Body Glute & Muscle-Up",
    credit: muscleMommyJson.credit,
    audience: muscleMommyJson.audience,
    blockWeeks: muscleMommyJson.blockWeeks,
    sessionDurationMin: muscleMommyJson.sessionDurationMin,
    daysPerWeek: muscleMommyJson.daysPerWeek,
    equipment: muscleMommyJson.equipment,
    intensityRules: muscleMommyJson.intensityRules,
    warmUp: muscleMommyJson.warmUp,
    weeklySchedule: muscleMommyJson.weeklySchedule,
    scheduleNote: muscleMommyJson.scheduleNote,
    sessionStructure: muscleMommyJson.sessionStructure,
    gluteVolume: muscleMommyJson.gluteVolume,
    muscleUpProgression: muscleMommyJson.muscleUpProgression,
    progression: muscleMommyJson.progression,
    deload: muscleMommyJson.deload,
    coreWork: muscleMommyJson.coreWork,
    timeGuide: muscleMommyJson.timeGuide,
    nutritionAndRecovery: muscleMommyJson.nutritionAndRecovery,
    days: muscleMommyJson.days.map((day, dayIndex) => ({
        id: `muscle-mommy-${day.day}`,
        day: day.day,
        name: `${day.day} · ${day.name}`,
        durationMin: day.durationMin,
        gluteDayType: day.gluteDayType,
        muscleUpSkillDay: day.muscleUpSkillDay,
        cardio: day.cardio,
        activation: day.activation,
        optionalExtras: (day.optionalExtras || []).map((exercise, exerciseIndex) => ({
            id: `muscle-mommy-${day.day}-extra-${exerciseIndex}`,
            ...exercise
        })),
        oneHourPlan: day.oneHourPlan,
        position: dayIndex,
        exercises: day.exercises.map((exercise, exerciseIndex) => ({
            id: `muscle-mommy-${day.day}-${exerciseIndex}`,
            ...exercise
        }))
    }))
});

assert.equal(muscleMommy.programme, "Muscle Mommy — 6-Day Full Body Glute & Muscle-Up");
assert.equal(muscleMommy.credit, "Coach");
assert.equal(muscleMommy.id, "muscle-mommy");
assert.equal(muscleMommy.cutPlan, null);
assert.equal(muscleMommy.athlete, null);
assert.deepEqual(muscleMommy.weeklySchedule.map((item) => item.day), ["Day 1", "Day 2", "Day 3", "Day 4", "Day 5", "Day 6", "Rest"]);
assert.deepEqual(muscleMommy.strengthDays.map((day) => day.day), ["Day 1", "Day 2", "Day 3", "Day 4", "Day 5", "Day 6"]);
assert.equal(muscleMommy.sequenceDays, true);
assert.match(muscleMommy.scheduleNote, /sequence, not fixed weekdays/);
assert.match(muscleMommy.scheduleNote, /you get to the gym/);
assert.match(muscleMommy.strengthDays[0].cardio.intensity, /warm you up/);
assert.match(muscleMommy.nutritionAndRecovery.caloriesKcal, /your own maintenance calories/);
assert.match(muscleMommy.nutritionAndRecovery.caloriesKcal, /Calorie Calculator/);
assert.equal(muscleMommy.nutritionAndRecovery.proteinG, "About 1.9-2.2 g per kg of bodyweight a day");
assert.equal(/2,350-2,550|68 kg|130-150 g/.test(JSON.stringify(muscleMommyJson.nutritionAndRecovery)), false);
assert.match(muscleMommy.timeGuide.oneHour, /one-hour plan/);
assert.equal(/BMR|1,565|13 Dec|assumed|\bshe\b|\bher\b|moveOnWhen|oneHourPlan/i.test(JSON.stringify({
    scheduleNote: muscleMommy.scheduleNote,
    startingPoint: muscleMommy.muscleUpProgression.startingPoint,
    stageNote: muscleMommy.muscleUpProgression.stageNote,
    calories: muscleMommy.nutritionAndRecovery.caloriesKcal,
    guardrail: muscleMommy.nutritionAndRecovery.healthGuardrail,
    timeGuide: muscleMommy.timeGuide,
    sessionStructure: muscleMommy.sessionStructure
})), false);
assert.equal(muscleMommy.strengthDays[0].cardio.durationMin, "10-15");
assert.equal(muscleMommy.strengthDays[0].activation.exercises[0].name, "Scapular pull-ups");
assert.equal(muscleMommy.strengthDays[0].exercises[0].block, "skill");
assert.equal(muscleMommy.strengthDays[0].exercises.length, 8);
assert.equal(muscleMommy.strengthDays[0].exercises[2].name, "Back squat");
assert.equal(muscleMommy.strengthDays[0].exercises[3].name, "Bulgarian split squat (glute bias)");
assert.equal(muscleMommy.strengthDays[0].durationMin, "85-95");
assert.equal(muscleMommyJson.sessionDurationMin, "75-95");
assert.equal(muscleMommy.timeGuide.coreSession, "75-95 min including cardio");
assert.match(muscleMommy.strengthDays[0].oneHourPlan, /back squat 2 sets/);
assert.match(muscleMommy.strengthDays[0].oneHourPlan, /Skip split squats/);
assert.equal(muscleMommyJson.days[0].workingSets, 25);
assert.equal(muscleMommy.strengthDays[3].exercises[1].name, "Back squat");
assert.equal(muscleMommy.strengthDays[3].exercises[1].reps, "8-10");
assert.match(muscleMommy.strengthDays[3].oneHourPlan, /back squat 2 sets/);
assert.match(muscleMommy.gluteVolume.counting, /Split squats, step-ups and lunges/);
assert.match(muscleMommy.gluteVolume.counting, /back squats also train the glutes/);
assert.equal(/Goblet squat or leg press/.test(JSON.stringify(muscleMommyJson.days.map((day) => day.exercises.map((exercise) => exercise.name)))), false);
assert.equal(/75-90|75–90/.test(JSON.stringify(muscleMommyJson)), false);
assert.equal(muscleMommy.strengthDays[1].exercises[0].block, "glute");
assert.equal(muscleMommy.strengthDays[2].muscleUpSkillDay, true);
assert.equal(muscleMommy.strengthDays[4].exercises[0].block, "skill");
assert.ok(muscleMommy.strengthDays[0].optionalExtras.length >= 1);
assert.match(muscleMommy.strengthDays[0].oneHourPlan, /Cardio 8-10 min/);
assert.equal(muscleMommy.muscleUpProgression.stages.length, 4);
assert.match(muscleMommy.muscleUpProgression.stages[0].moveOnWhen, /strict dips/);
assert.ok((muscleMommy.muscleUpProgression.currentLevelDrills.ringAlternative || []).length);
assert.equal(muscleMommy.progression.method, "Double progression");
assert.equal(muscleMommy.progression.phases.at(-1).name, "Deload");
assert.match(muscleMommy.progression.phases.at(-1).detail, /Cut working sets/);
assert.equal(muscleMommy.deload.week, 8);
assert.ok(muscleMommy.timeGuide.oneHour);
assert.match(muscleMommy.nutritionAndRecovery.phase, /maintenance/);
assert.ok(muscleMommy.nutritionAndRecovery.adjustmentRule);
assert.equal(muscleMommy.strengthDays[0].exercises[0].logKey, "custom|muscle-mommy|muscle-mommy-Day 1-0");
assert.equal(muscleMommy.strengthDays[0].optionalExtras[0].logKey, "custom|muscle-mommy|muscle-mommy-Day 1-extra-0");
assert.equal(
    muscleMommy.strengthDays.some((day) => day.exercises.some((exercise) => exercise.logKey.includes("builtin-brodette|"))),
    false
);
assert.equal(deloadWeekNumber(muscleMommy), 8);
assert.equal(plannedSets(muscleMommy.strengthDays[0].exercises[1], { day: "Day 1", week: 8, kind: "strength", deloadWeek: 8 }), 2);
assert.equal(muscleMommy.credit.includes("Brodette"), false);
assert.equal(/brodette/i.test(JSON.stringify(muscleMommyJson)), false);

const renamed = normalizeProgramme({
    ...muscleMommy,
    name: "Placeholder rename check",
    programme: undefined,
    days: muscleMommyJson.days.map((day, dayIndex) => ({
        id: `muscle-mommy-${day.day}`,
        day: day.day,
        name: `${day.day} · ${day.name}`,
        exercises: day.exercises.map((exercise, exerciseIndex) => ({
            id: `muscle-mommy-${day.day}-${exerciseIndex}`,
            ...exercise
        }))
    }))
});
assert.equal(renamed.strengthDays[0].exercises[0].logKey, muscleMommy.strengthDays[0].exercises[0].logKey);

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
