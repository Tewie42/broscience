import { getSupabase, isCommunityConfigured } from "./supabase-client.js";

export const PROGRAMME_LOG_KEY = "broscience.programme.logs.v1";
export const DIFFICULTY_VALUES = ["easy", "good", "grinder"];

const PROGRAMME_LOG_SELECT_FULL = "exercise_key, session_date, week, sets, difficulty, logged_rpe, shoulder_off";
const PROGRAMME_LOG_SELECT_BASE = "exercise_key, session_date, week, sets";

function sessionList(store, key) {
    if (!store.exercises[key]) store.exercises[key] = [];
    return store.exercises[key];
}

export function missingRemoteShape(error) {
    const message = String(error?.message || error?.error_description || "");
    const code = String(error?.code || "");
    const blob = `${message} ${code} ${error?.details || ""} ${error?.hint || ""}`.toLowerCase();
    return (
        blob.includes("does not exist") ||
        blob.includes("schema cache") ||
        blob.includes("could not find") ||
        blob.includes("failed to fetch") ||
        code === "42P01" ||
        code === "42703" ||
        code === "PGRST204" ||
        code === "PGRST205"
    );
}

export function normalizeDifficulty(value) {
    const text = String(value ?? "").trim().toLowerCase();
    return DIFFICULTY_VALUES.includes(text) ? text : null;
}

export function normalizeLoggedRpe(value) {
    if (value == null || value === "") return null;
    const amount = Number(value);
    if (!Number.isInteger(amount) || amount < 1 || amount > 10) return null;
    return amount;
}

export function normalizeShoulderOff(value) {
    return value === true || value === "true" || value === 1 || value === "1";
}

export function localRatingFromEntry(entry) {
    return {
        difficulty: normalizeDifficulty(entry?.difficulty),
        loggedRpe: normalizeLoggedRpe(entry?.loggedRpe),
        shoulderOff: normalizeShoulderOff(entry?.shoulderOff)
    };
}

export function remoteRatingFromRow(row) {
    return {
        difficulty: normalizeDifficulty(row?.difficulty),
        loggedRpe: normalizeLoggedRpe(row?.logged_rpe ?? row?.loggedRpe),
        shoulderOff: normalizeShoulderOff(row?.shoulder_off ?? row?.shoulderOff)
    };
}

export function programmeLogToRemote(key, entry, userId) {
    const rating = localRatingFromEntry(entry);
    return {
        user_id: userId,
        exercise_key: key,
        session_date: entry?.date,
        week: entry?.week,
        sets: Array.isArray(entry?.sets) ? entry.sets : [],
        difficulty: rating.difficulty,
        logged_rpe: rating.loggedRpe,
        shoulder_off: rating.shoulderOff
    };
}

export function programmeLogFromRemote(row) {
    const date = String(row?.session_date || "").slice(0, 10);
    const week = Number(row?.week);
    if (!row?.exercise_key || !date || !Number.isInteger(week)) return null;
    const rating = remoteRatingFromRow(row);
    return {
        exerciseKey: row.exercise_key,
        date,
        week,
        sets: Array.isArray(row.sets) ? row.sets : [],
        difficulty: rating.difficulty,
        loggedRpe: rating.loggedRpe,
        shoulderOff: rating.shoulderOff
    };
}

function hasOwn(object, key) {
    return Boolean(object) && Object.prototype.hasOwnProperty.call(object, key);
}

export function mergeProgrammeLogRows(store, rows) {
    const next = store && typeof store === "object" ? store : { exercises: {} };
    if (!next.exercises || typeof next.exercises !== "object") next.exercises = {};
    let changed = false;
    (rows || []).forEach((row) => {
        const remote = programmeLogFromRemote(row);
        if (!remote) return;
        const list = sessionList(next, remote.exerciseKey);
        const local = list.find((item) => item.date === remote.date && item.week === remote.week);
        if (!local) {
            list.push({
                date: remote.date,
                week: remote.week,
                sets: remote.sets,
                difficulty: remote.difficulty,
                loggedRpe: remote.loggedRpe,
                shoulderOff: remote.shoulderOff
            });
            changed = true;
            return;
        }
        // Keep unsynced local edits. Only fill rating fields the phone copy never stored.
        if (!hasOwn(local, "difficulty") && remote.difficulty != null) {
            local.difficulty = remote.difficulty;
            changed = true;
        }
        if (!hasOwn(local, "loggedRpe") && remote.loggedRpe != null) {
            local.loggedRpe = remote.loggedRpe;
            changed = true;
        }
        if (!hasOwn(local, "shoulderOff") && remote.shoulderOff) {
            local.shoulderOff = remote.shoulderOff;
            changed = true;
        }
    });
    return { store: next, changed };
}

async function selectProgrammeLogs(supabase) {
    const full = await supabase.from("programme_logs").select(PROGRAMME_LOG_SELECT_FULL);
    if (!full.error) return full;
    if (!missingRemoteShape(full.error)) return full;
    return supabase.from("programme_logs").select(PROGRAMME_LOG_SELECT_BASE);
}

export async function mergeRemoteLogs(store) {
    const result = { store, changed: false };
    if (!isCommunityConfigured()) return result;
    try {
        const supabase = await getSupabase();
        if (!supabase) return result;
        const { data: auth } = await supabase.auth.getSession();
        if (!auth.session) return result;
        const { data, error } = await selectProgrammeLogs(supabase);
        if (error || !Array.isArray(data)) return result;
        return mergeProgrammeLogRows(store, data);
    } catch (err) {
        return result;
    }
}

async function upsertProgrammeLog(supabase, payload) {
    const full = await supabase.from("programme_logs").upsert(payload, {
        onConflict: "user_id,exercise_key,session_date,week"
    });
    if (!full.error) return full;
    if (!missingRemoteShape(full.error)) return full;
    const { difficulty, logged_rpe, shoulder_off, ...base } = payload;
    return supabase.from("programme_logs").upsert(base, {
        onConflict: "user_id,exercise_key,session_date,week"
    });
}

export async function pushProgrammeSession(key, entry) {
    if (!isCommunityConfigured() || !key || !entry) return;
    try {
        const supabase = await getSupabase();
        if (!supabase) return;
        const { data: auth } = await supabase.auth.getSession();
        if (!auth.session) return;
        const has = (entry.sets || []).some((set) => set.reps || set.kg != null);
        const match = {
            user_id: auth.session.user.id,
            exercise_key: key,
            session_date: entry.date,
            week: entry.week
        };
        if (!has) {
            await supabase.from("programme_logs").delete().match(match);
            return;
        }
        await upsertProgrammeLog(supabase, programmeLogToRemote(key, entry, auth.session.user.id));
    } catch (err) {
        /* The phone copy already saved. Remote sync can wait. */
    }
}
