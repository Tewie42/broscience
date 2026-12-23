import { esc } from "./html.js";
import { mergeRemoteLogs, pushProgrammeSession } from "./programme-sync.js";
import { renderUserProgramme } from "./user-programme.js";
import { isPressingMovement, suggestLoad, workingKg } from "./progression.js";
import { readJSON, writeJSON } from "./store.js";
import { cmToInches, getUnits, kgToLb, lbToKg, mountUnitToggle, round1, weightLabel } from "./units.js";

const LOG_KEY = "broscience.programme.logs.v1";
const WEEK_KEY = "broscience.programme.week";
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
    return Number.isFinite(parsed) ? parsed : 8;
}

export function plannedSets(exercise, { day, week, kind, deloadWeek }) {
    if (week === deloadWeek) return 2;
    if (kind === "abs" && (day === "Mon" || day === "Sat")) return 2;
    if (typeof exercise.sets === "number" && exercise.sets > 0) return exercise.sets;
    const match = String(exercise.sets ?? "").match(/(\d+)\s*-\s*(\d+)/);
    if (match) return Number(match[2]);
    const parsed = parseInt(exercise.sets, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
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

function currentEntry(store, key, week, date) {
    return (store.exercises[key] || []).find((item) => item.week === week && item.date === date) || null;
}

function formatLast(entry) {
    if (!entry) return "";
    const bits = (entry.sets || []).map((set) => {
        const weight = shownWeight(set.kg);
        if (weight && set.reps) return `${weight} × ${set.reps}`;
        if (set.reps) return `${set.reps} reps`;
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

function renderWarmup(data, day) {
    const warm = data.warmUp;
    if (!warm) return "";
    const moves = (warm.exercises || []).map((exercise) => `
        <li><strong>${esc(exercise.name)}</strong> — ${esc(exercise.sets)} × ${esc(exercise.reps)}. ${esc(exercise.notes || "")}</li>
    `).join("");
    return `
        <section class="warmup">
            <h2>Shoulder warm-up · ${esc(warm.durationMin)} min</h2>
            <p>${esc(warm.when || "")}</p>
            <p>${esc(warm.rounds)} rounds</p>
            <ol>${moves}</ol>
            <p>${esc(rampLine(day))}</p>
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

function renderLift(exercise, ctx, tag, showRest) {
    const sets = plannedSets(exercise, ctx);
    const repTop = ctx.pullUpNote && exercise.name === "Pull-ups" ? null : parseRepTop(exercise.reps);
    const key = logKey(ctx.kind, ctx.day, exercise.name);
    const rpeChips = Array.from({ length: 10 }, (_, index) => {
        const value = index + 1;
        return `<button type="button" class="chip" data-rpe="${value}">${value}</button>`;
    }).join("");
    const rows = Array.from({ length: sets }, (_, index) => `
        <div class="set-row">
            <span>Set ${index + 1}</span>
            <input type="text" data-set="${index}" data-field="weight" inputmode="decimal" min="0" step="0.5" placeholder="0.0" aria-label="${esc(exercise.name)} set ${index + 1} weight">
            <span class="unit-label">${esc(weightLabel())}</span>
            <input type="text" data-set="${index}" data-field="reps" inputmode="numeric" min="0" step="1" placeholder="0" aria-label="${esc(exercise.name)} set ${index + 1} reps">
            <span>reps</span>
        </div>
    `).join("");
    return `
        <article class="lift"
            data-log="${esc(key)}"
            data-kind="${esc(ctx.kind)}"
            data-day="${esc(ctx.day)}"
            data-movement="${esc(exercise.name)}"
            data-programmed="${esc(exercise.name)}"
            data-parent-start="${esc(exercise.startLoad || "")}"
            data-start-load="${esc(exercise.startLoad || "")}"
            data-reps="${esc(exercise.reps || "")}"
            data-target-rpe="${esc(exercise.rpe || "")}"
            data-deload-week="${esc(ctx.deloadWeek)}"
            data-press="${isPressingMovement(exercise.name) ? "1" : "0"}"
            data-rep-top="${repTop ?? ""}"
            data-deload="${ctx.week === ctx.deloadWeek ? "1" : "0"}">
            <h3><span class="tag">${esc(tag)}</span> ${esc(exercise.name)}</h3>
            <p class="prescription">${esc(sets)} × ${esc(exercise.reps)}${exercise.rpe ? ` · RPE ${esc(exercise.rpe)}` : ""}</p>
            ${exercise.startLoad ? `<p><strong>Start:</strong> ${esc(exercise.startLoad)}</p>` : ""}
            ${exercise.notes ? `<p>${esc(exercise.notes)}</p>` : ""}
            ${showRest && exercise.rest ? `<p class="rest">Rest: ${esc(exercise.rest)}</p>` : ""}
            ${movementButtons(exercise)}
            <div class="suggest" hidden>
                <p class="suggest-line"></p>
                <p class="suggest-reason"></p>
                <p class="suggest-warning"></p>
                <button type="button" class="chip use-load" data-use-load hidden>Use this load</button>
                <p class="fine">Suggestion only. Type over it if you want a different load.</p>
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

function renderSession(data, day, week) {
    const schedule = (data.weeklySchedule || []).find((item) => item.day === day);
    const strength = (data.strengthDays || []).find((item) => item.day === day);
    const deloadWeek = deloadWeekNumber(data);
    const deload = week === deloadWeek;
    const phase = (data.progression?.phases || []).find((item) => /deload/i.test(item.name || ""));
    let html = `<section id="session"><h2>${esc(DAY_LABEL[day] || day)} · ${esc(schedule?.morning || (strength ? strength.name : "Rest"))}</h2>`;
    html += `<p class="fine">Coach loads are written in kilograms. Logging is in ${esc(weightLabel())}.</p>`;
    if (deload && phase) html += `<div class="deload">${esc(phase.detail)}</div>`;
    if (strength) {
        html += `<p>Keep the morning to ${esc(data.morningSessionMaxMin || strength.durationMin)} min. ${esc(strength.name)}.</p>`;
        html += renderWarmup(data, strength);
        html += renderGroups(strength.exercises, {
            day,
            week,
            kind: "strength",
            deloadWeek,
            pullUpNote: Boolean(strength.pullUpProgression)
        });
        if (strength.pullUpProgression) {
            html += `<section class="panel"><h3>Pull-up progression</h3><ol>${strength.pullUpProgression.map((step) => `<li>${esc(step)}</li>`).join("")}</ol></section>`;
        }
    } else {
        html += `<p class="panel">Morning is a rest. No lifting today.</p>`;
    }

    const cardio = cardioPlan(data, day, week);
    const abs = data.evening?.absCircuit;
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
        html += renderGroups(abs.exercises, { day, week, kind: "abs", deloadWeek });
        if (abs.progression) {
            html += `<h3>Abs progression</h3><ol>${abs.progression.map((step) => `<li>${esc(step)}</li>`).join("")}</ol>`;
        }
    }
    html += `</section></section>`;
    return html;
}

function renderOverview(data, today) {
    const rows = (data.weeklySchedule || []).map((item) => `
        <tr${item.day === today ? " class=\"today-row\"" : ""}>
            <th>${esc(item.day)}${item.day === today ? " · today" : ""}</th>
            <td data-label="Morning">${esc(item.morning)}</td>
            <td data-label="Evening">${esc(item.evening)}</td>
        </tr>
    `).join("");
    return `
        <section id="overview">
            <h2>Weekly overview</h2>
            <p>${esc(data.evening?.rules || "")}</p>
            <div class="table-wrap">
                <table class="stack">
                    <thead><tr><th>Day</th><th>Morning</th><th>Evening</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        </section>
    `;
}

function renderProgression(data, week) {
    const progression = data.progression || {};
    const rules = (progression.rules || []).map((rule) => `<li>${esc(rule)}</li>`).join("");
    const phases = (progression.phases || []).map((phase) => `
        <li${week === deloadWeekNumber(data) && /deload/i.test(phase.name || "") ? " class=\"today-row\"" : ""}>
            <strong>${esc(phase.name || `Weeks ${phase.weeks}`)}</strong> — ${esc(phase.detail)}
        </li>
    `).join("");
    return `
        <section id="progression">
            <h2>Progression</h2>
            <p>${esc(progression.method || "")}</p>
            <p>${esc(data.intensityRules || "")}</p>
            <ul>${rules}</ul>
            <ul>${phases}</ul>
        </section>
    `;
}

function renderFood(data) {
    const food = data.foodAndSteps || {};
    const rows = Object.keys(food)
        .filter((key) => key !== "disclaimer" && food[key])
        .map((key) => `<h3>${esc(foodLabel(key))}</h3><p>${esc(convertKgText(food[key]))}</p>`)
        .join("");
    return `<section id="food"><h2>Food and steps</h2>${rows}</section>`;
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
        return `<button type="button" class="chip${today}" data-day="${esc(day)}" aria-pressed="${pressed}" aria-label="${esc(DAY_LABEL[day] || day)}${day === state.today ? ", today" : ""}">${esc(day)}</button>`;
    }).join("");
    const disclaimer = data.foodAndSteps?.disclaimer || "A starting plan, not medical advice.";
    return `
        <div class="warn-banner" role="note"><strong>Shoulder.</strong> ${esc(data.shoulderWarning || "")}</div>
        <p class="disclaimer">${esc(disclaimer)}</p>
        <header>
            <h1>${esc(data.programme || "Programme")}</h1>
            ${athleteBlock(data)}
        </header>
        ${renderCutPlan(data)}
        <div class="day-switch">${dayButtons}</div>
        <p class="fine">Block week</p>
        <div class="week-switch">${weekButtons}</div>
        <div id="unitSlot"></div>
        ${renderSession(data, state.day, state.week)}
        <nav class="jump-row" aria-label="Programme sections">
            <a class="chip" href="#session">Today</a>
            ${data.cutPlan ? `<a class="chip" href="#cut">Cut plan</a>` : ""}
            <a class="chip" href="#overview">Week</a>
            <a class="chip" href="#progression">Progression</a>
            <a class="chip" href="#food">Food and steps</a>
        </nav>
        ${renderOverview(data, state.today)}
        ${renderProgression(data, state.week)}
        ${renderFood(data)}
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
    if (!suggestion || suggestion.kind === "none" || suggestion.kg == null) return "";
    const shown = shownWeight(suggestion.kg);
    if (suggestion.kind === "increase" || suggestion.kind === "next-block") {
        const deltaKg = Number(suggestion.delta);
        const delta = getUnits() === "imperial" ? round1(kgToLb(deltaKg)) : round1(deltaKg);
        return `Next: ${shown}  ↑ +${delta}`;
    }
    if (suggestion.kind === "drop" || suggestion.kind === "deload") return `Drop to ${shown}`;
    if (suggestion.kind === "hold") return `Hold ${shown}`;
    return `Start around ${shown}`;
}

function suggestionFor(card, store, state) {
    const entries = store.exercises[card.dataset.log] || [];
    const last = selectLast(entries, state.week, state.date);
    const deloadWeek = Number(card.dataset.deloadWeek);
    const prior = entries.filter((item) => !(item.week === state.week && item.date === state.date));
    const byDate = (list) => list.slice().sort((a, b) => (a.date === b.date ? b.week - a.week : a.date < b.date ? 1 : -1));
    const working = byDate(prior.filter((item) => item.week !== deloadWeek));
    const weekOne = byDate(prior.filter((item) => item.week === 1));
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
    const lastText = formatLast(selectLast(entries, state.week, state.date));
    if (lastLine && lastLine.textContent !== lastText) lastLine.textContent = lastText;

    const suggestion = suggestionFor(card, store, state);
    const box = card.querySelector(".suggest");
    if (box) {
        const line = suggestionHeadline(suggestion);
        box.hidden = suggestion.kind === "none";
        box.querySelector(".suggest-line").textContent = line;
        box.querySelector(".suggest-reason").textContent = suggestion.reason || "";
        box.querySelector(".suggest-warning").textContent = suggestion.warning || "";
        const use = box.querySelector("[data-use-load]");
        if (suggestion.kg == null) {
            use.hidden = true;
            use.removeAttribute("data-kg");
        } else {
            use.hidden = false;
            use.dataset.kg = String(suggestion.kg);
            use.textContent = `Use ${shownWeight(suggestion.kg)}`;
        }
    }

    const rate = card.querySelector(".rate");
    if (rate) rate.hidden = !setsReady(readCard(card));
    const hint = card.querySelector(".hint");
    if (hint && hint.textContent) hint.textContent = "";
}

function bind(root, data, state) {
    mountUnitToggle(document.getElementById("unitSlot"), () => render(root, data, state));
    root.querySelectorAll("[data-week]").forEach((button) => {
        button.addEventListener("click", () => {
            state.week = Number(button.dataset.week);
            writeJSON(WEEK_KEY, state.week);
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
                card.dataset.log = logKey(card.dataset.kind, card.dataset.day, movement);
                card.dataset.press = isPressingMovement(movement) ? "1" : "0";
                card.dataset.startLoad = movement === card.dataset.programmed
                    ? card.dataset.parentStart
                    : movement;
                card.querySelectorAll("[data-pick-movement]").forEach((choice) => {
                    choice.setAttribute("aria-pressed", choice === button ? "true" : "false");
                });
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
            if (!use.dataset.kg) return;
            const shown = displayFromKg(Number(use.dataset.kg));
            card.querySelectorAll("[data-field=weight]").forEach((input) => {
                input.value = shown;
            });
            persist();
        });
    });
}

function render(root, data, state) {
    root.innerHTML = pageHtml(data, state);
    bind(root, data, state);
}

async function init() {
    const root = document.getElementById("app");
    if (!root) return;
    try {
        if (await renderUserProgramme(root)) return;
    } catch (err) {
        /* The built-in template still loads. */
    }
    try {
        const response = await fetch(new URL("../data/programme.json", import.meta.url));
        if (!response.ok) throw new Error("load failed");
        const data = await response.json();
        const maxWeek = Number(data.blockWeeks) || 8;
        const savedWeek = Number(readJSON(WEEK_KEY, 1));
        const state = {
            data,
            today: weekdayKey(new Date()),
            date: localISODate(new Date()),
            day: weekdayKey(new Date()),
            week: Number.isInteger(savedWeek) && savedWeek >= 1 && savedWeek <= maxWeek ? savedWeek : 1
        };
        const merged = await mergeRemoteLogs(loadStore());
        if (merged.changed) writeJSON(LOG_KEY, merged.store);
        render(root, data, state);
    } catch (err) {
        root.textContent = "Could not load the programme. Check data/programme.json.";
    }
}

if (typeof document !== "undefined") init();
