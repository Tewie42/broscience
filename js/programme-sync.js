import { getSupabase, isCommunityConfigured } from "./supabase-client.js";

function sessionList(store, key) {
    if (!store.exercises[key]) store.exercises[key] = [];
    return store.exercises[key];
}

export async function mergeRemoteLogs(store) {
    const result = { store, changed: false };
    if (!isCommunityConfigured()) return result;
    try {
        const supabase = await getSupabase();
        if (!supabase) return result;
        const { data: auth } = await supabase.auth.getSession();
        if (!auth.session) return result;
        const { data, error } = await supabase
            .from("programme_logs")
            .select("exercise_key, session_date, week, sets");
        if (error || !Array.isArray(data)) return result;
        data.forEach((row) => {
            const date = String(row.session_date || "").slice(0, 10);
            const week = Number(row.week);
            if (!row.exercise_key || !date || !Number.isInteger(week)) return;
            const list = sessionList(store, row.exercise_key);
            const exists = list.some((item) => item.date === date && item.week === week);
            if (exists) return;
            list.push({ date, week, sets: Array.isArray(row.sets) ? row.sets : [] });
            result.changed = true;
        });
        return result;
    } catch (err) {
        return result;
    }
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
        await supabase.from("programme_logs").upsert({
            ...match,
            sets: entry.sets
        }, { onConflict: "user_id,exercise_key,session_date,week" });
    } catch (err) {
        /* The phone copy already saved. Remote sync can wait. */
    }
}
