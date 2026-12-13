import { getSupabase, isCommunityConfigured } from "./supabase-client.js";

const LOCAL_KEY = "broscience.my-programmes.v1";
const DEMO_KEY = "broscience.programmeDemo";
const BUILTIN_ID = "builtin";
const TEMPLATE_NAME = "Tewie's program";

export function sameProgrammeName(left, right) {
    const normal = (value) => String(value || "").trim().toLowerCase().replace(/[’‘]/g, "'");
    return normal(left) === normal(right);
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
        builtin: Boolean(programme.builtin)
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
        author: profile.display_name || profile.username || (sameProgrammeName(row.name, TEMPLATE_NAME) ? "Tewie" : "Member"),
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
            sets: exercise.sets,
            reps: exercise.reps,
            notes: exercise.notes,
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
                reps: exercise.reps,
                notes: exercise.notes,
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

export async function libraryState() {
    const where = await backend();
    const builtin = summary(await builtinProgramme());
    if (where === "remote") {
        try {
            const remote = await remoteShared();
            const items = remote.some((item) => sameProgrammeName(item.name, builtin.name))
                ? remote.map(summary)
                : [builtin, ...remote.map(summary)];
            return { comingSoon: false, phonePreview: false, items };
        } catch (err) {
            if (!tablesMissing(err)) throw err;
        }
    }
    const shared = readLocal().programmes.filter((item) => item.shared).map(summary);
    return { comingSoon: !isDemo(), phonePreview: isDemo(), items: [builtin, ...shared] };
}

export async function getProgramme(id) {
    if (id === BUILTIN_ID) return builtinProgramme();
    const where = await backend();
    if (where === "local") {
        const found = readLocal().programmes.find((item) => item.id === id);
        return found ? sortParts(found) : null;
    }
    const supabase = await getSupabase();
    const { data, error } = await supabase.from("programmes").select(NEST).eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? fromRows(data) : null;
}

export async function listMine() {
    const owner = await currentOwner();
    if (!owner) return { owner: null, programmes: [], comingSoon: false };
    const where = await backend();
    if (where === "local") {
        const programmes = readLocal().programmes
            .filter((item) => item.ownerId === owner.id)
            .map(sortParts);
        return { owner, programmes, comingSoon: !isDemo(), phonePreview: isDemo() };
    }
    try {
        const programmes = await remoteMine(owner.id);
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
        return readLocal().programmes.find((item) => item.ownerId === owner.id && item.isActive) || null;
    }
    try {
        const mine = await remoteMine(owner.id);
        return mine.find((item) => item.isActive) || null;
    } catch (err) {
        return null;
    }
}
