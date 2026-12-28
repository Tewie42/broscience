import {
    CARDIO_ACTIVITIES,
    deleteRemoteCardioSession,
    loadCardioStore,
    mergeRemoteCardio,
    pushCardioSession,
    removeCardioSession,
    sessionsForWeek,
    upsertCardioSession,
    validateCardioInput,
    writeCardioStore
} from "./cardio-logs.js";
import { esc } from "./html.js";
import { mergeRemoteLogs, pushProgrammeSession } from "./programme-sync.js";
import { getProgramme, loadTrainingProgramme } from "./programme-data.js";
import { isTewieProgrammeName, markTewieTemplate, normalizeProgramme, usesCustomLogs } from "./programme-format.js";
import {
    blockPlan,
    formatSuggestion,
    isPressingMovement,
    loadMode,
    suggestLoad,
    suggestProgression,
    workingKg,
    workingReps
} from "./progression.js";
import { readJSON, writeJSON } from "./store.js";
import { cmToInches, getUnits, kgToLb, lbToKg, mountUnitToggle, round1, weightLabel } from "./units.js";

const LOG_KEY = "broscience.programme.logs.v1";
const WEEK_KEY = "broscience.programme.week";
const WEEK_MAP_KEY = "broscience.programme.week.byProgramme.v1";
const VISUALS_KEY = "broscience_show_visuals";
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_LABEL = {
    Sun: "Sunday",
    Mon: "Monday",
    Tue: "Tuesday",
    Wed: "Wednesday",
    Thu: "Thursday",
    Fri: "Friday",
    Sat: "Saturday"
};

export function localISODate(date = new Date()) {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
}

export function weekdayKey(date = new Date()) {
    return WEEKDAYS[date.getDay()];
}

export function parseRepTop(reps) {
    const text = String(reps ?? "");
    const range = text.match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/);
    if (range) return Number(range[2]);
    const one = text.match(/(\d+(?:\.\d+)?)/);
    return one ? Number(one[1]) : null;
}

export function deloadWeekNumber(data) {
    const phases = data?.progression?.phases || [];
    const phase = phases.find((item) => /deload/i.test(item.name || "") || String(item.weeks) === "8");
    const parsed = phase ? parseInt(phase.weeks, 10) : Number(data?.blockWeeks);
    if (Number.isFinite(parsed)) return parsed;
    return blockPlan(data).deloadWeek;
}

export function plannedSets(exercise, { day, week, kind, deloadWeek }) {
    if (week === deloadWeek) return 2;
    if (kind === "abs" && (day === "Mon" || day === "Sat")) return 2;
    if (typeof exercise.sets === "number" && exercise.sets > 0) return Math.min(20, exercise.sets);
    const match = String(exercise.sets ?? "").match(/(\d+)\s*-\s*(\d+)/);
    if (match) return Number(match[2]);
    const parsed = parseInt(exercise.sets, 10);
    return Number.isFinite(parsed) && parsed > 0 ? Math.min(20, parsed) : 1;
}

export function groupExercises(exercises) {
    const sorted = [...(exercises || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
    const groups = [];
    const byLetter = new Map();
    sorted.forEach((exercise) => {
        if (!exercise.superset) {
            groups.push({ letter: null, items: [exercise] });
            return;
        }
        if (!byLetter.has(exercise.superset)) {
            const group = { letter: exercise.superset, items: [] };
            byLetter.set(exercise.superset, group);
            groups.push(group);
        }
        byLetter.get(exercise.superset).items.push(exercise);
    });
    return groups;
}

export function addLoadReady(sets, repTop) {
    if (!repTop || !sets || !sets.length) return false;
    return sets.every((set) => {
        if (set.reps === "" || set.reps == null) return false;
        const reps = Number(set.reps);
        return Number.isFinite(reps) && reps >= repTop;
    });
}

export function upsertSession(entries, entry) {
    const list = (entries || []).filter((item) => !(item.week === entry.week && item.date === entry.date));
    const hasData = (entry.sets || []).some((set) => set.reps || set.kg != null || set.entered);
    if (hasData) list.push(entry);
    return list;
}

export function selectLast(entries, week, date) {
    return (entries || [])
        .filter((item) => !(item.week === week && item.date === date))
        .filter((item) => (item.sets || []).some((set) => set.reps || set.kg != null))
        .sort((a, b) => (a.date === b.date ? b.week - a.week : a.date < b.date ? 1 : -1))[0] || null;
}

function emptyStore() {
    return { exercises: {} };
}

function loadStore() {
    const data = readJSON(LOG_KEY, null);
    if (!data || typeof data !== "object" || !data.exercises) return emptyStore();
    return data;
}

function prettyDate(iso) {
    const [year, month, day] = String(iso).split("-").map(Number);
    if (!year || !month || !day) return iso;
    return new Date(year, month - 1, day).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function shownWeight(kg) {
    if (kg == null || !Number.isFinite(Number(kg))) return "";
    const amount = getUnits() === "imperial" ? kgToLb(kg) : Number(kg);
    return `${round1(amount)} ${weightLabel()}`;
}

function shownHeight(cm) {
    if (cm == null || !Number.isFinite(Number(cm))) return "";
    if (getUnits() !== "imperial") return `${cm} cm`;
    const inches = cmToInches(cm);
    const feet = Math.floor(inches / 12);
    const rest = round1(inches - feet * 12);
    return `${feet} ft ${rest} in`;
}

function convertKgText(text) {
    const value = String(text ?? "");
    if (getUnits() !== "imperial") return value;
    return value.replace(/(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?\s*kg/gi, (_, first, second) => {
        const start = `${round1(kgToLb(Number(first)))}`;
        if (second == null) return `${start} lb`;
        return `${start}-${round1(kgToLb(Number(second)))} lb`;
    });
}

function prettyLongDate(iso) {
    const [year, month, day] = String(iso).split("-").map(Number);
    if (!year || !month || !day) return iso;
    return new Date(year, month - 1, day).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });
}

function displayEntered(set) {
    if (!set || set.kg == null) return "";
    const units = getUnits();
    if (set.unit === units && set.entered != null && set.entered !== "") return set.entered;
    return String(round1(units === "imperial" ? kgToLb(set.kg) : set.kg));
}

function logKey(kind, day, name) {
    return `${kind}|${day}|${name}`;
}

function exerciseLogKey(exercise, ctx) {
    return exercise.logKey || logKey(ctx.kind, ctx.day, exercise.name);
}

function savedWeek(data, maxWeek) {
    if (usesCustomLogs(data) && data.id) {
        const map = readJSON(WEEK_MAP_KEY, {});
        const saved = Number(map?.[data.id]);
        return Number.isInteger(saved) && saved >= 1 && saved <= maxWeek ? saved : 1;
    }
    const saved = Number(readJSON(WEEK_KEY, 1));
    return Number.isInteger(saved) && saved >= 1 && saved <= maxWeek ? saved : 1;
}

function writeWeek(data, week) {
    if (usesCustomLogs(data) && data.id) {
        const map = readJSON(WEEK_MAP_KEY, {});
        const next = map && typeof map === "object" ? map : {};
        next[data.id] = week;
        writeJSON(WEEK_MAP_KEY, next);
        return;
    }
    writeJSON(WEEK_KEY, week);
}

function exerciseMode(exercise, data, last) {
    return loadMode({
        name: exercise.name,
        reps: exercise.reps,
        notes: exercise.notes,
        startLoad: exercise.startLoad || "",
        bodyweightOnly: Boolean(data.bodyweightOnly),
        last
    });
}

function showWeightField(mode, data) {
    if (!usesCustomLogs(data)) return true;
    if (data.bodyweightOnly && (mode === "bodyweight" || mode === "timed" || mode === "mixed")) return false;
    return mode === "weighted" || mode === "timed-loaded" || mode === "bodyweight";
}

function workLabel(mode) {
    return mode === "timed" || mode === "timed-loaded" ? "sec" : "reps";
}

function dayChipLabel(day) {
    const text = String(day || "").trim();
    return text.split("·")[0].trim() || text;
}

function currentEntry(store, key, week, date) {
    return (store.exercises[key] || []).find((item) => item.week === week && item.date === date) || null;
}

function formatLast(entry, mode) {
    if (!entry) return "";
    const bits = (entry.sets || []).map((set) => {
        const weight = shownWeight(set.kg);
        const amount = set.reps;
        if (mode === "timed" || mode === "timed-loaded") {
            if (weight && amount) return `${weight} × ${amount} s`;
            if (amount) return `${amount} s`;
            return weight;
        }
        if (weight && amount) return `${weight} × ${amount}`;
        if (amount) return `${amount} reps`;
        return weight;
    }).filter(Boolean);
    if (!bits.length) return "";
    return `Last session · week ${entry.week} · ${prettyDate(entry.date)}: ${bits.join(", ")}`;
}

function foodLabel(key) {
    return {
        steps: "Steps",
        proteinG: "Protein",
        energyKcal: "Energy",
        weighIns: "Weigh-ins",
        aroundTraining: "Around training",
        sleep: "Sleep",
        cardio: "Cardio"
    }[key] || key;
}

function cardioPlan(data, day, week) {
    const found = (data.evening?.cardio || []).find((item) => item.day === day);
    if (!found) return null;
    if (week !== deloadWeekNumber(data)) return found;
    return {
        ...found,
        type: "Zone 2",
        notes: "Deload: zone 2 only, skip intervals. Easy bike, incline walk or rower."
    };
}

function rampLine(day) {
    const match = String(day?.warmUp || "").match(/\(ramp[^)]*\)/i);
    const base = "Then 1–2 light ramp-up sets on the first lift.";
    return match ? `${base} ${match[0]}` : base;
}

function renderMoveList(exercises) {
    return (exercises || []).map((exercise) => {
        const dose = exercise.sets ? `${esc(exercise.sets)} × ${esc(exercise.reps)}` : esc(exercise.reps || "");
        return `<li><strong>${esc(exercise.name)}</strong> — ${dose}. ${esc(exercise.notes || "")}</li>`;
    }).join("");
}

function renderWarmup(data, day) {
    const warm = data.warmUp;
    if (!warm) return "";
    if (warm.cardio || warm.activation) return "";
    const moves = renderMoveList(warm.exercises);
    const title = warm.title || (data.logStyle === "tewie" ? "Shoulder warm-up" : "Warm-up");
    return `
        <section class="warmup">
            <h2>${esc(title)} · ${esc(warm.durationMin)} min</h2>
            ${warm.when ? `<p>${esc(warm.when)}</p>` : ""}
            ${warm.rounds ? `<p>${esc(warm.rounds)} rounds</p>` : ""}
            <ol>${moves}</ol>
            ${data.logStyle === "tewie" ? `<p>${esc(rampLine(day))}</p>` : ""}
        </section>
    `;
}

function renderActivationList(exercises) {
    return (exercises || []).map((exercise) => {
        const dose = exercise.sets ? `${esc(exercise.sets)} × ${esc(exercise.reps)}` : esc(exercise.reps || "");
        const visual = exercise.name === "Scapular pull-ups" ? renderVisual(exercise.name) : "";
        return `<li><strong>${esc(exercise.name)}</strong> — ${dose}. ${esc(exercise.notes || "")}${visual}</li>`;
    }).join("");
}

function renderSessionPrep(data, day) {
    const cardio = day?.cardio || data.warmUp?.cardio;
    const activation = day?.activation || data.warmUp?.activation;
    if (!cardio && !activation) return renderWarmup(data, day);
    const options = (cardio?.options || []).filter(Boolean);
    return `
        <section class="warmup session-prep">
            ${cardio ? `
                <h2>Cardio warm-up · ${esc(cardio.durationMin)} min</h2>
                ${cardio.intensity ? `<p>${esc(cardio.intensity)}</p>` : ""}
                ${options.length ? `<p>Pick one: ${esc(options.join(", "))}</p>` : ""}
                ${cardio.notes ? `<p>${esc(cardio.notes)}</p>` : ""}
            ` : ""}
            ${activation ? `
                <h2>Activation · ${esc(activation.durationMin)} min</h2>
                ${activation.rounds ? `<p>${esc(activation.rounds)} short round</p>` : ""}
                <ol>${renderActivationList(activation.exercises)}</ol>
            ` : ""}
        </section>
    `;
}

function movementButtons(exercise) {
    const names = [exercise.name, ...(exercise.swaps || []).filter(Boolean)];
    if (names.length < 2) return "";
    return `<div class="movement-row">${names.map((name, index) => `
        <button type="button" class="chip movement" data-pick-movement="${esc(name)}" aria-pressed="${index === 0 ? "true" : "false"}">${esc(name)}</button>
    `).join("")}</div>`;
}

function visualsApi() {
    return globalThis.BroExerciseVisuals || null;
}

function showFormVisuals() {
    try {
        return localStorage.getItem(VISUALS_KEY) !== "0";
    } catch (err) {
        return true;
    }
}

function writeFormVisuals(on) {
    try {
        localStorage.setItem(VISUALS_KEY, on ? "1" : "0");
    } catch (err) {
        /* Keep the toggle working even if storage is blocked. */
    }
}

function lookupVisual(name) {
    const api = visualsApi();
    return api && typeof api.lookup === "function" ? api.lookup(name) : null;
}

function visualAlt(name) {
    return `${name} — Start and Finish positions`;
}

function renderVisual(name) {
    const visual = lookupVisual(name);
    if (!visual) return "";
    const alt = visualAlt(name);
    return `
        <button type="button" class="lift-visual" data-visual-src="${esc(visual.src)}" data-visual-alt="${esc(alt)}" aria-label="Open ${esc(name)} start and finish illustration">
            <img src="${esc(visual.src)}" alt="${esc(alt)}" width="800" height="450" loading="lazy" decoding="async">
        </button>
    `;
}

let visualLightbox = null;
let visualLightboxOpener = null;

function closeVisualLightbox() {
    if (!visualLightbox || visualLightbox.hidden) return;
    visualLightbox.hidden = true;
    document.body.classList.remove("visual-lightbox-open");
    const image = visualLightbox.querySelector(".visual-lightbox-image");
    image?.removeAttribute("src");
    visualLightboxOpener?.focus();
    visualLightboxOpener = null;
}

function ensureVisualLightbox() {
    if (visualLightbox) return visualLightbox;
    visualLightbox = document.createElement("div");
    visualLightbox.className = "visual-lightbox";
    visualLightbox.hidden = true;
    visualLightbox.setAttribute("role", "dialog");
    visualLightbox.setAttribute("aria-modal", "true");
    visualLightbox.setAttribute("aria-label", "Exercise form illustration");
    visualLightbox.innerHTML = `
        <button type="button" class="chip visual-lightbox-close" data-visual-close>Close</button>
        <img class="visual-lightbox-image" alt="">
    `;
    document.body.append(visualLightbox);
    visualLightbox.addEventListener("click", (event) => {
        if (event.target === visualLightbox || event.target.closest("[data-visual-close]")) {
            closeVisualLightbox();
        }
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") closeVisualLightbox();
    });
    return visualLightbox;
}

function openVisualLightbox(src, alt, opener) {
    const box = ensureVisualLightbox();
    const image = box.querySelector(".visual-lightbox-image");
    image.src = src;
    image.alt = alt || "";
    visualLightboxOpener = opener || null;
    box.hidden = false;
    document.body.classList.add("visual-lightbox-open");
    box.querySelector("[data-visual-close]")?.focus();
}

function bindVisualButton(button) {
    if (!button || button.dataset.visualBound === "1") return;
    button.dataset.visualBound = "1";
    button.addEventListener("click", () => {
        openVisualLightbox(button.dataset.visualSrc, button.dataset.visualAlt, button);
    });
}

function paintCardVisual(card, name) {
    const existing = card.querySelector(".lift-visual");
    const html = renderVisual(name);
    if (!html) {
        existing?.remove();
        return;
    }
    const wrap = document.createElement("div");
    wrap.innerHTML = html.trim();
    const next = wrap.firstElementChild;
    if (existing) existing.replaceWith(next);
    else card.querySelector("h3")?.after(next);
    bindVisualButton(next);
}

function renderLift(exercise, ctx, tag, showRest) {
    const sets = plannedSets(exercise, ctx);
    const last = selectLast((ctx.store?.exercises?.[exerciseLogKey(exercise, ctx)] || []), ctx.week, ctx.date);
    const mode = exerciseMode(exercise, ctx.data, last);
    const repTop = ctx.pullUpNote && exercise.name === "Pull-ups" ? null : parseRepTop(exercise.reps);
    const key = exerciseLogKey(exercise, ctx);
    const weightOn = showWeightField(mode, ctx.data);
    const unitWord = workLabel(mode);
    const rpeChips = Array.from({ length: 10 }, (_, index) => {
        const value = index + 1;
        return `<button type="button" class="chip" data-rpe="${value}">${value}</button>`;
    }).join("");
    const rows = Array.from({ length: sets }, (_, index) => `
        <div class="set-row">
            <span>Set ${index + 1}</span>
            ${weightOn ? `
            <input type="text" data-set="${index}" data-field="weight" inputmode="decimal" min="0" step="0.5" placeholder="0.0" aria-label="${esc(exercise.name)} set ${index + 1} ${mode === "bodyweight" ? "added weight" : "weight"}">
            <span class="unit-label">${esc(weightLabel())}</span>` : ""}
            <input type="text" data-set="${index}" data-field="reps" inputmode="numeric" min="0" step="1" placeholder="0" aria-label="${esc(exercise.name)} set ${index + 1} ${esc(unitWord)}">
            <span>${esc(unitWord)}</span>
        </div>
    `).join("");
    const hint = usesCustomLogs(ctx.data)
        ? "Suggestion only. Type over it if you want a different target."
        : "Suggestion only. Type over it if you want a different load.";
    return `
        <article class="lift"
            data-log="${esc(key)}"
            data-log-lock="${exercise.logKey ? "1" : "0"}"
            data-kind="${esc(ctx.kind)}"
            data-day="${esc(ctx.day)}"
            data-movement="${esc(exercise.name)}"
            data-programmed="${esc(exercise.name)}"
            data-parent-start="${esc(exercise.startLoad || "")}"
            data-start-load="${esc(exercise.startLoad || "")}"
            data-reps="${esc(exercise.reps || "")}"
            data-notes="${esc(exercise.notes || "")}"
            data-mode="${esc(mode)}"
            data-target-rpe="${esc(exercise.rpe || "")}"
            data-deload-week="${esc(ctx.deloadWeek)}"
            data-press="${isPressingMovement(exercise.name) ? "1" : "0"}"
            data-rep-top="${repTop ?? ""}"
            data-deload="${ctx.week === ctx.deloadWeek ? "1" : "0"}">
            <h3><span class="tag">${esc(tag)}</span> ${esc(exercise.name)}</h3>
            ${renderVisual(exercise.name)}
            <p class="prescription">${esc(sets)} × ${esc(exercise.reps)}${exercise.rpe ? ` · RPE ${esc(exercise.rpe)}` : ""}</p>
            ${exercise.startLoad ? `<p><strong>Start:</strong> ${esc(exercise.startLoad)}</p>` : ""}
            ${exercise.notes ? `<p>${esc(exercise.notes)}</p>` : ""}
            ${showRest && exercise.rest ? `<p class="rest">Rest: ${esc(exercise.rest)}</p>` : ""}
            ${movementButtons(exercise)}
            <div class="suggest" hidden>
                <p class="suggest-line"></p>
                <p class="suggest-reason"></p>
                <p class="suggest-warning"></p>
                <button type="button" class="chip use-load" data-use-load hidden>${usesCustomLogs(ctx.data) ? "Use this target" : "Use this load"}</button>
                <p class="fine">${esc(hint)}</p>
            </div>
            ${rows}
            <div class="rate" hidden>
                <p class="rate-label">How was it?</p>
                <div class="difficulty" role="group" aria-label="Difficulty">
                    <button type="button" class="chip" data-diff="easy">Easy</button>
                    <button type="button" class="chip" data-diff="good">Good</button>
                    <button type="button" class="chip" data-diff="grinder">Grinder</button>
                </div>
                <button type="button" class="chip" data-rpe-toggle aria-expanded="false">RPE</button>
                <div class="rpe-row" hidden role="group" aria-label="RPE 1 to 10">${rpeChips}</div>
                <button type="button" class="chip shoulder" data-shoulder hidden aria-pressed="false">Shoulder felt off</button>
            </div>
            <p class="last"></p>
            <p class="hint" aria-live="polite"></p>
        </article>
    `;
}

function renderGroups(exercises, ctx) {
    return groupExercises(exercises).map((group) => {
        if (!group.letter) return renderLift(group.items[0], ctx, String(group.items[0].order || ""), true);
        const sharedRest = group.items.every((exercise) => exercise.rest === group.items[0].rest);
        const lifts = group.items.map((exercise, index) => renderLift(exercise, ctx, `${group.letter}${index + 1}`, !sharedRest)).join("");
        const rest = sharedRest && group.items[0].rest ? `<p class="rest">Rest: ${esc(group.items[0].rest)}</p>` : "";
        return `<div class="superset"><p class="superset-label">Superset ${esc(group.letter)} · do these as a pair</p>${lifts}${rest}</div>`;
    }).join("");
}

function sessionHeading(data, day, schedule, strength) {
    const label = DAY_LABEL[day] || day;
    const focus = schedule?.morning || schedule?.focus || (strength ? strength.name : "Rest");
    if (!focus || focus === label) return label;
    if (String(focus).toLowerCase().startsWith(String(label).toLowerCase())) return focus;
    return `${label} · ${focus}`;
}

function renderSession(data, day, week, store, date) {
    const schedule = (data.weeklySchedule || []).find((item) => item.day === day);
    const strength = (data.strengthDays || []).find((item) => item.day === day);
    const deloadWeek = deloadWeekNumber(data);
    const deload = week === deloadWeek;
    const phase = (data.progression?.phases || []).find((item) => /deload/i.test(item.name || ""));
    let html = `<section id="session"><h2>${esc(sessionHeading(data, day, schedule, strength))}</h2>`;
    if (!data.bodyweightOnly) {
        html += `<p class="fine">Coach loads are written in kilograms. Logging is in ${esc(weightLabel())}.</p>`;
    }
    if (deload && phase) html += `<div class="deload">${esc(phase.detail)}</div>`;
    else if (deload) html += `<div class="deload">Deload week: 2 sets, easier work, stop well short of failure.</div>`;
    if (strength) {
        const cap = data.morningSessionMaxMin || strength.durationMin;
        if (cap && data.logStyle === "tewie") html += `<p>Keep the morning to ${esc(cap)} min. ${esc(strength.name)}.</p>`;
        else if (cap) html += `<p>Keep the session to ${esc(cap)} min. ${esc(strength.name)}.</p>`;
        html += renderSessionPrep(data, strength);
        const skill = (strength.exercises || []).filter((exercise) => exercise.block === "skill");
        const main = (strength.exercises || []).filter((exercise) => exercise.block !== "skill");
        const liftCtx = {
            day,
            week,
            date,
            kind: "strength",
            deloadWeek,
            data,
            store,
            pullUpNote: Boolean(strength.pullUpProgression)
        };
        if (skill.length) {
            html += `<section class="skill-block"><h2>Muscle-up skill block</h2><p>Done fresh after cardio and activation. Fast and crisp, never to failure. Stop a set when speed or form drops.</p>${renderGroups(skill, liftCtx)}</section>`;
        }
        html += renderGroups(main, liftCtx);
        if ((strength.optionalExtras || []).length) {
            html += `<section class="optional-extras"><h2>Optional extras</h2><p>Use these only if you have time for a longer session, up to about 2 hours.</p>${renderGroups(strength.optionalExtras, { ...liftCtx, kind: "extra" })}</section>`;
        }
        if (strength.oneHourPlan) {
            html += `<section class="panel one-hour-plan"><h2>One-hour plan</h2><p>${esc(strength.oneHourPlan)}</p></section>`;
        }
        if (strength.pullUpProgression) {
            html += `<section class="panel"><h3>Pull-up progression</h3><ol>${strength.pullUpProgression.map((step) => `<li>${esc(step)}</li>`).join("")}</ol></section>`;
        }
    } else {
        const restCopy = schedule?.morning && schedule.morning !== "Rest"
            ? schedule.morning
            : (schedule?.focus && schedule.focus !== "Rest" ? schedule.focus : "Rest day. No lifting today.");
        html += `<p class="panel">${esc(restCopy)}</p>`;
        if (data.scheduleNote) html += `<p class="schedule-note">${esc(data.scheduleNote)}</p>`;
    }

    const cardio = cardioPlan(data, day, week);
    const abs = data.evening?.absCircuit;
    if (data.evening) {
        html += `<section class="panel" id="evening"><h2>Evening · ${esc(schedule?.evening || "Cardio and abs")}</h2>`;
        if (cardio) {
            html += `<h3>${esc(cardio.type)} · ${esc(cardio.durationMin)} min</h3><p>${esc(cardio.notes || "")}</p>`;
        }
        if (abs) {
            const absNote = deload
                ? "Deload: 2 easy sets."
                : (day === "Mon" || day === "Sat")
                    ? "Stop at 2 sets today."
                    : "";
            html += `<h3>Abs · ${esc(abs.durationMin || "")} min</h3><p>${esc(abs.notes || "")}</p>`;
            if (absNote) html += `<p class="fine">${esc(absNote)}</p>`;
            html += renderGroups(abs.exercises, { day, week, date, kind: "abs", deloadWeek, data, store });
            if (abs.progression) {
                html += `<h3>Abs progression</h3><ol>${abs.progression.map((step) => `<li>${esc(step)}</li>`).join("")}</ol>`;
            }
        }
        html += `</section>`;
    }
    html += `</section>`;
    return html;
}

function renderOverview(data, today) {
    const schedule = data.weeklySchedule || [];
    if (!schedule.length) return "";
    const split = schedule.some((item) => item.evening);
    const rows = schedule.map((item) => {
        if (split) {
            return `
        <tr${item.day === today ? " class=\"today-row\"" : ""}>
            <th>${esc(item.day)}${item.day === today ? " · today" : ""}</th>
            <td data-label="Morning">${esc(item.morning)}</td>
            <td data-label="Evening">${esc(item.evening)}</td>
        </tr>`;
        }
        return `
        <tr${item.day === today ? " class=\"today-row\"" : ""}>
            <th>${esc(item.day)}${item.day === today ? " · today" : ""}</th>
            <td data-label="Session">${esc(item.morning || item.focus || "Rest")}</td>
        </tr>`;
    }).join("");
    return `
        <section id="overview">
            <h2>Weekly overview</h2>
            ${data.scheduleNote ? `<p class="schedule-note">${esc(data.scheduleNote)}</p>` : ""}
            ${data.evening?.rules ? `<p>${esc(data.evening.rules)}</p>` : ""}
            <div class="table-wrap">
                <table class="stack">
                    <thead><tr><th>Day</th>${split ? "<th>Morning</th><th>Evening</th>" : "<th>Session</th>"}</tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        </section>
    `;
}

function renderProgression(data, week) {
    const progression = data.progression || {};
    if (!progression.method && !(progression.rules || []).length && !(progression.phases || []).length && !data.intensityRules) {
        return "";
    }
    const rules = (progression.rules || []).map((rule) => `<li>${esc(rule)}</li>`).join("");
    const phases = (progression.phases || []).map((phase) => `
        <li${week === deloadWeekNumber(data) && /deload/i.test(phase.name || "") ? " class=\"today-row\"" : ""}>
            <strong>${esc(phase.name || `Weeks ${phase.weeks}`)}</strong> — ${esc(phase.detail)}
        </li>
    `).join("");
    const intensity = data.intensityRules && !(progression.rules || []).includes(data.intensityRules)
        ? `<p>${esc(data.intensityRules)}</p>`
        : (data.logStyle === "tewie" && data.intensityRules ? `<p>${esc(data.intensityRules)}</p>` : "");
    return `
        <section id="progression">
            <h2>Progression</h2>
            ${progression.method ? `<p>${esc(progression.method)}</p>` : ""}
            ${intensity}
            ${rules ? `<ul>${rules}</ul>` : ""}
            ${phases ? `<ul>${phases}</ul>` : ""}
        </section>
    `;
}

function renderFood(data) {
    const food = data.foodAndSteps;
    if (!food) return "";
    const rows = Object.keys(food)
        .filter((key) => key !== "disclaimer" && food[key])
        .map((key) => `<h3>${esc(foodLabel(key))}</h3><p>${esc(convertKgText(food[key]))}</p>`)
        .join("");
    return `<section id="food"><h2>Food and steps</h2>${rows}</section>`;
}

function nutritionText(value) {
    return String(value || "").trim();
}

function stepsText(value) {
    const text = nutritionText(value);
    if (!text) return "";
    return /step/i.test(text) ? text : `${text} steps/day`;
}

function renderNutrition(data) {
    const food = data.nutritionAndRecovery;
    if (!food) return "";
    const rows = [
        ["Phase", nutritionText(food.phase)],
        ["Polish phase", food.polishPhaseWeeks ? `${food.polishPhaseWeeks} weeks` : ""],
        ["Calories", nutritionText(food.caloriesKcal)],
        ["Protein", nutritionText(food.proteinG)],
        ["Adjustment", nutritionText(food.adjustmentRule)],
        ["Steps", stepsText(food.stepsPerDay)],
        ["Hydration", nutritionText(food.hydration)]
    ].filter(([, value]) => value)
        .map(([label, value]) => `<h3>${esc(label)}</h3><p>${esc(value)}</p>`)
        .join("");
    const guard = food.healthGuardrail
        ? `<p class="health-guardrail">Health guardrail: ${esc(food.healthGuardrail)}</p>`
        : "";
    return `<section id="nutrition" class="panel"><h2>Nutrition and recovery</h2>${rows}${guard}</section>`;
}

function renderHabits(data) {
    const habits = data.dailyTravelHabits || [];
    if (!habits.length) return "";
    return `<section id="habits" class="panel"><h2>Daily travel habits</h2><ul>${habits.map((habit) => `<li>${esc(habit)}</li>`).join("")}</ul></section>`;
}

function renderSessionStructure(data) {
    const steps = data.sessionStructure || [];
    if (!steps.length) return "";
    return `<section id="structure" class="panel"><h2>Session structure</h2><ol>${steps.map((step) => `<li><strong>${esc(step.name)}</strong> · ${esc(step.durationMin)} min. ${esc(step.notes || "")}</li>`).join("")}</ol></section>`;
}

function renderMuscleUp(data) {
    const plan = data.muscleUpProgression;
    if (!plan) return "";
    const stages = (plan.stages || []).map((stage) => `
        <li>
            <strong>Stage ${esc(stage.stage)} · ${esc(stage.name)}</strong>
            <p>${esc(stage.goal || "")}</p>
            <p>Move on when: ${esc(stage.moveOnWhen || "")}</p>
        </li>
    `).join("");
    const rings = (plan.currentLevelDrills?.ringAlternative || []).map((item) => `<li>${esc(item)}</li>`).join("");
    return `
        <section id="muscleup" class="panel">
            <h2>Muscle-up progression</h2>
            ${plan.goal ? `<p><strong>Goal:</strong> ${esc(plan.goal)}</p>` : ""}
            ${plan.startingPoint ? `<p>${esc(plan.startingPoint)}</p>` : ""}
            ${plan.placement ? `<p>${esc(plan.placement)}</p>` : ""}
            ${plan.levelTest ? `<p>${esc(plan.levelTest)}</p>` : ""}
            ${stages ? `<h3>Stages</h3><ol>${stages}</ol>` : ""}
            ${plan.stageNote ? `<p>${esc(plan.stageNote)}</p>` : ""}
            ${rings ? `<h3>Ring alternatives</h3><ul>${rings}</ul>` : ""}
            ${plan.supportWork ? `<h3>Support work</h3><p>${esc(plan.supportWork)}</p>` : ""}
        </section>
    `;
}

function renderDeloadGuide(data) {
    const deload = data.deload;
    if (!deload) return "";
    return `<section id="deload" class="panel"><h2>Deload</h2><p>Week ${esc(deload.week)}. ${esc(deload.rule || "")}</p>${deload.gluteSetsApprox ? `<p>Direct glute sets drop to about ${esc(deload.gluteSetsApprox)}.</p>` : ""}</section>`;
}

function renderTimeGuide(data) {
    const guide = data.timeGuide;
    if (!guide) return "";
    return `<section id="time" class="panel"><h2>Time guide</h2>
        ${guide.coreSession ? `<h3>Core session</h3><p>${esc(guide.coreSession)}</p>` : ""}
        ${guide.oneHour ? `<h3>One hour</h3><p>${esc(guide.oneHour)}</p>` : ""}
        ${guide.twoHours ? `<h3>Up to two hours</h3><p>${esc(guide.twoHours)}</p>` : ""}
    </section>`;
}

function renderGluteAndCore(data) {
    const glute = data.gluteVolume;
    const core = data.coreWork;
    if (!glute && !core) return "";
    const byDay = glute?.byDay
        ? `<ul>${Object.entries(glute.byDay).map(([day, sets]) => `<li>${esc(day)} · ${esc(sets)} direct glute sets</li>`).join("")}</ul>`
        : "";
    const coreDays = core?.byDay
        ? `<ul>${Object.entries(core.byDay).map(([day, work]) => `<li>${esc(day)} · ${esc(work)}</li>`).join("")}</ul>`
        : "";
    return `<section id="volume" class="panel"><h2>Glute and core volume</h2>
        ${glute?.directGluteSetsPerWeek ? `<p>${esc(glute.directGluteSetsPerWeek)} direct glute sets per week.</p>` : ""}
        ${glute?.counting ? `<p>${esc(glute.counting)}</p>` : ""}
        ${glute?.pattern ? `<p>${esc(glute.pattern)}</p>` : ""}
        ${glute?.optionalNote ? `<p>${esc(glute.optionalNote)}</p>` : ""}
        ${byDay}
        ${core?.note ? `<h3>Core work</h3><p>${esc(core.note)}</p>` : ""}
        ${coreDays}
    </section>`;
}

function renderLinks() {
    return `
        <p class="programme-links">
            <a href="library.html">Programme library</a>
            ·
            <a href="profile.html">Switch programme on Profile</a>
        </p>
    `;
}

function cardioSessionLine(session) {
    const bits = [
        prettyDate(session.date),
        session.week ? `week ${session.week}` : "",
        `${session.durationMin} min`,
        session.distanceKm != null ? `${session.distanceKm} km` : "",
        session.rpe != null ? `RPE ${session.rpe}` : ""
    ].filter(Boolean);
    return bits.join(" · ");
}

function renderCardioSessions(store, week) {
    const grouped = sessionsForWeek(store, week);
    const rows = (list, empty) => {
        if (!list.length) return `<p class="fine">${esc(empty)}</p>`;
        return `<ul class="cardio-list">${list.map((session) => `
            <li class="cardio-item">
                <div>
                    <strong>${esc(session.activityType)}</strong>
                    <p class="fine">${esc(cardioSessionLine(session))}</p>
                    ${session.notes ? `<p class="fine">${esc(session.notes)}</p>` : ""}
                </div>
                <button type="button" class="chip" data-cardio-delete="${esc(session.id)}">Delete</button>
            </li>
        `).join("")}</ul>`;
    };
    return `
        <h3>This week</h3>
        ${rows(grouped.thisWeek, "No cardio logged for this programme week yet.")}
        <h3>Recent</h3>
        ${rows(grouped.rest.slice(0, 8), grouped.thisWeek.length ? "No older cardio sessions." : "No cardio logged yet.")}
    `;
}

function renderCardioLog(state) {
    const store = state.cardio || loadCardioStore();
    const options = CARDIO_ACTIVITIES.map((name) => `<option value="${esc(name)}">${esc(name)}</option>`).join("");
    const rpeChips = Array.from({ length: 10 }, (_, index) => {
        const value = index + 1;
        return `<button type="button" class="chip" data-cardio-rpe="${value}" aria-pressed="false">${value}</button>`;
    }).join("");
    return `
        <section id="cardio" class="panel cardio-log">
            <h2>Cardio Log</h2>
            <p class="fine">Log a session on this phone. Signed-in copies sync when the connection is up.</p>
            <form class="cardio-form" data-cardio-form>
                <label class="field">
                    <span>Activity</span>
                    <select name="activityType" data-cardio-activity>${options}</select>
                </label>
                <label class="field" data-cardio-custom-wrap hidden>
                    <span>Custom activity</span>
                    <input type="text" name="customActivity" maxlength="40" placeholder="Ski erg, hike…" autocomplete="off">
                </label>
                <div class="split-fields">
                    <label class="field">
                        <span>Duration (min)</span>
                        <input type="text" name="durationMin" inputmode="numeric" placeholder="30" required>
                    </label>
                    <label class="field">
                        <span>Distance (km, optional)</span>
                        <input type="text" name="distanceKm" inputmode="decimal" placeholder="5.0">
                    </label>
                </div>
                <div class="split-fields">
                    <label class="field">
                        <span>Date</span>
                        <input type="date" name="date" value="${esc(state.date)}">
                    </label>
                    <label class="field">
                        <span>Programme week</span>
                        <input type="text" name="week" value="${esc(state.week)}" readonly>
                    </label>
                </div>
                <p class="rate-label">RPE (optional)</p>
                <div class="rpe-row" role="group" aria-label="Cardio RPE 1 to 10">${rpeChips}</div>
                <label class="field">
                    <span>Notes (optional)</span>
                    <textarea name="notes" rows="2" maxlength="300" placeholder="Easy zone 2, felt smooth"></textarea>
                </label>
                <p class="cardio-error" data-cardio-error hidden></p>
                <button type="submit" class="chip cardio-save">Save cardio</button>
            </form>
            <div data-cardio-recent>${renderCardioSessions(store, state.week)}</div>
        </section>
    `;
}

function athleteBlock(data) {
    const athlete = data.athlete || {};
    const bits = [
        athlete.heightCm && shownHeight(athlete.heightCm),
        athlete.bodyMassKg && shownWeight(athlete.bodyMassKg),
        athlete.age && `age ${athlete.age}`,
        athlete.level,
        athlete.gym && `${athlete.gym} gym`
    ].filter(Boolean);
    const scan = [
        athlete.scanDate && `${prettyLongDate(athlete.scanDate)} scan`,
        athlete.bodyFatPct && `${athlete.bodyFatPct}% body fat`,
        athlete.fatFreeMassKg && `${shownWeight(athlete.fatFreeMassKg)} fat-free mass`,
        athlete.skeletalMuscleKg && `${shownWeight(athlete.skeletalMuscleKg)} skeletal muscle`,
        athlete.bmrKcal && `BMR ${Number(athlete.bmrKcal).toLocaleString("en-GB")} kcal`,
        athlete.targetMassKg && `target ${shownWeight(athlete.targetMassKg)}`
    ].filter(Boolean);
    const lifts = [
        athlete.benchPress && `Bench ${convertKgText(athlete.benchPress)}`,
        athlete.ezBarCurl && `EZ curl ${convertKgText(athlete.ezBarCurl)}`,
        athlete.pullUps && `Pull-ups ${athlete.pullUps}`
    ].filter(Boolean);
    const lines = [
        bits.length ? `<p class="athlete">${esc(bits.join(" · "))}</p>` : "",
        scan.length ? `<p class="athlete">${esc(scan.join(" · "))}</p>` : "",
        lifts.length ? `<p class="athlete">${esc(lifts.join(" · "))}</p>` : ""
    ];
    return lines.join("");
}

function cutStat(label, value) {
    if (!value) return "";
    return `<div class="cut-stat"><strong>${esc(label)}</strong><span>${esc(value)}</span></div>`;
}

function renderCutPlan(data) {
    const plan = data.cutPlan;
    if (!plan) return "";
    const stats = [
        cutStat("Start", plan.startWeightKg != null ? shownWeight(plan.startWeightKg) : ""),
        cutStat("Target", plan.targetWeightKg != null ? shownWeight(plan.targetWeightKg) : ""),
        cutStat("To lose", plan.totalLossKg != null ? shownWeight(plan.totalLossKg) : ""),
        cutStat("Body fat", plan.targetBodyFatPct || "")
    ].join("");
    const rows = [
        ["Window", [plan.startDate && prettyLongDate(plan.startDate), plan.targetWindow].filter(Boolean).join(" · ")],
        ["Weekly rate", convertKgText(plan.weeklyRateKg || "")],
        ["On-site calories", plan.onSiteCaloriesKcal ? `${plan.onSiteCaloriesKcal} kcal` : ""],
        ["Leave maintenance", plan.leaveMaintenanceKcal ? `${plan.leaveMaintenanceKcal} kcal` : ""],
        ["Protein", plan.proteinG ? `${plan.proteinG} g` : ""],
        ["Steps", plan.stepsPerDay || ""],
        ["Zone 2 cardio", plan.zone2Cardio || ""],
        ["Rotation", convertKgText(plan.rotationStrategy || "")],
        ["Weekly adjustment", convertKgText(plan.adjustmentRule || "")],
        ["Strength", convertKgText(plan.strengthPriority || "")]
    ].filter(([, value]) => value)
        .map(([label, value]) => `<h3>${esc(label)}</h3><p>${esc(value)}</p>`)
        .join("");
    return `
        <section id="cut" class="panel cut-plan">
            <h2>${esc(plan.name || "Cut plan")}</h2>
            <div class="cut-stats">${stats}</div>
            ${rows}
        </section>
    `;
}

function pageHtml(data, state) {
    const days = (data.weeklySchedule || []).map((item) => item.day);
    const deloadWeek = deloadWeekNumber(data);
    const weeks = Number(data.blockWeeks) || 8;
    const weekButtons = Array.from({ length: weeks }, (_, index) => {
        const number = index + 1;
        const label = number === deloadWeek ? `${number} deload` : String(number);
        const pressed = number === state.week ? "true" : "false";
        return `<button type="button" class="chip" data-week="${number}" aria-pressed="${pressed}">${esc(label)}</button>`;
    }).join("");
    const dayButtons = days.map((day) => {
        const pressed = day === state.day ? "true" : "false";
        const today = day === state.today ? " today" : "";
        return `<button type="button" class="chip${today}" data-day="${esc(day)}" aria-pressed="${pressed}" aria-label="${esc(DAY_LABEL[day] || day)}${day === state.today && state.today ? ", today" : ""}">${esc(dayChipLabel(day))}</button>`;
    }).join("");
    const disclaimer = data.foodAndSteps?.disclaimer || "A starting plan, not medical advice.";
    const sharedNote = data.source === "shared"
        ? `${data.description || "Shared programme."} Log sets on this phone, or copy it from the library to make it yours.`
        : (data.description || "");
    const showUnits = !data.bodyweightOnly;
    return `
        ${data.shoulderWarning ? `<div class="warn-banner" role="note"><strong>Shoulder.</strong> ${esc(data.shoulderWarning)}</div>` : ""}
        <p class="disclaimer">${esc(disclaimer)}</p>
        <header>
            <h1>${esc(data.programme || "Programme")}</h1>
            ${data.credit ? `<p class="fine">By ${esc(data.credit)}</p>` : ""}
            ${sharedNote ? `<p>${esc(sharedNote)}</p>` : ""}
            ${data.audience ? `<p class="fine">${esc(data.audience)}</p>` : ""}
            ${athleteBlock(data)}
        </header>
        ${renderCutPlan(data)}
        <div class="day-switch">${dayButtons}</div>
        <p class="fine">Block week</p>
        <div class="week-switch">${weekButtons}</div>
        <div class="visual-switch">
            <button type="button" class="chip" data-visuals-toggle aria-pressed="${showFormVisuals() ? "true" : "false"}">Form visuals: ${showFormVisuals() ? "ON" : "OFF"}</button>
        </div>
        ${showUnits ? `<div id="unitSlot"></div>` : ""}
        ${renderSession(data, state.day, state.week, state.store, state.date)}
        ${renderCardioLog(state)}
        <nav class="jump-row" aria-label="Programme sections">
            <a class="chip" href="#session">Today</a>
            <a class="chip" href="#cardio">Cardio</a>
            ${data.cutPlan ? `<a class="chip" href="#cut">Cut plan</a>` : ""}
            ${(data.weeklySchedule || []).length ? `<a class="chip" href="#overview">Week</a>` : ""}
            ${data.progression || data.intensityRules ? `<a class="chip" href="#progression">Progression</a>` : ""}
            ${data.muscleUpProgression ? `<a class="chip" href="#muscleup">Muscle-up</a>` : ""}
            ${data.deload ? `<a class="chip" href="#deload">Deload</a>` : ""}
            ${data.timeGuide ? `<a class="chip" href="#time">Time</a>` : ""}
            ${data.foodAndSteps ? `<a class="chip" href="#food">Food and steps</a>` : ""}
            ${data.nutritionAndRecovery ? `<a class="chip" href="#nutrition">Nutrition</a>` : ""}
            ${(data.dailyTravelHabits || []).length ? `<a class="chip" href="#habits">Habits</a>` : ""}
        </nav>
        ${renderOverview(data, state.today)}
        ${renderSessionStructure(data)}
        ${renderProgression(data, state.week)}
        ${renderMuscleUp(data)}
        ${renderDeloadGuide(data)}
        ${renderTimeGuide(data)}
        ${renderGluteAndCore(data)}
        ${renderFood(data)}
        ${renderNutrition(data)}
        ${renderHabits(data)}
        ${renderLinks()}
        <p class="disclaimer">${esc(disclaimer)}</p>
        <p class="save-state" id="saveState"></p>
    `;
}

function readCard(card) {
    const units = getUnits();
    const rows = {};
    card.querySelectorAll("input").forEach((input) => {
        const index = input.dataset.set;
        rows[index] = rows[index] || { kg: null, entered: "", unit: units, reps: "" };
        if (input.dataset.field === "reps") rows[index].reps = input.value.trim();
        if (input.dataset.field === "weight") {
            const entered = input.value.trim();
            rows[index].entered = entered;
            rows[index].unit = units;
            if (entered === "") rows[index].kg = null;
            else {
                const amount = Number(entered);
                rows[index].kg = Number.isFinite(amount) && amount >= 0
                    ? (units === "imperial" ? lbToKg(amount) : amount)
                    : null;
            }
        }
    });
    return Object.keys(rows).sort((a, b) => Number(a) - Number(b)).map((key) => rows[key]);
}

function displayFromKg(kg) {
    if (!Number.isFinite(Number(kg))) return "";
    if (getUnits() === "imperial") return String(round1(kgToLb(kg)));
    return String(round1(kg));
}

function readRating(card) {
    const difficulty = card.querySelector("[data-diff][aria-pressed='true']")?.dataset.diff || null;
    const rpeButton = card.querySelector("[data-rpe][aria-pressed='true']");
    const shoulder = card.querySelector("[data-shoulder]");
    return {
        difficulty,
        loggedRpe: rpeButton ? Number(rpeButton.dataset.rpe) : null,
        shoulderOff: Boolean(shoulder && !shoulder.hidden && shoulder.getAttribute("aria-pressed") === "true")
    };
}

function setsReady(sets) {
    return sets.length > 0 && sets.every((set) => set.reps !== "" && Number.isFinite(Number(set.reps)));
}

function fillCard(card, store, state) {
    const current = currentEntry(store, card.dataset.log, state.week, state.date);
    card.querySelectorAll("input").forEach((input) => {
        const set = current?.sets?.[Number(input.dataset.set)] || {};
        if (input.dataset.field === "weight") input.value = displayEntered(set);
        if (input.dataset.field === "reps") input.value = set.reps || "";
    });
    fillRating(card, current);
}

function fillRating(card, entry) {
    card.querySelectorAll("[data-diff]").forEach((button) => {
        button.setAttribute("aria-pressed", button.dataset.diff === entry?.difficulty ? "true" : "false");
    });
    card.querySelectorAll("[data-rpe]").forEach((button) => {
        const on = entry?.loggedRpe != null && Number(button.dataset.rpe) === Number(entry.loggedRpe);
        button.setAttribute("aria-pressed", on ? "true" : "false");
    });
    const row = card.querySelector(".rpe-row");
    const toggle = card.querySelector("[data-rpe-toggle]");
    if (row && entry?.loggedRpe != null) {
        row.hidden = false;
        if (toggle) toggle.setAttribute("aria-expanded", "true");
    }
    const shoulder = card.querySelector("[data-shoulder]");
    if (shoulder) {
        shoulder.hidden = card.dataset.press !== "1";
        shoulder.setAttribute("aria-pressed", entry?.shoulderOff ? "true" : "false");
    }
}

function suggestionHeadline(suggestion) {
    if (!suggestion || suggestion.kind === "none") return "";
    if (suggestion.kg != null) {
        const shown = shownWeight(suggestion.kg);
        if (suggestion.kind === "increase" || suggestion.kind === "next-block") {
            const deltaKg = Number(suggestion.delta);
            const delta = Number.isFinite(deltaKg)
                ? (getUnits() === "imperial" ? round1(kgToLb(deltaKg)) : round1(deltaKg))
                : "";
            return delta === "" ? `Next: ${shown}` : `Next: ${shown}  ↑ +${delta}`;
        }
        if (suggestion.kind === "drop" || suggestion.kind === "deload") return `Drop to ${shown}`;
        if (suggestion.kind === "hold") return `Hold ${shown}`;
        return `Start around ${shown}`;
    }
    const line = formatSuggestion(suggestion, shownWeight);
    if (line && suggestion.reason && line === suggestion.reason) return "";
    return line;
}

function suggestionFor(card, store, state) {
    const entries = store.exercises[card.dataset.log] || [];
    const last = selectLast(entries, state.week, state.date);
    const deloadWeek = Number(card.dataset.deloadWeek);
    const prior = entries.filter((item) => !(item.week === state.week && item.date === state.date));
    const byDate = (list) => list.slice().sort((a, b) => (a.date === b.date ? b.week - a.week : a.date < b.date ? 1 : -1));
    const working = byDate(prior.filter((item) => item.week !== deloadWeek));
    const weekOne = byDate(prior.filter((item) => item.week === 1));
    if (usesCustomLogs(state.data)) {
        return suggestProgression({
            name: card.dataset.movement,
            reps: card.dataset.reps,
            rpe: card.dataset.targetRpe,
            startLoad: card.dataset.startLoad,
            notes: card.dataset.notes,
            last,
            week: state.week,
            deloadWeek,
            lastWorkingKg: workingKg(working[0]?.sets),
            weekOneKg: workingKg(weekOne[0]?.sets),
            weekOneReps: workingReps(weekOne[0]?.sets),
            shoulderWarning: state.data?.shoulderWarning || "",
            bodyweightOnly: Boolean(state.data?.bodyweightOnly)
        });
    }
    return suggestLoad({
        name: card.dataset.movement,
        reps: card.dataset.reps,
        rpe: card.dataset.targetRpe,
        startLoad: card.dataset.startLoad,
        last,
        week: state.week,
        deloadWeek,
        lastWorkingKg: workingKg(working[0]?.sets),
        weekOneKg: workingKg(weekOne[0]?.sets),
        shoulderWarning: state.data?.shoulderWarning || ""
    });
}

function paintMeta(card, store, state) {
    const entries = store.exercises[card.dataset.log] || [];
    const lastLine = card.querySelector(".last");
    const lastText = formatLast(selectLast(entries, state.week, state.date), card.dataset.mode);
    if (lastLine && lastLine.textContent !== lastText) lastLine.textContent = lastText;

    const suggestion = suggestionFor(card, store, state);
    const box = card.querySelector(".suggest");
    if (box) {
        const line = suggestionHeadline(suggestion);
        box.hidden = suggestion.kind === "none";
        box.querySelector(".suggest-line").textContent = line;
        box.querySelector(".suggest-line").hidden = !line;
        box.querySelector(".suggest-reason").textContent = suggestion.reason || "";
        box.querySelector(".suggest-warning").textContent = suggestion.warning || "";
        const use = box.querySelector("[data-use-load]");
        if (suggestion.kg != null) {
            use.hidden = false;
            use.dataset.kg = String(suggestion.kg);
            use.removeAttribute("data-reps");
            use.textContent = `Use ${shownWeight(suggestion.kg)}`;
        } else if (suggestion.reps != null) {
            use.hidden = false;
            use.dataset.reps = String(suggestion.reps);
            use.removeAttribute("data-kg");
            use.textContent = suggestion.unit === "s" ? `Use ${suggestion.reps} s` : `Use ${suggestion.reps} reps`;
        } else {
            use.hidden = true;
            use.removeAttribute("data-kg");
            use.removeAttribute("data-reps");
        }
    }

    const rate = card.querySelector(".rate");
    if (rate) rate.hidden = !setsReady(readCard(card));
    const hint = card.querySelector(".hint");
    if (hint && hint.textContent) hint.textContent = "";
}

function bind(root, data, state) {
    if (!data.bodyweightOnly) {
        mountUnitToggle(document.getElementById("unitSlot"), () => render(root, data, state));
    }
    root.querySelector("[data-visuals-toggle]")?.addEventListener("click", () => {
        writeFormVisuals(!showFormVisuals());
        render(root, data, state);
    });
    root.querySelectorAll(".lift-visual").forEach((button) => bindVisualButton(button));
    root.querySelectorAll("[data-week]").forEach((button) => {
        button.addEventListener("click", () => {
            state.week = Number(button.dataset.week);
            writeWeek(data, state.week);
            render(root, data, state);
        });
    });
    root.querySelectorAll("button[data-day]").forEach((button) => {
        button.addEventListener("click", () => {
            state.day = button.dataset.day;
            render(root, data, state);
        });
    });
    const store = loadStore();
    root.querySelectorAll(".lift").forEach((card) => {
        const persist = () => {
            const fresh = loadStore();
            const key = card.dataset.log;
            const rating = readRating(card);
            fresh.exercises[key] = upsertSession(fresh.exercises[key], {
                date: state.date,
                week: state.week,
                sets: readCard(card),
                difficulty: rating.difficulty,
                loggedRpe: rating.loggedRpe,
                shoulderOff: rating.shoulderOff
            });
            const status = document.getElementById("saveState");
            if (!writeJSON(LOG_KEY, fresh)) {
                if (status) status.textContent = "Could not save on this device.";
                return null;
            }
            if (status && !status.textContent) status.textContent = "Saved on this device.";
            const saved = (fresh.exercises[key] || []).find((item) => item.date === state.date && item.week === state.week);
            pushProgrammeSession(key, saved || { date: state.date, week: state.week, sets: [] });
            paintMeta(card, fresh, state);
            return fresh;
        };

        fillCard(card, store, state);
        paintMeta(card, store, state);
        // iOS Safari will not focus an input when an ancestor has a click listener.
        // Keep listeners on the buttons so the set boxes can open the keyboard.
        card.querySelectorAll("input").forEach((input) => input.addEventListener("input", persist));
        card.querySelectorAll("[data-pick-movement]").forEach((button) => {
            button.addEventListener("click", () => {
                const movement = button.dataset.pickMovement;
                card.dataset.movement = movement;
                if (card.dataset.logLock !== "1") {
                    card.dataset.log = logKey(card.dataset.kind, card.dataset.day, movement);
                }
                card.dataset.press = isPressingMovement(movement) ? "1" : "0";
                card.dataset.startLoad = movement === card.dataset.programmed
                    ? card.dataset.parentStart
                    : movement;
                card.querySelectorAll("[data-pick-movement]").forEach((choice) => {
                    choice.setAttribute("aria-pressed", choice === button ? "true" : "false");
                });
                paintCardVisual(card, movement);
                const nextStore = loadStore();
                fillCard(card, nextStore, state);
                paintMeta(card, nextStore, state);
            });
        });
        card.querySelectorAll("[data-diff]").forEach((button) => {
            button.addEventListener("click", () => {
                card.querySelectorAll("[data-diff]").forEach((choice) => {
                    choice.setAttribute("aria-pressed", choice === button ? "true" : "false");
                });
                persist();
            });
        });
        const rpeToggle = card.querySelector("[data-rpe-toggle]");
        rpeToggle?.addEventListener("click", () => {
            const row = card.querySelector(".rpe-row");
            row.hidden = !row.hidden;
            rpeToggle.setAttribute("aria-expanded", row.hidden ? "false" : "true");
        });
        card.querySelectorAll("[data-rpe]").forEach((button) => {
            button.addEventListener("click", () => {
                const on = button.getAttribute("aria-pressed") === "true";
                card.querySelectorAll("[data-rpe]").forEach((choice) => choice.setAttribute("aria-pressed", "false"));
                if (!on) button.setAttribute("aria-pressed", "true");
                persist();
            });
        });
        card.querySelector("[data-shoulder]")?.addEventListener("click", () => {
            const shoulder = card.querySelector("[data-shoulder]");
            const on = shoulder.getAttribute("aria-pressed") === "true";
            shoulder.setAttribute("aria-pressed", on ? "false" : "true");
            persist();
        });
        card.querySelector("[data-use-load]")?.addEventListener("click", () => {
            const use = card.querySelector("[data-use-load]");
            if (use.dataset.kg) {
                const shown = displayFromKg(Number(use.dataset.kg));
                card.querySelectorAll("[data-field=weight]").forEach((input) => {
                    input.value = shown;
                });
            } else if (use.dataset.reps) {
                card.querySelectorAll("[data-field=reps]").forEach((input) => {
                    input.value = use.dataset.reps;
                });
            } else {
                return;
            }
            persist();
        });
    });
    bindCardio(root, data, state);
}

function paintCardioRecent(root, state) {
    const box = root.querySelector("[data-cardio-recent]");
    if (box) box.innerHTML = renderCardioSessions(state.cardio || loadCardioStore(), state.week);
}

function bindCardio(root, data, state) {
    const form = root.querySelector("[data-cardio-form]");
    if (!form) return;
    const activity = form.querySelector("[data-cardio-activity]");
    const customWrap = form.querySelector("[data-cardio-custom-wrap]");
    const errorBox = form.querySelector("[data-cardio-error]");
    const syncCustom = () => {
        if (customWrap) customWrap.hidden = activity?.value !== "Other";
    };
    activity?.addEventListener("change", syncCustom);
    syncCustom();
    form.querySelectorAll("[data-cardio-rpe]").forEach((button) => {
        button.addEventListener("click", () => {
            const on = button.getAttribute("aria-pressed") === "true";
            form.querySelectorAll("[data-cardio-rpe]").forEach((choice) => choice.setAttribute("aria-pressed", "false"));
            if (!on) button.setAttribute("aria-pressed", "true");
        });
    });
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const rpeButton = form.querySelector("[data-cardio-rpe][aria-pressed='true']");
        const checked = validateCardioInput({
            activityType: activity?.value,
            customActivity: form.elements.customActivity?.value,
            durationMin: form.elements.durationMin?.value,
            distanceKm: form.elements.distanceKm?.value,
            rpe: rpeButton ? rpeButton.dataset.cardioRpe : "",
            notes: form.elements.notes?.value,
            date: form.elements.date?.value || state.date,
            week: state.week
        });
        if (!checked.ok) {
            if (errorBox) {
                errorBox.hidden = false;
                errorBox.textContent = checked.errors[0];
            }
            return;
        }
        if (errorBox) {
            errorBox.hidden = true;
            errorBox.textContent = "";
        }
        const next = upsertCardioSession(loadCardioStore(), checked.session);
        const status = document.getElementById("saveState");
        if (!writeCardioStore(next)) {
            if (status) status.textContent = "Could not save on this device.";
            return;
        }
        state.cardio = next;
        if (status) status.textContent = "Saved on this device.";
        form.reset();
        if (form.elements.date) form.elements.date.value = state.date;
        if (form.elements.week) form.elements.week.value = String(state.week);
        form.querySelectorAll("[data-cardio-rpe]").forEach((choice) => choice.setAttribute("aria-pressed", "false"));
        syncCustom();
        paintCardioRecent(root, state);
        bindCardioDeletes(root, state);
        const synced = await pushCardioSession(checked.session);
        if (status && synced) status.textContent = "Saved on this device and synced.";
    });
    bindCardioDeletes(root, state);
}

function bindCardioDeletes(root, state) {
    root.querySelectorAll("[data-cardio-delete]").forEach((button) => {
        if (button.dataset.cardioBound === "1") return;
        button.dataset.cardioBound = "1";
        button.addEventListener("click", async () => {
            const id = button.dataset.cardioDelete;
            const next = removeCardioSession(loadCardioStore(), id);
            writeCardioStore(next);
            state.cardio = next;
            paintCardioRecent(root, state);
            bindCardioDeletes(root, state);
            await deleteRemoteCardioSession(id);
        });
    });
}

function render(root, data, state) {
    state.store = loadStore();
    state.cardio = loadCardioStore();
    state.data = data;
    closeVisualLightbox();
    root.classList.toggle("visuals-off", !showFormVisuals());
    root.innerHTML = pageHtml(data, state);
    bind(root, data, state);
}

async function loadTewieTemplate() {
    const response = await fetch(new URL("../data/programme.json", import.meta.url));
    if (!response.ok) throw new Error("load failed");
    return markTewieTemplate(await response.json());
}

function weekdaySchedule(data) {
    return (data.weeklySchedule || []).some((item) => DAY_LABEL[item.day]);
}

function defaultDay(data, today) {
    const days = (data.weeklySchedule || []).map((item) => item.day);
    if (weekdaySchedule(data) && days.includes(today)) return today;
    const training = (data.strengthDays || [])[0]?.day;
    return training || days.find((day) => day !== "Rest") || days[0] || today;
}

async function loadActiveTemplate() {
    const requestedId = new URLSearchParams(location.search).get("id");
    if (requestedId) {
        if (requestedId === "builtin") return loadTewieTemplate();
        const programme = await getProgramme(requestedId);
        if (!programme) throw new Error("missing programme");
        if (isTewieProgrammeName(programme.name)) return loadTewieTemplate();
        return normalizeProgramme(programme, { source: programme.shared ? "shared" : "active" });
    }
    try {
        const training = await loadTrainingProgramme();
        if (training?.programme && !isTewieProgrammeName(training.programme.name)) {
            return normalizeProgramme(training.programme, { source: training.source });
        }
    } catch (err) {
        /* The built-in template still loads. */
    }
    return loadTewieTemplate();
}

async function init() {
    const root = document.getElementById("app");
    if (!root) return;
    try {
        const data = await loadActiveTemplate();
        const maxWeek = Number(data.blockWeeks) || 8;
        const today = weekdaySchedule(data) ? weekdayKey(new Date()) : "";
        const state = {
            data,
            today,
            date: localISODate(new Date()),
            day: defaultDay(data, today),
            week: savedWeek(data, maxWeek)
        };
        const merged = await mergeRemoteLogs(loadStore());
        if (merged.changed) writeJSON(LOG_KEY, merged.store);
        const cardioMerged = await mergeRemoteCardio(loadCardioStore());
        if (cardioMerged.changed) writeCardioStore(cardioMerged.store);
        render(root, data, state);
    } catch (err) {
        root.textContent = "Could not load the programme. Check data/programme.json.";
    }
}

if (typeof document !== "undefined") init();
