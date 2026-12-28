import { getSupabase, isCommunityConfigured } from "./supabase-client.js";

const LOCAL_KEY = "broscience.my-programmes.v1";
const DEMO_KEY = "broscience.programmeDemo";
const BUILTIN_ID = "builtin";
const HOTEL_ID = "builtin-hotel";
const BRODETTE_ID = "builtin-brodette";
const MUSCLE_MOMMY_ID = "muscle-mommy";
const TEMPLATE_NAME = "Tewie's program";
const HOTEL_NAME = "Bros on the Move — Hotel Room Bodyweight";
const HOTEL_CREDIT = "Tewie / Coach";
const BRODETTE_NAME = "Brodette Built — 4-Day Athletic Strength & Core Sculpt";
const BRODETTE_CREDIT = "Brodette / Coach";
export const MUSCLE_MOMMY_PROGRAMME_NAME = "Muscle Mommy — 6-Day Full Body Glute & Muscle-Up";
export const MUSCLE_MOMMY_PROGRAMME_ID = MUSCLE_MOMMY_ID;
const MUSCLE_MOMMY_CREDIT = "Coach";

export function sameProgrammeName(left, right) {
    const normal = (value) => String(value || "").trim().toLowerCase().replace(/[’‘—–]/g, (ch) => (ch === "—" || ch === "–" ? "-" : "'"));
    return normal(left) === normal(right);
}

export function isHotelProgrammeName(name) {
    return sameProgrammeName(name, HOTEL_NAME) || sameProgrammeName(name, `${HOTEL_NAME} copy`);
}

export function isBrodetteProgrammeName(name) {
    return sameProgrammeName(name, BRODETTE_NAME) || sameProgrammeName(name, `${BRODETTE_NAME} copy`);
}

export function isMuscleMommyProgrammeName(name) {
    return sameProgrammeName(name, MUSCLE_MOMMY_PROGRAMME_NAME) || sameProgrammeName(name, `${MUSCLE_MOMMY_PROGRAMME_NAME} copy`);
}

export function isFeaturedBuiltinName(name) {
    return isHotelProgrammeName(name) || isBrodetteProgrammeName(name) || isMuscleMommyProgrammeName(name);
}

function storeReps(reps) {
    const text = String(reps || "");
    if (text.length <= 40) return text;
    if (/odd min/i.test(text)) return "EMOM: burpees / plank";
    if (/wall sit/i.test(text)) return "45 s wall sit + 45 s march";
    if (/lunges/i.test(text)) return "10 lunges + 10 squats";
    return `${text.slice(0, 37)}...`;
}

function hotelExerciseNotes(exercise) {
    const bits = [];
    if (String(exercise.reps || "").length > 40) bits.push(`Plan: ${exercise.reps}`);
    if (exercise.notes) bits.push(exercise.notes);
    if (exercise.rest) bits.push(`Rest ${exercise.rest}`);
    if (exercise.rpe) bits.push(`RPE ${exercise.rpe}`);
    if (exercise.superset) bits.push(`Superset ${exercise.superset}`);
    if ((exercise.swaps || []).length) bits.push(`Swap: ${exercise.swaps.join("; ")}`);
    return bits.join(". ").slice(0, 300);
}

export function tablesMissing(error) {
    if (!error) return false;
    const blob = `${error.message || ""} ${error.code || ""} ${error.details || ""} ${error.hint || ""}`.toLowerCase();
    return blob.includes("does not exist")
        || blob.includes("schema cache")
        || blob.includes("could not find")
        || error.code === "42P01"
        || error.code === "PGRST205"
        || error.code === "PGRST204";
}

export function isDemo() {
    try {
        const params = new URLSearchParams(location.search);
        if (params.get("demo") === "1") sessionStorage.setItem(DEMO_KEY, "1");
        return sessionStorage.getItem(DEMO_KEY) === "1";
    } catch (err) {
        return false;
    }
}

function readLocal() {
    try {
        const data = JSON.parse(localStorage.getItem(LOCAL_KEY) || "");
        if (!data || !Array.isArray(data.programmes)) return { programmes: [] };
        return data;
    } catch (err) {
        return { programmes: [] };
    }
}

function writeLocal(data) {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(data));
}

function sortParts(programme) {
    programme.days = (programme.days || []).slice().sort((a, b) => a.position - b.position);
    programme.days.forEach((day) => {
        day.exercises = (day.exercises || []).slice().sort((a, b) => a.position - b.position);
    });
    return programme;
}

function summary(programme) {
    return {
        id: programme.id,
        name: programme.name,
        description: programme.description || "",
        author: programme.author || "Member",
        shared: Boolean(programme.shared),
        builtin: Boolean(programme.builtin),
        featured: Boolean(programme.featured) || isFeaturedBuiltinName(programme.name),
        featuredLabel: programme.featuredLabel
            || (isHotelProgrammeName(programme.name) ? "Featured travel programme" : "")
            || (isBrodetteProgrammeName(programme.name) || isMuscleMommyProgrammeName(programme.name) ? "Featured programme" : "")
    };
}

export async function builtinProgramme() {
    const response = await fetch(new URL("../data/programme.json", import.meta.url));
    if (!response.ok) throw new Error("load failed");
    const data = await response.json();
    return {
        id: BUILTIN_ID,
        name: data.programme || "Tewie's program",
        description: "Built-in template. Copy it to your profile if you want to change it.",
        author: "Tewie",
        shared: true,
        builtin: true,
        isActive: false,
        days: (data.strengthDays || []).map((day, dayIndex) => ({
            id: `${BUILTIN_ID}-${day.day}`,
            name: `${day.day} · ${day.name}`,
            position: dayIndex,
            exercises: (day.exercises || []).map((exercise, exerciseIndex) => ({
                id: `${BUILTIN_ID}-${day.day}-${exerciseIndex}`,
                name: exercise.name,
                sets: Number(exercise.sets) || 3,
                reps: exercise.reps || "",
                notes: exercise.notes || "",
                position: exerciseIndex
            }))
        }))
    };
}

export async function builtinHotelProgramme() {
    const response = await fetch(new URL("../data/hotel-programme.json", import.meta.url));
    if (!response.ok) throw new Error("load failed");
    const data = await response.json();
    const name = data.programme || HOTEL_NAME;
    return {
        id: HOTEL_ID,
        name,
        description: `Zero-equipment hotel room plan. ${data.daysPerWeek || 3} days, ${data.durationMin || "25-30"} min.`,
        author: data.credit || HOTEL_CREDIT,
        credit: data.credit || HOTEL_CREDIT,
        audience: data.audience || "",
        durationMin: data.durationMin || "",
        daysPerWeek: data.daysPerWeek || 3,
        blockWeeks: data.blockWeeks || 8,
        equipment: data.equipment || [],
        intensityRules: data.intensityRules || "",
        warmUp: data.warmUp || null,
        dailyTravelHabits: data.dailyTravelHabits || [],
        shared: true,
        builtin: true,
        featured: true,
        featuredLabel: "Featured travel programme",
        isActive: false,
        days: (data.days || []).map((day, dayIndex) => ({
            id: `${HOTEL_ID}-${day.day}`,
            day: day.day,
            name: `${day.day} · ${day.name}`,
            suggestedDay: day.suggestedDay || "",
            durationMin: day.durationMin || "",
            position: dayIndex,
            exercises: (day.exercises || []).map((exercise, exerciseIndex) => ({
                id: `${HOTEL_ID}-${day.day}-${exerciseIndex}`,
                name: exercise.name,
                sets: Number(exercise.sets) || 3,
                reps: exercise.reps || "",
                storeReps: storeReps(exercise.reps),
                notes: exercise.notes || "",
                rest: exercise.rest || "",
                rpe: exercise.rpe || "",
                swaps: exercise.swaps || [],
                superset: exercise.superset || null,
                position: exerciseIndex
            }))
        }))
    };
}

async function withHotelDetails(programme) {
    if (!programme || !isHotelProgrammeName(programme.name)) return programme;
    const hotel = await builtinHotelProgramme();
    const days = (programme.days || []).map((day, dayIndex) => {
        const source = hotel.days[dayIndex];
        return {
            ...day,
            suggestedDay: day.suggestedDay || source?.suggestedDay || "",
            durationMin: day.durationMin || source?.durationMin || "",
            exercises: (day.exercises || []).map((exercise, exerciseIndex) => {
                const match = (source?.exercises || []).find((item) => item.name === exercise.name)
                    || source?.exercises?.[exerciseIndex];
                if (!match) return exercise;
                return {
                    ...exercise,
                    reps: match.reps || exercise.reps,
                    notes: match.notes || exercise.notes,
                    rest: exercise.rest || match.rest,
                    rpe: exercise.rpe || match.rpe,
                    swaps: (exercise.swaps && exercise.swaps.length) ? exercise.swaps : match.swaps,
                    superset: exercise.superset || match.superset
                };
            })
        };
    });
    return {
        ...programme,
        author: HOTEL_CREDIT,
        credit: hotel.credit,
        audience: programme.audience || hotel.audience,
        durationMin: programme.durationMin || hotel.durationMin,
        daysPerWeek: programme.daysPerWeek || hotel.daysPerWeek,
        equipment: programme.equipment?.length ? programme.equipment : hotel.equipment,
        intensityRules: programme.intensityRules || hotel.intensityRules,
        warmUp: programme.warmUp || hotel.warmUp,
        dailyTravelHabits: programme.dailyTravelHabits?.length ? programme.dailyTravelHabits : hotel.dailyTravelHabits,
        featured: true,
        featuredLabel: "Featured travel programme",
        days
    };
}

export async function builtinBrodetteProgramme() {
    const response = await fetch(new URL("../data/brodette-built.json", import.meta.url));
    if (!response.ok) throw new Error("load failed");
    const data = await response.json();
    const name = data.programme || BRODETTE_NAME;
    const duration = data.sessionDurationMin || data.durationMin || "45-55";
    return {
        id: BRODETTE_ID,
        name,
        description: `Athletic strength and core sculpt. ${data.daysPerWeek || 4} days, ${duration} min.`,
        author: data.credit || BRODETTE_CREDIT,
        credit: data.credit || BRODETTE_CREDIT,
        audience: data.audience || "",
        blockWeeks: data.blockWeeks || 8,
        durationMin: duration,
        sessionDurationMin: duration,
        daysPerWeek: data.daysPerWeek || 4,
        equipment: data.equipment || [],
        intensityRules: data.intensityRules || "",
        warmUp: data.warmUp || null,
        weeklySchedule: data.weeklySchedule || [],
        nutritionAndRecovery: data.nutritionAndRecovery || null,
        shared: true,
        builtin: true,
        featured: true,
        featuredLabel: "Featured programme",
        isActive: false,
        days: (data.days || []).map((day, dayIndex) => ({
            id: `${BRODETTE_ID}-${day.day}`,
            day: day.day,
            name: `${day.day} · ${day.name}`,
            suggestedDay: "",
            durationMin: day.durationMin || "",
            position: dayIndex,
            exercises: (day.exercises || []).map((exercise, exerciseIndex) => ({
                id: `${BRODETTE_ID}-${day.day}-${exerciseIndex}`,
                name: exercise.name,
                sets: Number(exercise.sets) || 3,
                reps: exercise.reps || "",
                storeReps: storeReps(exercise.reps),
                notes: exercise.notes || "",
                rest: exercise.rest || "",
                rpe: exercise.rpe || "",
                swaps: exercise.swaps || [],
                superset: exercise.superset || null,
                position: exerciseIndex
            }))
        }))
    };
}

async function withBrodetteDetails(programme) {
    if (!programme || !isBrodetteProgrammeName(programme.name)) return programme;
    const brodette = await builtinBrodetteProgramme();
    const days = (programme.days || []).map((day, dayIndex) => {
        const source = brodette.days[dayIndex];
        return {
            ...day,
            suggestedDay: day.suggestedDay || source?.suggestedDay || "",
            durationMin: day.durationMin || source?.durationMin || "",
            exercises: (day.exercises || []).map((exercise, exerciseIndex) => {
                const match = (source?.exercises || []).find((item) => item.name === exercise.name)
                    || source?.exercises?.[exerciseIndex];
                if (!match) return exercise;
                return {
                    ...exercise,
                    reps: match.reps || exercise.reps,
                    notes: match.notes || exercise.notes,
                    rest: exercise.rest || match.rest,
                    rpe: exercise.rpe || match.rpe,
                    swaps: (exercise.swaps && exercise.swaps.length) ? exercise.swaps : match.swaps,
                    superset: exercise.superset || match.superset
                };
            })
        };
    });
    return {
        ...programme,
        author: BRODETTE_CREDIT,
        credit: brodette.credit,
        audience: programme.audience || brodette.audience,
        blockWeeks: programme.blockWeeks || brodette.blockWeeks,
        durationMin: programme.durationMin || brodette.durationMin,
        sessionDurationMin: programme.sessionDurationMin || brodette.sessionDurationMin,
        daysPerWeek: programme.daysPerWeek || brodette.daysPerWeek,
        equipment: programme.equipment?.length ? programme.equipment : brodette.equipment,
        intensityRules: programme.intensityRules || brodette.intensityRules,
        warmUp: programme.warmUp || brodette.warmUp,
        weeklySchedule: programme.weeklySchedule?.length ? programme.weeklySchedule : brodette.weeklySchedule,
        nutritionAndRecovery: programme.nutritionAndRecovery || brodette.nutritionAndRecovery,
        featured: true,
        featuredLabel: "Featured programme",
        days
    };
}

function mapLoggedExercise(programmeId, dayKey, exercise, exerciseIndex, prefix = "") {
    const id = `${programmeId}-${dayKey}-${prefix}${exerciseIndex}`;
    return {
        id,
        name: exercise.name,
        sets: Number(exercise.sets) || 3,
        reps: exercise.reps || "",
        storeReps: storeReps(exercise.reps),
        notes: exercise.notes || "",
        rest: exercise.rest || "",
        rpe: exercise.rpe || "",
        swaps: exercise.swaps || [],
        superset: exercise.superset || null,
        block: exercise.block || "",
        order: exercise.order || exerciseIndex + 1,
        position: exerciseIndex
    };
}

function muscleMommyProgression(data) {
    const outline = data.progression?.weeklyOutline || [];
    return {
        method: data.progression?.method || "Double progression",
        rules: [data.progression?.rule].filter(Boolean),
        phases: outline.map((item) => ({
            weeks: item.weeks,
            name: String(item.weeks) === "8" || /deload/i.test(item.focus || "") ? "Deload" : `Weeks ${item.weeks}`,
            detail: (String(item.weeks) === "8" && data.deload?.rule) ? data.deload.rule : (item.focus || "")
        }))
    };
}

export async function builtinMuscleMommyProgramme() {
    const response = await fetch(new URL("../data/muscle-mommy.json", import.meta.url));
    if (!response.ok) throw new Error("load failed");
    const data = await response.json();
    const duration = data.sessionDurationMin || data.durationMin || "75-90";
    return {
        id: MUSCLE_MOMMY_ID,
        name: MUSCLE_MOMMY_PROGRAMME_NAME,
        description: `Full-body glute and muscle-up plan. ${data.daysPerWeek || 6} days, ${duration} min.`,
        author: MUSCLE_MOMMY_CREDIT,
        credit: MUSCLE_MOMMY_CREDIT,
        audience: data.audience || "",
        blockWeeks: data.blockWeeks || 8,
        durationMin: duration,
        sessionDurationMin: duration,
        sessionDurationRangeMin: data.sessionDurationRangeMin || "",
        daysPerWeek: data.daysPerWeek || 6,
        equipment: data.equipment || [],
        intensityRules: data.intensityRules || "",
        warmUp: data.warmUp || null,
        weeklySchedule: data.weeklySchedule || [],
        scheduleNote: data.scheduleNote || "",
        sessionStructure: data.sessionStructure || [],
        gluteVolume: data.gluteVolume || null,
        muscleUpProgression: data.muscleUpProgression || null,
        progression: muscleMommyProgression(data),
        deload: data.deload || null,
        coreWork: data.coreWork || null,
        timeGuide: data.timeGuide || null,
        nutritionAndRecovery: data.nutritionAndRecovery || null,
        shared: true,
        builtin: true,
        featured: true,
        featuredLabel: "Featured programme",
        isActive: false,
        days: (data.days || []).map((day, dayIndex) => ({
            id: `${MUSCLE_MOMMY_ID}-${day.day}`,
            day: day.day,
            name: `${day.day} · ${day.name}`,
            suggestedDay: "",
            durationMin: day.durationMin || "",
            gluteDayType: day.gluteDayType || "",
            muscleUpSkillDay: Boolean(day.muscleUpSkillDay),
            directGluteSets: day.directGluteSets || "",
            workingSets: day.workingSets || "",
            cardio: day.cardio || null,
            activation: day.activation || null,
            optionalExtras: (day.optionalExtras || []).map((exercise, exerciseIndex) => (
                mapLoggedExercise(MUSCLE_MOMMY_ID, day.day, exercise, exerciseIndex, "extra-")
            )),
            oneHourPlan: day.oneHourPlan || "",
            position: dayIndex,
            exercises: (day.exercises || []).map((exercise, exerciseIndex) => (
                mapLoggedExercise(MUSCLE_MOMMY_ID, day.day, exercise, exerciseIndex)
            ))
        }))
    };
}

async function withMuscleMommyDetails(programme) {
    if (!programme || !isMuscleMommyProgrammeName(programme.name)) return programme;
    const muscleMommy = await builtinMuscleMommyProgramme();
    const days = (programme.days || []).map((day, dayIndex) => {
        const source = muscleMommy.days[dayIndex];
        return {
            ...day,
            day: day.day || source?.day || "",
            suggestedDay: "",
            durationMin: day.durationMin || source?.durationMin || "",
            gluteDayType: day.gluteDayType || source?.gluteDayType || "",
            muscleUpSkillDay: day.muscleUpSkillDay ?? source?.muscleUpSkillDay ?? false,
            directGluteSets: day.directGluteSets || source?.directGluteSets || "",
            workingSets: day.workingSets || source?.workingSets || "",
            cardio: day.cardio || source?.cardio || null,
            activation: day.activation || source?.activation || null,
            optionalExtras: (day.optionalExtras && day.optionalExtras.length) ? day.optionalExtras : (source?.optionalExtras || []),
            oneHourPlan: day.oneHourPlan || source?.oneHourPlan || "",
            exercises: (day.exercises || []).map((exercise, exerciseIndex) => {
                const match = (source?.exercises || []).find((item) => item.name === exercise.name)
                    || source?.exercises?.[exerciseIndex];
                if (!match) return exercise;
                return {
                    ...exercise,
                    reps: match.reps || exercise.reps,
                    notes: match.notes || exercise.notes,
                    rest: exercise.rest || match.rest,
                    rpe: exercise.rpe || match.rpe,
                    swaps: (exercise.swaps && exercise.swaps.length) ? exercise.swaps : match.swaps,
                    superset: exercise.superset || match.superset,
                    block: exercise.block || match.block
                };
            })
        };
    });
    return {
        ...programme,
        author: MUSCLE_MOMMY_CREDIT,
        credit: muscleMommy.credit,
        audience: programme.audience || muscleMommy.audience,
        blockWeeks: programme.blockWeeks || muscleMommy.blockWeeks,
        durationMin: programme.durationMin || muscleMommy.durationMin,
        sessionDurationMin: programme.sessionDurationMin || muscleMommy.sessionDurationMin,
        sessionDurationRangeMin: programme.sessionDurationRangeMin || muscleMommy.sessionDurationRangeMin,
        daysPerWeek: programme.daysPerWeek || muscleMommy.daysPerWeek,
        equipment: programme.equipment?.length ? programme.equipment : muscleMommy.equipment,
        intensityRules: programme.intensityRules || muscleMommy.intensityRules,
        warmUp: programme.warmUp || muscleMommy.warmUp,
        weeklySchedule: programme.weeklySchedule?.length ? programme.weeklySchedule : muscleMommy.weeklySchedule,
        scheduleNote: programme.scheduleNote || muscleMommy.scheduleNote,
        sessionStructure: programme.sessionStructure?.length ? programme.sessionStructure : muscleMommy.sessionStructure,
        gluteVolume: programme.gluteVolume || muscleMommy.gluteVolume,
        muscleUpProgression: programme.muscleUpProgression || muscleMommy.muscleUpProgression,
        progression: programme.progression || muscleMommy.progression,
        deload: programme.deload || muscleMommy.deload,
        coreWork: programme.coreWork || muscleMommy.coreWork,
        timeGuide: programme.timeGuide || muscleMommy.timeGuide,
        nutritionAndRecovery: programme.nutritionAndRecovery || muscleMommy.nutritionAndRecovery,
        featured: true,
        featuredLabel: "Featured programme",
        days
    };
}

async function withBuiltinDetails(programme) {
    return withMuscleMommyDetails(await withBrodetteDetails(await withHotelDetails(programme)));
}

async function currentOwner() {
    if (isDemo()) return { id: "demo-user", author: "You" };
    if (!isCommunityConfigured()) return null;
    const supabase = await getSupabase();
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    if (!data.session) return null;
    const id = data.session.user.id;
    let author = "You";
    const { data: profile } = await supabase.from("profiles").select("username, display_name").eq("id", id).maybeSingle();
    if (profile) author = profile.display_name || profile.username || author;
    return { id, author };
}

async function backend() {
    if (isDemo() || !isCommunityConfigured()) return "local";
    try {
        const supabase = await getSupabase();
        if (!supabase) return "local";
        const { error } = await supabase.from("programmes").select("id").limit(1);
        if (error) return "local";
        return "remote";
    } catch (err) {
        return "local";
    }
}

function fromRows(row) {
    const profile = row.profiles || {};
    const programme = {
        id: row.id,
        ownerId: row.owner_id,
        name: row.name,
        description: row.description || "",
        shared: Boolean(row.shared),
        isActive: Boolean(row.is_active),
        author: sameProgrammeName(row.name, HOTEL_NAME)
            ? HOTEL_CREDIT
            : sameProgrammeName(row.name, BRODETTE_NAME)
                ? BRODETTE_CREDIT
                : isMuscleMommyProgrammeName(row.name)
                    ? MUSCLE_MOMMY_CREDIT
                    : (profile.display_name || profile.username || (sameProgrammeName(row.name, TEMPLATE_NAME) ? "Tewie" : "Member")),
        builtin: false,
        days: (row.programme_days || []).map((day) => ({
            id: day.id,
            name: day.name,
            position: day.position,
            exercises: (day.programme_exercises || []).map((exercise) => ({
                id: exercise.id,
                name: exercise.name,
                sets: exercise.sets,
                reps: exercise.reps || "",
                notes: exercise.notes || "",
                position: exercise.position
            }))
        }))
    };
    return sortParts(programme);
}

const WITH_AUTHOR = "id, name, description, shared, is_active, owner_id, profiles(username, display_name), programme_days(id, name, position, programme_exercises(id, name, sets, reps, notes, position))";
const WITHOUT_AUTHOR = "id, name, description, shared, is_active, owner_id, programme_days(id, name, position, programme_exercises(id, name, sets, reps, notes, position))";

async function remoteRows(apply) {
    const supabase = await getSupabase();
    const { data: auth } = await supabase.auth.getSession();
    const columns = auth.session ? WITH_AUTHOR : WITHOUT_AUTHOR;
    const result = await apply(supabase.from("programmes").select(columns));
    if (result.error) throw result.error;
    return (result.data || []).map(fromRows);
}

async function remoteMine(ownerId) {
    return remoteRows((query) => query.eq("owner_id", ownerId));
}

async function remoteShared() {
    return remoteRows((query) => query.eq("shared", true));
}

async function replaceChildren(supabase, programme) {
    const { error: clearError } = await supabase.from("programme_days").delete().eq("programme_id", programme.id);
    if (clearError) throw clearError;
    for (const day of programme.days) {
        const { data: dayRow, error: dayError } = await supabase.from("programme_days").insert({
            programme_id: programme.id,
            owner_id: programme.ownerId,
            name: day.name,
            position: day.position
        }).select("id").single();
        if (dayError) throw dayError;
        if (!day.exercises.length) continue;
        const { error: exerciseError } = await supabase.from("programme_exercises").insert(day.exercises.map((exercise) => ({
            day_id: dayRow.id,
            programme_id: programme.id,
            owner_id: programme.ownerId,
            name: exercise.name,
            sets: Math.min(20, Math.max(1, Number(exercise.sets) || 1)),
            reps: storeReps(exercise.reps),
            notes: String(exercise.notes || "").slice(0, 300),
            position: exercise.position
        })));
        if (exerciseError) throw exerciseError;
    }
}

function newId() {
    return crypto.randomUUID();
}

function emptyProgramme(owner) {
    return {
        id: newId(),
        ownerId: owner.id,
        author: owner.author,
        name: "New programme",
        description: "",
        shared: false,
        isActive: false,
        builtin: false,
        days: [{
            id: newId(),
            name: "Day 1",
            position: 0,
            exercises: [{ id: newId(), name: "Squat", sets: 3, reps: "5", notes: "", position: 0 }]
        }]
    };
}

function cloneProgramme(source, owner) {
    return {
        id: newId(),
        ownerId: owner.id,
        author: owner.author,
        name: `${source.name} copy`.slice(0, 80),
        description: source.description || "",
        shared: false,
        isActive: false,
        builtin: false,
        days: (source.days || []).map((day, dayIndex) => ({
            id: newId(),
            name: day.name,
            position: dayIndex,
            exercises: (day.exercises || []).map((exercise, exerciseIndex) => ({
                id: newId(),
                name: exercise.name,
                sets: exercise.sets,
                reps: exercise.storeReps || storeReps(exercise.reps),
                notes: exercise.storeReps || String(exercise.reps || "").length > 40
                    ? hotelExerciseNotes(exercise)
                    : (exercise.notes || ""),
                position: exerciseIndex
            }))
        }))
    };
}

async function persist(programme) {
    const where = await backend();
    if (where === "local") {
        const data = readLocal();
        if (programme.isActive) {
            data.programmes.forEach((item) => {
                if (item.id !== programme.id) item.isActive = false;
            });
        }
        const index = data.programmes.findIndex((item) => item.id === programme.id);
        if (index === -1) data.programmes.push(programme);
        else data.programmes[index] = programme;
        writeLocal(data);
        return programme;
    }
    const supabase = await getSupabase();
    const existing = programme.persisted;
    if (!existing) {
        const { data, error } = await supabase.from("programmes").insert({
            owner_id: programme.ownerId,
            name: programme.name,
            description: programme.description,
            shared: programme.shared,
            is_active: programme.isActive
        }).select("id").single();
        if (error) throw error;
        programme.id = data.id;
        programme.persisted = true;
    } else {
        const { error } = await supabase.from("programmes").update({
            name: programme.name,
            description: programme.description,
            shared: programme.shared,
            is_active: programme.isActive
        }).eq("id", programme.id);
        if (error) throw error;
    }
    await replaceChildren(supabase, programme);
    return programme;
}

async function builtinSummaries() {
    return [
        summary(await builtinProgramme()),
        summary(await builtinHotelProgramme()),
        summary(await builtinBrodetteProgramme()),
        summary(await builtinMuscleMommyProgramme())
    ];
}

function missingBuiltins(builtins, existing) {
    return builtins.filter((item) => !existing.some((other) => sameProgrammeName(other.name, item.name)));
}

export async function libraryState() {
    const where = await backend();
    const builtins = await builtinSummaries();
    if (where === "remote") {
        try {
            const remote = (await remoteShared()).map(summary);
            return { comingSoon: false, phonePreview: false, items: [...missingBuiltins(builtins, remote), ...remote] };
        } catch (err) {
            if (!tablesMissing(err)) throw err;
        }
    }
    const shared = readLocal().programmes.filter((item) => item.shared).map(summary);
    return { comingSoon: !isDemo(), phonePreview: isDemo(), items: [...missingBuiltins(builtins, shared), ...shared] };
}

export async function getProgramme(id) {
    if (id === BUILTIN_ID) return builtinProgramme();
    if (id === HOTEL_ID) return builtinHotelProgramme();
    if (id === BRODETTE_ID) return builtinBrodetteProgramme();
    if (id === MUSCLE_MOMMY_ID) return builtinMuscleMommyProgramme();
    const where = await backend();
    if (where === "local") {
        const found = readLocal().programmes.find((item) => item.id === id);
        return found ? withBuiltinDetails(sortParts(found)) : null;
    }
    const supabase = await getSupabase();
    const { data: auth } = await supabase.auth.getSession();
    const columns = auth.session ? WITH_AUTHOR : WITHOUT_AUTHOR;
    const { data, error } = await supabase.from("programmes").select(columns).eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? withBuiltinDetails(fromRows(data)) : null;
}

export async function listMine() {
    const owner = await currentOwner();
    if (!owner) return { owner: null, programmes: [], comingSoon: false };
    const where = await backend();
    if (where === "local") {
        const programmes = await Promise.all(readLocal().programmes
            .filter((item) => item.ownerId === owner.id)
            .map((item) => withBuiltinDetails(sortParts(item))));
        return { owner, programmes, comingSoon: !isDemo(), phonePreview: isDemo() };
    }
    try {
        const programmes = await Promise.all((await remoteMine(owner.id)).map((item) => withBuiltinDetails(item)));
        programmes.forEach((item) => {
            item.persisted = true;
        });
        return { owner, programmes, comingSoon: false, phonePreview: false };
    } catch (err) {
        if (!tablesMissing(err)) throw err;
        return { owner, programmes: [], comingSoon: true, phonePreview: false };
    }
}

export async function saveProgramme(programme) {
    return persist(programme);
}

export async function createProgramme() {
    const owner = await currentOwner();
    if (!owner) return null;
    const where = await backend();
    const mine = where === "local"
        ? readLocal().programmes.filter((item) => item.ownerId === owner.id)
        : await remoteMine(owner.id);
    const programme = emptyProgramme(owner);
    programme.isActive = mine.length === 0;
    programme.persisted = false;
    return persist(programme);
}

export async function deleteProgramme(id) {
    const where = await backend();
    if (where === "local") {
        const data = readLocal();
        data.programmes = data.programmes.filter((item) => item.id !== id);
        writeLocal(data);
        return;
    }
    const supabase = await getSupabase();
    const { error } = await supabase.from("programmes").delete().eq("id", id);
    if (error) throw error;
}

export async function copyProgramme(id) {
    const owner = await currentOwner();
    if (!owner) return { needsLogin: true };
    const source = await getProgramme(id);
    if (!source) return { missing: true };
    const where = await backend();
    const mine = where === "local"
        ? readLocal().programmes.filter((item) => item.ownerId === owner.id)
        : await remoteMine(owner.id);
    const copy = cloneProgramme(source, owner);
    copy.isActive = mine.length === 0;
    copy.persisted = false;
    await persist(copy);
    return { programme: copy };
}

export async function copyAndActivateProgramme(id) {
    const result = await copyProgramme(id);
    if (!result.programme) return result;
    const programme = result.programme;
    programme.isActive = true;
    await persist(programme);
    return { programme };
}

export async function loadTrainingProgramme() {
    const active = await loadActiveProgramme();
    if (active) return { programme: active, source: "active" };
    if (await backend() !== "remote") return null;
    try {
        const shared = await remoteShared();
        const template = shared.find((item) => sameProgrammeName(item.name, TEMPLATE_NAME));
        if (!template) return null;
        return { programme: template, source: "shared" };
    } catch (err) {
        return null;
    }
}

export async function loadActiveProgramme() {
    const owner = await currentOwner();
    if (!owner) return null;
    const where = await backend();
    if (where === "local") {
        const found = readLocal().programmes.find((item) => item.ownerId === owner.id && item.isActive) || null;
        return found ? withBuiltinDetails(found) : null;
    }
    try {
        const mine = await remoteMine(owner.id);
        const found = mine.find((item) => item.isActive) || null;
        return found ? withBuiltinDetails(found) : null;
    } catch (err) {
        return null;
    }
}
