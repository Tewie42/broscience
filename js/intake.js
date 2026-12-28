import { getSupabase, isCommunityConfigured } from "./supabase-client.js";
import {
    isBrodetteProgrammeName,
    isMuscleMommyProgrammeName,
    isHotelProgrammeName,
    libraryState,
    sameProgrammeName,
    tablesMissing
} from "./programme-data.js";
import {
    cmToInches,
    getPrefs,
    getUnits,
    inchesToCm,
    kgToLb,
    lbToKg,
    round1,
    setPref
} from "./units.js";
import { readJSON, writeJSON } from "./store.js";

const INTAKE_KEY = "broscience.intake.v1";
const CHECKIN_KEY = "broscience.checkins.v1";
const CALC_KEY = "broscience.calcForm";
const DEMO_KEY = "broscience.intakeDemo";
const NUDGE_KEY = "broscience.checkinNudgeDismissed";

export const GOALS = [
    { id: "cut", label: "Cut" },
    { id: "bulk", label: "Bulk" },
    { id: "recomp", label: "Recomp" },
    { id: "strength", label: "Strength" },
    { id: "athletic", label: "Athletic" }
];

export const EQUIPMENT = [
    { id: "gym", label: "Full gym" },
    { id: "home", label: "Home dumbbells" },
    { id: "hotel", label: "Hotel / bodyweight" }
];

export function localISODate(date = new Date()) {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
}

export function isIntakeDemo() {
    try {
        const params = new URLSearchParams(location.search);
        if (params.get("demo") === "1") sessionStorage.setItem(DEMO_KEY, "1");
        return sessionStorage.getItem(DEMO_KEY) === "1";
    } catch (err) {
        return false;
    }
}

function blankIntake() {
    return {
        heightCm: null,
        age: null,
        currentWeightKg: null,
        startingWeightKg: null,
        goalWeightKg: null,
        primaryGoal: "",
        trainingDays: null,
        equipment: "",
        injuries: "",
        targetDate: "",
        division: "",
        completedAt: "",
        skippedAt: "",
        updatedAt: ""
    };
}

function numOrNull(value) {
    if (value === "" || value == null) return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}

function cleanDivision(value) {
    return value === "bro" || value === "brodette" ? value : "";
}

function cleanGoal(value) {
    return GOALS.some((item) => item.id === value) ? value : "";
}

function cleanEquipment(value) {
    return EQUIPMENT.some((item) => item.id === value) ? value : "";
}

export function normalizeIntake(raw) {
    const next = { ...blankIntake(), ...(raw || {}) };
    next.heightCm = numOrNull(next.heightCm);
    next.age = numOrNull(next.age);
    next.currentWeightKg = numOrNull(next.currentWeightKg);
    next.startingWeightKg = numOrNull(next.startingWeightKg);
    next.goalWeightKg = numOrNull(next.goalWeightKg);
    next.trainingDays = numOrNull(next.trainingDays);
    next.primaryGoal = cleanGoal(next.primaryGoal);
    next.equipment = cleanEquipment(next.equipment);
    next.division = cleanDivision(next.division);
    next.injuries = String(next.injuries || "").slice(0, 200);
    next.targetDate = String(next.targetDate || "");
    next.completedAt = String(next.completedAt || "");
    next.skippedAt = String(next.skippedAt || "");
    next.updatedAt = String(next.updatedAt || "");
    return next;
}

function fromRow(row) {
    if (!row) return blankIntake();
    return normalizeIntake({
        heightCm: row.height_cm,
        age: row.age,
        currentWeightKg: row.current_weight_kg,
        startingWeightKg: row.starting_weight_kg,
        goalWeightKg: row.goal_weight_kg,
        primaryGoal: row.primary_goal,
        trainingDays: row.training_days,
        equipment: row.equipment,
        injuries: row.injuries,
        targetDate: row.target_date,
        completedAt: row.completed_at,
        skippedAt: row.skipped_at,
        updatedAt: row.updated_at
    });
}

function toRow(userId, intake) {
    return {
        user_id: userId,
        height_cm: intake.heightCm,
        age: intake.age,
        current_weight_kg: intake.currentWeightKg,
        starting_weight_kg: intake.startingWeightKg,
        goal_weight_kg: intake.goalWeightKg,
        primary_goal: intake.primaryGoal || null,
        training_days: intake.trainingDays,
        equipment: intake.equipment || null,
        injuries: intake.injuries || "",
        target_date: intake.targetDate || null,
        completed_at: intake.completedAt || null,
        skipped_at: intake.skippedAt || null
    };
}

function checkinFromRow(row) {
    return {
        id: row.id,
        date: row.checkin_date,
        weightKg: Number(row.weight_kg),
        waistCm: numOrNull(row.waist_cm),
        adherence: numOrNull(row.adherence),
        energy: numOrNull(row.energy),
        notes: row.notes || ""
    };
}

function storageSuffix(userId) {
    return userId || "local";
}

function readLocalIntake(userId) {
    return normalizeIntake(readJSON(`${INTAKE_KEY}.${storageSuffix(userId)}`, null) || readJSON(INTAKE_KEY, null));
}

function writeLocalIntake(userId, intake) {
    const next = normalizeIntake(intake);
    next.updatedAt = new Date().toISOString();
    writeJSON(`${INTAKE_KEY}.${storageSuffix(userId)}`, next);
    writeJSON(INTAKE_KEY, next);
    return next;
}

function readLocalCheckins(userId) {
    const rows = readJSON(`${CHECKIN_KEY}.${storageSuffix(userId)}`, null) || readJSON(CHECKIN_KEY, []);
    return Array.isArray(rows) ? rows.slice() : [];
}

function writeLocalCheckins(userId, rows) {
    const next = rows.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    writeJSON(`${CHECKIN_KEY}.${storageSuffix(userId)}`, next);
    writeJSON(CHECKIN_KEY, next);
    return next;
}

async function sessionUser() {
    if (isIntakeDemo()) return { id: "demo-user", demo: true };
    if (!isCommunityConfigured()) return null;
    try {
        const supabase = await getSupabase();
        if (!supabase) return null;
        const { data } = await supabase.auth.getSession();
        return data.session?.user || null;
    } catch (err) {
        return null;
    }
}

async function remoteReady() {
    if (isIntakeDemo() || !isCommunityConfigured()) return false;
    try {
        const supabase = await getSupabase();
        if (!supabase) return false;
        const { error } = await supabase.from("user_intake").select("user_id").limit(1);
        if (error) return false;
        return true;
    } catch (err) {
        return false;
    }
}

async function loadDivision(userId) {
    const prefs = getPrefs();
    if (!userId || userId === "demo-user" || !isCommunityConfigured()) return prefs.gender || "";
    try {
        const supabase = await getSupabase();
        const { data, error } = await supabase
            .from("profiles")
            .select("division")
            .eq("id", userId)
            .maybeSingle();
        if (error || !data) return prefs.gender || "";
        return cleanDivision(data.division) || prefs.gender || "";
    } catch (err) {
        return prefs.gender || "";
    }
}

async function saveDivision(userId, division) {
    const clean = cleanDivision(division);
    if (clean) setPref({ gender: clean });
    if (!clean || !userId || userId === "demo-user" || !(await remoteReady())) return;
    try {
        const supabase = await getSupabase();
        await supabase.from("profiles").update({ division: clean }).eq("id", userId);
    } catch (err) {
        /* Hall of Fame division is optional if that column is missing. */
    }
}

export async function currentIntakeUser() {
    return sessionUser();
}

export async function loadIntake() {
    const user = await sessionUser();
    const userId = user?.id || "";
    const local = readLocalIntake(userId);
    local.division = local.division || await loadDivision(userId);
    if (!user || user.demo || !(await remoteReady())) {
        return { user, intake: local, remote: false };
    }
    try {
        const supabase = await getSupabase();
        const { data, error } = await supabase
            .from("user_intake")
            .select("user_id, height_cm, age, current_weight_kg, starting_weight_kg, goal_weight_kg, primary_goal, training_days, equipment, injuries, target_date, completed_at, skipped_at, updated_at")
            .eq("user_id", user.id)
            .maybeSingle();
        if (error) {
            if (tablesMissing(error)) return { user, intake: local, remote: false };
            throw error;
        }
        const intake = data ? fromRow(data) : local;
        intake.division = await loadDivision(user.id) || intake.division;
        writeLocalIntake(user.id, intake);
        return { user, intake, remote: true };
    } catch (err) {
        return { user, intake: local, remote: false };
    }
}

export async function saveIntake(partial, { complete = false, skip = false } = {}) {
    const user = await sessionUser();
    const userId = user?.id || "";
    const current = (await loadIntake()).intake;
    const next = normalizeIntake({ ...current, ...partial });
    if (complete) {
        next.completedAt = next.completedAt || new Date().toISOString();
        next.skippedAt = "";
        if (next.currentWeightKg != null && next.startingWeightKg == null) {
            next.startingWeightKg = next.currentWeightKg;
        }
    }
    if (skip) next.skippedAt = next.skippedAt || new Date().toISOString();
    writeLocalIntake(userId, next);
    if (next.division) await saveDivision(userId, next.division);
    applyIntakeToCalculators(next);
    if (!user || user.demo || !(await remoteReady())) {
        return { intake: next, remote: false };
    }
    try {
        const supabase = await getSupabase();
        const { error } = await supabase.from("user_intake").upsert(toRow(user.id, next), { onConflict: "user_id" });
        if (error) {
            if (tablesMissing(error)) return { intake: next, remote: false };
            throw error;
        }
        return { intake: next, remote: true };
    } catch (err) {
        return { intake: next, remote: false };
    }
}

export function needsOnboarding(intake) {
    const row = normalizeIntake(intake);
    return !row.completedAt && !row.skippedAt;
}

export async function afterAuthHref() {
    try {
        const { intake } = await loadIntake();
        return needsOnboarding(intake) ? "onboarding.html" : "profile.html";
    } catch (err) {
        return "onboarding.html";
    }
}

function activityFromDays(days) {
    const n = Number(days);
    if (!Number.isFinite(n) || n <= 0) return "";
    if (n <= 2) return "light";
    if (n <= 4) return "moderate";
    if (n <= 6) return "very";
    return "extreme";
}

function displayWeight(kg, units) {
    if (kg == null || kg === "") return "";
    return String(round1(units === "imperial" ? kgToLb(kg) : kg));
}

function calculatorDefaultsFromIntake(intake) {
    const row = normalizeIntake(intake);
    const units = getUnits();
    const next = { units };
    if (row.division === "brodette") next.sex = "female";
    else if (row.division === "bro") next.sex = "male";
    if (row.age != null) next.age = String(row.age);
    if (row.heightCm != null) {
        next.heightCm = String(round1(row.heightCm));
        let inches = Math.round(cmToInches(row.heightCm));
        let feet = Math.floor(inches / 12);
        inches -= feet * 12;
        if (inches === 12) {
            feet += 1;
            inches = 0;
        }
        next.heightFt = String(feet);
        next.heightIn = String(inches);
    }
    if (row.currentWeightKg != null) next.weight = displayWeight(row.currentWeightKg, units);
    if (row.goalWeightKg != null) next.goal = displayWeight(row.goalWeightKg, units);
    const activity = activityFromDays(row.trainingDays);
    if (activity) next.activity = activity;
    return next;
}

export function applyIntakeToCalculators(intake) {
    const saved = readJSON(CALC_KEY, {}) || {};
    const next = { ...saved, ...calculatorDefaultsFromIntake(intake) };
    writeJSON(CALC_KEY, next);
    const row = normalizeIntake(intake);
    if (row.division) setPref({ gender: row.division });
    return next;
}

export function hydrateCalcForm(form) {
    const intake = readLocalIntake("");
    if (!intake.currentWeightKg && !intake.heightCm && !intake.goalWeightKg) return form;
    const filled = calculatorDefaultsFromIntake(intake);
    const next = { ...form };
    ["sex", "age", "heightCm", "heightFt", "heightIn", "weight", "goal", "activity"].forEach((key) => {
        if ((next[key] == null || next[key] === "") && filled[key]) next[key] = filled[key];
    });
    return next;
}

export async function loadCheckins() {
    const user = await sessionUser();
    const userId = user?.id || "";
    const local = readLocalCheckins(userId);
    if (!user || user.demo || !(await remoteReady())) {
        return { user, checkins: local, remote: false };
    }
    try {
        const supabase = await getSupabase();
        const { data, error } = await supabase
            .from("weekly_checkins")
            .select("id, checkin_date, weight_kg, waist_cm, adherence, energy, notes")
            .eq("user_id", user.id)
            .order("checkin_date", { ascending: false });
        if (error) {
            if (tablesMissing(error)) return { user, checkins: local, remote: false };
            throw error;
        }
        const checkins = (data || []).map(checkinFromRow);
        writeLocalCheckins(user.id, checkins);
        return { user, checkins, remote: true };
    } catch (err) {
        return { user, checkins: local, remote: false };
    }
}

export async function saveCheckin(entry) {
    const user = await sessionUser();
    const userId = user?.id || "";
    const date = String(entry.date || localISODate());
    const weightKg = numOrNull(entry.weightKg);
    if (weightKg == null) throw new Error("Enter your current bodyweight.");
    const row = {
        id: entry.id || crypto.randomUUID(),
        date,
        weightKg,
        waistCm: numOrNull(entry.waistCm),
        adherence: numOrNull(entry.adherence),
        energy: numOrNull(entry.energy),
        notes: String(entry.notes || "").slice(0, 300)
    };
    const local = readLocalCheckins(userId).filter((item) => item.date !== date);
    local.push(row);
    writeLocalCheckins(userId, local);

    const { intake } = await loadIntake();
    const patch = { currentWeightKg: weightKg };
    if (intake.startingWeightKg == null) patch.startingWeightKg = weightKg;
    await saveIntake(patch);

    if (!user || user.demo || !(await remoteReady())) {
        return { checkin: row, remote: false };
    }
    try {
        const supabase = await getSupabase();
        const payload = {
            user_id: user.id,
            checkin_date: date,
            weight_kg: weightKg,
            waist_cm: row.waistCm,
            adherence: row.adherence,
            energy: row.energy,
            notes: row.notes
        };
        const { data, error } = await supabase
            .from("weekly_checkins")
            .upsert(payload, { onConflict: "user_id,checkin_date" })
            .select("id, checkin_date, weight_kg, waist_cm, adherence, energy, notes")
            .maybeSingle();
        if (error) {
            if (tablesMissing(error)) return { checkin: row, remote: false };
            throw error;
        }
        return { checkin: data ? checkinFromRow(data) : row, remote: true };
    } catch (err) {
        return { checkin: row, remote: false };
    }
}

export function daysSince(dateText) {
    if (!dateText) return null;
    const then = new Date(`${dateText}T00:00:00`);
    if (Number.isNaN(then.getTime())) return null;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((today - then) / 86400000);
}

export function checkinDue(intake, checkins) {
    const row = normalizeIntake(intake);
    if (needsOnboarding(row) && !row.skippedAt) return false;
    const latest = (checkins || [])[0];
    if (!latest) {
        if (!row.completedAt) return false;
        const gap = daysSince(String(row.completedAt).slice(0, 10));
        return gap != null && gap >= 7;
    }
    const gap = daysSince(latest.date);
    return gap != null && gap >= 7;
}

export function progressSummary(intake, checkins) {
    const row = normalizeIntake(intake);
    const units = getUnits();
    const latest = (checkins || [])[0] || null;
    const previous = (checkins || [])[1] || null;
    const currentKg = latest?.weightKg ?? row.currentWeightKg;
    const startKg = row.startingWeightKg ?? currentKg;
    const goalKg = row.goalWeightKg;
    const baselineKg = previous?.weightKg ?? (latest && startKg != null && startKg !== latest.weightKg ? startKg : null);
    const deltaKg = latest && baselineKg != null ? latest.weightKg - baselineKg : null;
    const remainingKg = currentKg != null && goalKg != null ? Math.abs(goalKg - currentKg) : null;
    const show = (kg) => (kg == null ? "—" : `${displayWeight(Math.abs(kg), units)} ${units === "imperial" ? "lb" : "kg"}`);
    const signed = (kg) => {
        if (kg == null) return "—";
        const value = Number(displayWeight(kg, units));
        const unit = units === "imperial" ? "lb" : "kg";
        if (value > 0) return `+${round1(value)} ${unit}`;
        return `${round1(value)} ${unit}`;
    };
    return {
        start: show(startKg),
        current: show(currentKg),
        goal: show(goalKg),
        delta: signed(deltaKg),
        remaining: remainingKg == null ? "—" : show(remainingKg),
        latestDate: latest?.date || ""
    };
}

export function dismissCheckinNudge() {
    try {
        sessionStorage.setItem(NUDGE_KEY, localISODate());
    } catch (err) {
        /* ignore */
    }
}

export function nudgeDismissedToday() {
    try {
        return sessionStorage.getItem(NUDGE_KEY) === localISODate();
    } catch (err) {
        return false;
    }
}

function programmeBlob(item) {
    return `${item.name || ""} ${item.description || ""}`.toLowerCase();
}

export function scoreProgramme(item, intake) {
    const row = normalizeIntake(intake);
    const blob = programmeBlob(item);
    let score = 0;
    const hotel = isHotelProgrammeName(item.name) || /hotel|bodyweight|travel|on the move/.test(blob);
    const brodette = isBrodetteProgrammeName(item.name) || /brodette/.test(blob);
    const muscleMommy = isMuscleMommyProgrammeName(item.name);
    const womensGym = brodette || muscleMommy;
    const gymFive = sameProgrammeName(item.name, "Tewie's program") || /5-day|five.day|strength/.test(blob);

    if (row.equipment === "hotel") score += hotel ? 120 : -40;
    if (row.equipment === "home") {
        if (/dumbbell|home/.test(blob)) score += 50;
        if (hotel) score += 25;
        if (gymFive) score += 10;
    }
    if (row.equipment === "gym") {
        if (hotel) score -= 60;
        if (gymFive || womensGym) score += 20;
    }
    if (row.division === "brodette") score += womensGym ? 90 : 0;
    if (row.division === "bro" && womensGym) score -= 25;
    if (row.trainingDays === 4 && brodette) score += 35;
    if (row.trainingDays === 6 && muscleMommy) score += 35;
    if (row.trainingDays === 3 && hotel) score += 25;
    if (row.trainingDays === 5 && gymFive) score += 40;
    if ((row.primaryGoal === "athletic" || row.primaryGoal === "recomp") && womensGym) score += 30;
    if ((row.primaryGoal === "strength" || row.primaryGoal === "cut" || row.primaryGoal === "bulk") && gymFive) score += 30;
    const days = blob.match(/(\d)\s*-?\s*day/);
    if (days && Number(days[1]) === Number(row.trainingDays)) score += 18;
    if (item.featured) score += 4;
    return score;
}

export async function recommendProgrammes(intake) {
    const state = await libraryState();
    const ranked = (state.items || [])
        .map((item) => ({ ...item, score: scoreProgramme(item, intake) }))
        .sort((a, b) => b.score - a.score || String(a.name).localeCompare(String(b.name)));
    return {
        best: ranked[0] || null,
        others: ranked.slice(1, 3),
        comingSoon: Boolean(state.comingSoon)
    };
}

export function parseWeightToKg(value, units = getUnits()) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return null;
    const kg = units === "imperial" ? lbToKg(n) : n;
    return round1(kg);
}

export function parseHeightToCm({ cm, feet, inches }, units = getUnits()) {
    if (units === "imperial") {
        const ft = Number(feet || 0);
        const inch = Number(inches || 0);
        if (!feet && !inches) return null;
        return round1(inchesToCm((ft * 12) + inch));
    }
    return numOrNull(cm);
}

export function displayHeight(cm, units = getUnits()) {
    if (cm == null) return { cm: "", feet: "", inches: "" };
    if (units !== "imperial") return { cm: String(round1(cm)), feet: "", inches: "" };
    let inches = Math.round(cmToInches(cm));
    let feet = Math.floor(inches / 12);
    inches -= feet * 12;
    if (inches === 12) {
        feet += 1;
        inches = 0;
    }
    return { cm: String(round1(cm)), feet: String(feet), inches: String(inches) };
}

export function displayMass(kg, units = getUnits()) {
    return displayWeight(kg, units);
}

export function validateIntake(intake) {
    const row = normalizeIntake(intake);
    if (row.currentWeightKg == null || row.currentWeightKg < 30 || row.currentWeightKg > 300) {
        return "Enter a current bodyweight between 30 and 300 kg (about 66 to 660 lb).";
    }
    if (row.heightCm == null || row.heightCm < 120 || row.heightCm > 230) {
        return "Enter a height between 120 and 230 cm (about 3 ft 11 in to 7 ft 6 in).";
    }
    if (row.age != null && (row.age < 13 || row.age > 100)) {
        return "Age needs to be between 13 and 100, or left blank.";
    }
    if (!row.division) return "Choose Bro or Brodette.";
    if (row.trainingDays == null || row.trainingDays < 1 || row.trainingDays > 7) {
        return "Choose how many days a week you can train.";
    }
    if (!row.equipment) return "Choose the equipment you can use.";
    if (!row.primaryGoal) return "Choose a primary goal.";
    if (row.goalWeightKg == null || row.goalWeightKg < 30 || row.goalWeightKg > 300) {
        return "Enter a goal bodyweight between 30 and 300 kg (about 66 to 660 lb).";
    }
    return "";
}
