import {
    isBrodetteProgrammeName,
    isMuscleMommyProgrammeName,
    isHotelProgrammeName,
    sameProgrammeName
} from "./programme-data.js";
import { blockPlan } from "./progression.js";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKDAY_SET = new Set(WEEKDAYS);
const TEWIE_NAME = "Tewie's program";

export function customLogKey(programmeId, exerciseId) {
    return `custom|${programmeId}|${exerciseId}`;
}

export function isTewieProgrammeName(name) {
    return sameProgrammeName(name, TEWIE_NAME);
}

export function isTemplateShape(data) {
    return Boolean(data && Array.isArray(data.strengthDays) && Array.isArray(data.weeklySchedule) && (data.programme || data.name));
}

export function programmeBodyweightOnly(programme) {
    if (isHotelProgrammeName(programme?.name || programme?.programme)) return true;
    const gear = (programme?.equipment || []).join(" ").toLowerCase();
    return /none|zero equipment|no equipment|bodyweight only/.test(gear);
}

function weekdayFromDay(day) {
    if (WEEKDAY_SET.has(day?.day)) return day.day;
    const match = String(day?.name || "").match(/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)\b/);
    return match ? match[1] : "";
}

function sessionTitle(day) {
    const name = String(day?.name || "").trim();
    const weekday = weekdayFromDay(day);
    if (weekday && name.startsWith(`${weekday} · `)) return name.slice(weekday.length + 3).trim() || name;
    const dayLabel = String(day?.day || "").trim();
    if (dayLabel && name.startsWith(`${dayLabel} · `)) return name.slice(dayLabel.length + 3).trim() || name;
    return name || dayLabel || "Session";
}

function dayTabKey(day, index) {
    return weekdayFromDay(day) || String(day?.day || "").trim() || `Day ${index + 1}`;
}

function stableExerciseId(programmeId, day, exercise, index) {
    if (exercise?.id) return String(exercise.id);
    const dayKey = day?.id || day?.day || day?.name || "day";
    return `${programmeId}-${dayKey}-${index}`;
}

function normalizeExercise(exercise, index, { programmeId, day, useCustomKeys }) {
    const id = stableExerciseId(programmeId, day, exercise, index);
    return {
        id,
        order: exercise.order || (exercise.position != null ? Number(exercise.position) + 1 : index + 1),
        name: exercise.name || "Exercise",
        sets: exercise.sets,
        reps: exercise.reps || "",
        rest: exercise.rest || "",
        rpe: exercise.rpe || "",
        startLoad: exercise.startLoad || "",
        notes: exercise.notes || "",
        swaps: Array.isArray(exercise.swaps) ? exercise.swaps.filter(Boolean) : [],
        superset: exercise.superset || null,
        block: exercise.block || "",
        logKey: useCustomKeys ? customLogKey(programmeId, id) : undefined
    };
}

function normalizeLoggedList(exercises, { programmeId, day, useCustomKeys }) {
    return (exercises || []).map((exercise, exerciseIndex) => normalizeExercise(exercise, exerciseIndex, {
        programmeId,
        day,
        useCustomKeys
    }));
}

function defaultProgression(programme, plan) {
    if (programme.progression?.phases || programme.progression?.rules) return programme.progression;
    if (programme.progression?.weeklyOutline) {
        return {
            method: programme.progression.method || "Double progression",
            rules: [programme.progression.rule].filter(Boolean),
            phases: programme.progression.weeklyOutline.map((item) => ({
                weeks: item.weeks,
                name: String(item.weeks) === "8" || /deload/i.test(item.focus || "") ? "Deload" : `Weeks ${item.weeks}`,
                detail: (String(item.weeks) === "8" && programme.deload?.rule) ? programme.deload.rule : (item.focus || "")
            }))
        };
    }
    if (programme.progression) return programme.progression;
    const rules = [];
    if (programme.intensityRules) rules.push(programme.intensityRules);
    rules.push("When every working set hits the top of the range, add a rep, a little load, or a harder variation next time.");
    rules.push("If a set falls short, keep the same target or make the next session slightly easier.");
    const phases = [];
    if (plan.weeks > 1) {
        phases.push({
            weeks: `1-${plan.weeks - 1}`,
            detail: "Add reps or load when earned. Leave the prescribed reps in reserve."
        });
    }
    phases.push({
        weeks: String(plan.deloadWeek),
        name: "Deload",
        detail: "Deload week: 2 sets, easier work, stop well short of failure."
    });
    return {
        method: `${plan.weeks}-week block`,
        rules,
        phases
    };
}

function weeklyScheduleFromDays(programme, strengthDays) {
    if (Array.isArray(programme.weeklySchedule) && programme.weeklySchedule.length) {
        return programme.weeklySchedule.map((item) => ({
            day: item.day,
            morning: item.morning || item.focus || "",
            evening: item.evening || "",
            focus: item.focus || item.morning || ""
        }));
    }
    const suggested = strengthDays.filter((day) => WEEKDAY_SET.has(day.suggestedDay));
    if (suggested.length) {
        return WEEKDAYS.map((weekday) => {
            const match = suggested.find((day) => day.suggestedDay === weekday);
            return {
                day: weekday,
                morning: match ? match.name : "Rest",
                evening: "",
                focus: match ? match.name : "Rest"
            };
        });
    }
    return strengthDays.map((day) => ({
        day: day.day,
        morning: day.name,
        evening: "",
        focus: day.name
    }));
}

function creditLine(programme) {
    if (programme.credit) return programme.credit;
    if (isBrodetteProgrammeName(programme.name)) return "Brodette / Coach";
    if (isMuscleMommyProgrammeName(programme.name)) return "Coach";
    if (isHotelProgrammeName(programme.name)) return "Tewie / Coach";
    return programme.author || "";
}

export function markTewieTemplate(data) {
    return {
        ...data,
        programme: data.programme || TEWIE_NAME,
        logStyle: "tewie",
        bodyweightOnly: false,
        template: "tewie"
    };
}

export function normalizeProgramme(programme, extras = {}) {
    if (!programme) return null;
    if (isTemplateShape(programme) && (programme.logStyle === "tewie" || isTewieProgrammeName(programme.programme || programme.name))) {
        return markTewieTemplate(programme);
    }
    if (isTemplateShape(programme) && programme.strengthDays?.length && !programme.days) {
        return {
            ...programme,
            programme: programme.programme || programme.name,
            logStyle: programme.logStyle || "custom",
            bodyweightOnly: programmeBodyweightOnly(programme),
            source: extras.source || programme.source || ""
        };
    }

    const programmeId = String(programme.id || programme.name || "programme");
    const useCustomKeys = extras.useCustomKeys !== false;
    const plan = blockPlan(programme);
    const rawDays = programme.days || [];
    const mappedDays = rawDays.map((day, index) => {
        const weekday = weekdayFromDay(day);
        const suggestedDay = WEEKDAY_SET.has(day.suggestedDay) ? day.suggestedDay : "";
        const key = suggestedDay && !weekday ? suggestedDay : dayTabKey(day, index);
        return {
            id: day.id || `${programmeId}-${key}`,
            day: key,
            suggestedDay,
            name: sessionTitle(day),
            durationMin: day.durationMin || programme.sessionDurationMin || programme.durationMin || "",
            gluteDayType: day.gluteDayType || "",
            muscleUpSkillDay: Boolean(day.muscleUpSkillDay),
            cardio: day.cardio || null,
            activation: day.activation || null,
            optionalExtras: normalizeLoggedList(day.optionalExtras, { programmeId, day, useCustomKeys }),
            oneHourPlan: day.oneHourPlan || "",
            exercises: (day.exercises || []).map((exercise, exerciseIndex) => normalizeExercise(exercise, exerciseIndex, {
                programmeId,
                day,
                useCustomKeys
            }))
        };
    });

    const strengthDays = mappedDays.map((day) => ({
        day: day.day,
        name: day.name,
        durationMin: day.durationMin,
        suggestedDay: day.suggestedDay,
        gluteDayType: day.gluteDayType,
        muscleUpSkillDay: day.muscleUpSkillDay,
        cardio: day.cardio,
        activation: day.activation,
        optionalExtras: day.optionalExtras,
        oneHourPlan: day.oneHourPlan,
        exercises: day.exercises
    }));

    const weeklySchedule = weeklyScheduleFromDays(programme, mappedDays);
    const credit = creditLine(programme);

    return {
        id: programmeId,
        programme: programme.name || programme.programme || "Programme",
        description: programme.description || "",
        audience: programme.audience || "",
        credit,
        author: programme.author || credit,
        source: extras.source || "",
        logStyle: useCustomKeys ? "custom" : "tewie",
        bodyweightOnly: programmeBodyweightOnly(programme),
        blockWeeks: plan.weeks,
        morningSessionMaxMin: programme.sessionDurationMin || programme.durationMin || "",
        intensityRules: programme.intensityRules || "",
        shoulderWarning: programme.shoulderWarning || "",
        warmUp: programme.warmUp || null,
        weeklySchedule,
        scheduleNote: programme.scheduleNote || "",
        sessionStructure: programme.sessionStructure || [],
        gluteVolume: programme.gluteVolume || null,
        muscleUpProgression: programme.muscleUpProgression || null,
        strengthDays,
        evening: programme.evening || null,
        progression: defaultProgression(programme, plan),
        deload: programme.deload || null,
        coreWork: programme.coreWork || null,
        timeGuide: programme.timeGuide || null,
        foodAndSteps: programme.foodAndSteps || null,
        nutritionAndRecovery: programme.nutritionAndRecovery || null,
        dailyTravelHabits: programme.dailyTravelHabits || [],
        cutPlan: null,
        athlete: null,
        equipment: programme.equipment || [],
        daysPerWeek: programme.daysPerWeek || strengthDays.length,
        sequenceDays: mappedDays.every((day) => !WEEKDAY_SET.has(day.day))
    };
}

export function usesCustomLogs(data) {
    return data?.logStyle === "custom";
}
