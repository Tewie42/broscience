import { getSupabase, isCommunityConfigured } from "./supabase-client.js";
import { readJSON, writeJSON } from "./store.js";
import { missingRemoteShape } from "./programme-sync.js";

export const CARDIO_LOG_KEY = "broscience.cardio.logs.v1";
export const CARDIO_ACTIVITIES = ["Run", "Walk", "Cycle", "Row", "Swim", "Assault Bike", "Other"];

const CARDIO_SELECT = "id, session_date, week, activity_type, duration_min, distance_km, rpe, notes, created_at, updated_at";

function emptyStore() {
    return { sessions: [], deletedIds: [] };
}

function isoDate(value) {
    const text = String(value || "").slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : "";
}

function newId() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    return `cardio-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function normalizeActivityType(preset, custom) {
    const choice = String(preset || "").trim();
    if (choice === "Other") return String(custom || "").trim();
    if (CARDIO_ACTIVITIES.includes(choice) && choice !== "Other") return choice;
    return choice;
}

export function normalizeDurationMin(value) {
    if (value == null || value === "") return null;
    const amount = Number(value);
    if (!Number.isInteger(amount) || amount < 1 || amount > 1440) return null;
    return amount;
}

export function normalizeDistanceKm(value) {
    if (value == null || String(value).trim() === "") return null;
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount < 0 || amount > 500) return null;
    return Math.round(amount * 100) / 100;
}

export function normalizeCardioRpe(value) {
    if (value == null || value === "") return null;
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount < 1 || amount > 10) return null;
    return Math.round(amount * 10) / 10;
}

export function normalizeWeek(value) {
    if (value == null || value === "") return null;
    const amount = Number(value);
    if (!Number.isInteger(amount) || amount < 1 || amount > 52) return null;
    return amount;
}

export function normalizeNotes(value) {
    const text = String(value ?? "").trim();
    return text ? text.slice(0, 300) : "";
}

export function validateCardioInput(input = {}) {
    const activityType = normalizeActivityType(input.activityType ?? input.activity_type, input.customActivity);
    const durationMin = normalizeDurationMin(input.durationMin ?? input.duration_min);
    const distanceRaw = input.distanceKm ?? input.distance_km;
    const rpeRaw = input.rpe;
    const date = isoDate(input.date ?? input.session_date);
    const week = normalizeWeek(input.week);
    const notes = normalizeNotes(input.notes);
    const errors = [];
    if (!activityType) errors.push("Pick an activity, or type one if you chose Other.");
    if (durationMin == null) errors.push("Duration in minutes is required.");
    if (distanceRaw != null && String(distanceRaw).trim() !== "" && normalizeDistanceKm(distanceRaw) == null) {
        errors.push("Distance must be between 0 and 500 km.");
    }
    if (rpeRaw != null && String(rpeRaw).trim() !== "" && normalizeCardioRpe(rpeRaw) == null) {
        errors.push("RPE must be between 1 and 10.");
    }
    if (!date) errors.push("Pick a date.");
    if (input.week != null && input.week !== "" && week == null) errors.push("Programme week is out of range.");
    if (errors.length) return { ok: false, errors, session: null };
    return {
        ok: true,
        errors: [],
        session: {
            id: String(input.id || "").trim() || newId(),
            date,
            week,
            activityType,
            durationMin,
            distanceKm: normalizeDistanceKm(distanceRaw),
            rpe: normalizeCardioRpe(rpeRaw),
            notes,
            updatedAt: input.updatedAt || new Date().toISOString()
        }
    };
}

export function normalizeCardioSession(raw) {
    const checked = validateCardioInput({
        id: raw?.id,
        date: raw?.date ?? raw?.session_date,
        week: raw?.week,
        activityType: raw?.activityType ?? raw?.activity_type,
        durationMin: raw?.durationMin ?? raw?.duration_min,
        distanceKm: raw?.distanceKm ?? raw?.distance_km,
        rpe: raw?.rpe,
        notes: raw?.notes,
        updatedAt: raw?.updatedAt ?? raw?.updated_at
    });
    return checked.ok ? checked.session : null;
}

export function normalizeCardioStore(raw) {
    const store = emptyStore();
    const sessions = Array.isArray(raw?.sessions) ? raw.sessions : Array.isArray(raw) ? raw : [];
    const seen = new Set();
    sessions.forEach((item) => {
        const session = normalizeCardioSession(item);
        if (!session || seen.has(session.id)) return;
        seen.add(session.id);
        store.sessions.push(session);
    });
    const deleted = Array.isArray(raw?.deletedIds) ? raw.deletedIds : [];
    deleted.forEach((id) => {
        const text = String(id || "").trim();
        if (text && !store.deletedIds.includes(text)) store.deletedIds.push(text);
    });
    store.sessions.sort((a, b) => (a.date === b.date ? String(b.updatedAt).localeCompare(String(a.updatedAt)) : a.date < b.date ? 1 : -1));
    return store;
}

export function loadCardioStore() {
    return normalizeCardioStore(readJSON(CARDIO_LOG_KEY, emptyStore()));
}

export function writeCardioStore(store) {
    return writeJSON(CARDIO_LOG_KEY, normalizeCardioStore(store));
}

export function upsertCardioSession(store, session) {
    const next = normalizeCardioStore(store);
    next.sessions = next.sessions.filter((item) => item.id !== session.id);
    next.sessions.unshift(session);
    next.deletedIds = next.deletedIds.filter((id) => id !== session.id);
    return normalizeCardioStore(next);
}

export function removeCardioSession(store, id) {
    const next = normalizeCardioStore(store);
    const text = String(id || "").trim();
    next.sessions = next.sessions.filter((item) => item.id !== text);
    if (text && !next.deletedIds.includes(text)) next.deletedIds.push(text);
    return next;
}

export function cardioToRemote(session, userId) {
    return {
        id: session.id,
        user_id: userId,
        session_date: session.date,
        week: session.week,
        activity_type: session.activityType,
        duration_min: session.durationMin,
        distance_km: session.distanceKm,
        rpe: session.rpe,
        notes: session.notes || null
    };
}

export function cardioFromRemote(row) {
    return normalizeCardioSession({
        id: row?.id,
        date: row?.session_date,
        week: row?.week,
        activityType: row?.activity_type,
        durationMin: row?.duration_min,
        distanceKm: row?.distance_km,
        rpe: row?.rpe,
        notes: row?.notes,
        updatedAt: row?.updated_at
    });
}

export function mergeCardioRows(store, rows) {
    const next = normalizeCardioStore(store);
    const localIds = new Set(next.sessions.map((item) => item.id));
    const deleted = new Set(next.deletedIds);
    let changed = false;
    (rows || []).forEach((row) => {
        const remote = cardioFromRemote(row);
        if (!remote || localIds.has(remote.id) || deleted.has(remote.id)) return;
        next.sessions.push(remote);
        localIds.add(remote.id);
        changed = true;
    });
    return { store: normalizeCardioStore(next), changed };
}

export function sessionsForWeek(store, week) {
    const list = normalizeCardioStore(store).sessions;
    const current = normalizeWeek(week);
    const thisWeek = current == null ? [] : list.filter((item) => item.week === current);
    const rest = list.filter((item) => current == null || item.week !== current);
    return { thisWeek, rest, all: list };
}

async function signedInClient() {
    if (!isCommunityConfigured()) return null;
    const supabase = await getSupabase();
    if (!supabase) return null;
    const { data: auth } = await supabase.auth.getSession();
    if (!auth.session) return null;
    return { supabase, userId: auth.session.user.id };
}

export async function mergeRemoteCardio(store) {
    const result = { store: normalizeCardioStore(store), changed: false };
    try {
        const client = await signedInClient();
        if (!client) return result;
        const { data, error } = await client.supabase
            .from("cardio_logs")
            .select(CARDIO_SELECT)
            .order("session_date", { ascending: false });
        if (error || !Array.isArray(data)) return result;
        const merged = mergeCardioRows(result.store, data);
        if (merged.store.deletedIds.length) {
            await Promise.all(merged.store.deletedIds.map((id) => (
                client.supabase.from("cardio_logs").delete().match({ id, user_id: client.userId })
            )));
        }
        return merged;
    } catch (err) {
        return result;
    }
}

export async function pushCardioSession(session) {
    try {
        const client = await signedInClient();
        if (!client || !session?.id) return false;
        const { error } = await client.supabase
            .from("cardio_logs")
            .upsert(cardioToRemote(session, client.userId), { onConflict: "id" });
        return !error;
    } catch (err) {
        return false;
    }
}

export async function deleteRemoteCardioSession(id) {
    try {
        const client = await signedInClient();
        if (!client || !id) return false;
        const { error } = await client.supabase
            .from("cardio_logs")
            .delete()
            .match({ id, user_id: client.userId });
        return !error && !missingRemoteShape(error);
    } catch (err) {
        return false;
    }
}
