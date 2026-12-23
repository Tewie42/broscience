import { esc } from "./html.js";
import { getUnits, kgToLb, lbToKg, mountUnitToggle, round1, weightLabel } from "./units.js";
import { readJSON, writeJSON } from "./store.js";
import { mergeRemoteLogs, pushProgrammeSession } from "./programme-sync.js";
import {
    isBrodetteProgrammeName,
    isFeaturedBuiltinName,
    isHotelProgrammeName,
    loadTrainingProgramme,
    sameProgrammeName
} from "./programme-data.js";
import {
    blockPlan,
    formatSuggestion,
    isPressingMovement,
    loadMode,
    suggestProgression,
    workingKg,
    workingReps
} from "./progression.js";

const LOG_KEY = "broscience.programme.logs.v1";
const WEEK_MAP_KEY = "broscience.programme.week.byProgramme.v1";

function today() {
    const date = new Date();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
}

function logKey(programmeId, exerciseId) {
    return `custom|${programmeId}|${exerciseId}`;
}

function loadStore() {
    const data = readJSON(LOG_KEY, { exercises: {} });
    if (!data || typeof data !== "object") return { exercises: {} };
    if (!data.exercises) data.exercises = {};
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

function displayEntered(set) {
    if (!set || set.kg == null) return "";
    const units = getUnits();
    if (set.unit === units && set.entered != null && set.entered !== "") return set.entered;
    return String(round1(units === "imperial" ? kgToLb(set.kg) : set.kg));
}

function displayFromKg(kg) {
    if (!Number.isFinite(Number(kg))) return "";
    if (getUnits() === "imperial") return String(round1(kgToLb(kg)));
    return String(round1(kg));
}

function upsertSession(entries, entry) {
    const list = (entries || []).filter((item) => !(item.week === entry.week && item.date === entry.date));
    const hasData = (entry.sets || []).some((set) => set.reps || set.kg != null || set.entered);
    if (hasData) list.push(entry);
    return list;
}

function selectLast(entries, week, date) {
    return (entries || [])
        .filter((item) => !(item.week === week && item.date === date))
        .filter((item) => (item.sets || []).some((set) => set.reps))
        .sort((a, b) => (a.date === b.date ? b.week - a.week : a.date < b.date ? 1 : -1))[0] || null;
}

function currentEntry(store, key, week, date) {
    return (store.exercises[key] || []).find((item) => item.week === week && item.date === date) || null;
}

function savedWeek(programmeId, maxWeek) {
    const map = readJSON(WEEK_MAP_KEY, {});
    const saved = Number(map?.[programmeId]);
    return Number.isInteger(saved) && saved >= 1 && saved <= maxWeek ? saved : 1;
}

function writeWeek(programmeId, week) {
    const map = readJSON(WEEK_MAP_KEY, {});
    const next = map && typeof map === "object" ? map : {};
    next[programmeId] = week;
    writeJSON(WEEK_MAP_KEY, next);
}

function programmeBodyweightOnly(programme) {
    if (isHotelProgrammeName(programme?.name)) return true;
    const gear = (programme?.equipment || []).join(" ").toLowerCase();
    return /none|zero equipment|no equipment|bodyweight only/.test(gear);
}

function plannedSets(exercise, week, deloadWeek) {
    if (week === deloadWeek) return 2;
    return Math.min(20, Math.max(1, Number(exercise.sets) || 1));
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

function exerciseMode(exercise, programme, last) {
    return loadMode({
        name: exercise.name,
        reps: exercise.reps,
        notes: exercise.notes,
        startLoad: exercise.startLoad || "",
        bodyweightOnly: programmeBodyweightOnly(programme),
        last
    });
}

function showWeightField(mode, programme) {
    if (programmeBodyweightOnly(programme) && (mode === "bodyweight" || mode === "timed" || mode === "mixed")) return false;
    return mode === "weighted" || mode === "timed-loaded" || mode === "bodyweight";
}

function workLabel(mode) {
    return mode === "timed" || mode === "timed-loaded" ? "sec" : "reps";
}

function dayChipLabel(name) {
    const text = String(name || "").trim();
    const short = text.split("·")[0].trim();
    return short || text;
}

function renderLift(exercise, programme, state, store) {
    const key = logKey(programme.id, exercise.id);
    const last = selectLast(store.exercises[key] || [], state.week, state.date);
    const mode = exerciseMode(exercise, programme, last);
    const sets = plannedSets(exercise, state.week, state.deloadWeek);
    const current = currentEntry(store, key, state.week, state.date);
    const rpeChips = Array.from({ length: 10 }, (_, index) => {
        const value = index + 1;
        return `<button type="button" class="chip" data-rpe="${value}">${value}</button>`;
    }).join("");
    const rows = Array.from({ length: sets }, (_, index) => {
        const set = current?.sets?.[index] || {};
        const weightField = showWeightField(mode, programme) ? `
            <input type="text" data-set="${index}" data-field="weight" inputmode="decimal" autocomplete="off" placeholder="0.0" aria-label="${esc(exercise.name)} set ${index + 1} ${mode === "bodyweight" ? "added weight" : "weight"}" value="${esc(displayEntered(set))}">
            <span class="unit-label">${esc(weightLabel())}</span>
        ` : "";
        return `
            <div class="set-row">
                <span>Set ${index + 1}</span>
                ${weightField}
                <input type="text" data-set="${index}" data-field="reps" inputmode="numeric" autocomplete="off" placeholder="0" aria-label="${esc(exercise.name)} set ${index + 1} ${workLabel(mode)}" value="${esc(set.reps || "")}">
                <span>${esc(workLabel(mode))}</span>
            </div>
        `;
    }).join("");
    const meta = [exercise.rpe ? `RPE ${exercise.rpe}` : "", exercise.rest ? `Rest ${exercise.rest}` : ""].filter(Boolean).join(" · ");
    return `
        <article class="lift"
            data-log="${esc(key)}"
            data-movement="${esc(exercise.name)}"
            data-reps="${esc(exercise.reps || "")}"
            data-target-rpe="${esc(exercise.rpe || "")}"
            data-start-load="${esc(exercise.startLoad || "")}"
            data-notes="${esc(exercise.notes || "")}"
            data-mode="${esc(mode)}"
            data-press="${isPressingMovement(exercise.name) ? "1" : "0"}"
            data-deload-week="${esc(state.deloadWeek)}">
            <h3>${esc(exercise.name)}</h3>
            <p class="prescription">${esc(sets)} × ${esc(exercise.reps || "reps")}${exercise.rpe ? ` · RPE ${esc(exercise.rpe)}` : ""}</p>
            ${exercise.notes ? `<p class="fine">${esc(exercise.notes)}</p>` : ""}
            ${meta && !exercise.rpe ? `<p class="fine">${esc(meta)}</p>` : ""}
            ${(exercise.swaps || []).length ? `<p class="fine">Swap: ${esc(exercise.swaps.join("; "))}</p>` : ""}
            <div class="suggest" hidden>
                <p class="suggest-line"></p>
                <p class="suggest-reason"></p>
                <p class="suggest-warning"></p>
                <button type="button" class="chip use-load" data-use-load hidden>Use this target</button>
                <p class="fine">Suggestion only. Type over it if you want a different target.</p>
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

function featuredExtras(programme) {
    let html = "";
    if (isFeaturedBuiltinName(programme.name)) {
        const fallbackCredit = isBrodetteProgrammeName(programme.name) ? "Brodette / Coach" : "Tewie / Coach";
        html += `<p class="fine">By ${esc(programme.credit || programme.author || fallbackCredit)}</p>`;
        if (programme.intensityRules) html += `<p>${esc(programme.intensityRules)}</p>`;
        if (programme.warmUp) {
            const moves = (programme.warmUp.exercises || []).map((exercise) => `
                <li>${esc(exercise.name)} · ${esc(exercise.reps)}${exercise.notes ? `. ${esc(exercise.notes)}` : ""}</li>
            `).join("");
            html += `<section class="card"><h2>Warm-up · ${esc(programme.warmUp.durationMin || 4)} min</h2><ul>${moves}</ul></section>`;
        }
    }
    return html;
}

function closingExtras(programme) {
    let html = "";
    if (isHotelProgrammeName(programme.name) && (programme.dailyTravelHabits || []).length) {
        html += `<section class="card"><h2>Daily travel habits</h2><ul>${programme.dailyTravelHabits.map((habit) => `<li>${esc(habit)}</li>`).join("")}</ul></section>`;
    }
    if (isBrodetteProgrammeName(programme.name) && programme.nutritionAndRecovery) {
        const food = programme.nutritionAndRecovery;
        const lines = [
            food.caloriesKcal,
            food.proteinG,
            food.stepsPerDay ? `${food.stepsPerDay} steps/day` : "",
            food.hydration,
            food.healthGuardrail ? `Health guardrail: ${food.healthGuardrail}` : ""
        ].filter(Boolean).map((line) => `<p>${esc(line)}</p>`).join("");
        html += `<section class="card"><h2>Nutrition and recovery</h2>${lines}</section>`;
    }
    html += `<p><a href="library.html">Programme library</a></p>`;
    html += `<p class="save-state" id="saveState"></p>`;
    return html;
}

function pageHtml(programme, training, state, store) {
    const day = programme.days.find((item) => item.id === state.dayId) || programme.days[0];
    const dayButtons = (programme.days || []).map((item) => {
        const pressed = item.id === day?.id ? "true" : "false";
        return `<button type="button" class="chip" data-day-id="${esc(item.id)}" aria-pressed="${pressed}" aria-label="${esc(item.name)}">${esc(dayChipLabel(item.name))}</button>`;
    }).join("");
    const weekButtons = Array.from({ length: state.weeks }, (_, index) => {
        const number = index + 1;
        const label = number === state.deloadWeek ? `${number} deload` : String(number);
        const pressed = number === state.week ? "true" : "false";
        return `<button type="button" class="chip" data-week="${number}" aria-pressed="${pressed}">${esc(label)}</button>`;
    }).join("");
    const note = training.source === "shared"
        ? `${programme.description || "Shared programme."} Log sets on this phone, or copy it from the library to make it yours.`
        : (programme.description || "Your active programme.");
    const deload = state.week === state.deloadWeek
        ? `<div class="deload">Deload week: 2 sets, easier work, stop well short of failure.</div>`
        : "";
    let html = `
        <h1>${esc(programme.name)}</h1>
        <p>${esc(note)}</p>
        ${featuredExtras(programme)}
        <div class="day-switch tool-row">${dayButtons}</div>
        <p class="fine">Block week</p>
        <div class="week-switch">${weekButtons}</div>
        ${programmeBodyweightOnly(programme) ? "" : `<div id="unitSlot"></div>`}
        ${deload}
    `;
    if (!day) {
        html += `<p>This programme has no days yet.</p>${closingExtras(programme)}`;
        return html;
    }
    html += `<h2>${esc(day.name)}</h2>`;
    html += (day.exercises || []).map((exercise) => renderLift(exercise, programme, state, store)).join("");
    html += closingExtras(programme);
    return html;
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

function suggestionFor(card, store, state, programme) {
    const entries = store.exercises[card.dataset.log] || [];
    const last = selectLast(entries, state.week, state.date);
    const prior = entries.filter((item) => !(item.week === state.week && item.date === state.date))
        .filter((item) => (item.sets || []).some((set) => set.reps));
    const byDate = (list) => list.slice().sort((a, b) => (a.date === b.date ? b.week - a.week : a.date < b.date ? 1 : -1));
    const working = byDate(prior.filter((item) => item.week !== state.deloadWeek));
    const weekOne = byDate(prior.filter((item) => item.week === 1));
    return suggestProgression({
        name: card.dataset.movement,
        reps: card.dataset.reps,
        rpe: card.dataset.targetRpe,
        startLoad: card.dataset.startLoad,
        notes: card.dataset.notes,
        last,
        week: state.week,
        deloadWeek: state.deloadWeek,
        lastWorkingKg: workingKg(working[0]?.sets),
        weekOneKg: workingKg(weekOne[0]?.sets),
        weekOneReps: workingReps(weekOne[0]?.sets),
        shoulderWarning: programme.shoulderWarning || "",
        bodyweightOnly: programmeBodyweightOnly(programme)
    });
}

function paintMeta(card, store, state, programme) {
    const entries = store.exercises[card.dataset.log] || [];
    const last = selectLast(entries, state.week, state.date);
    const lastLine = card.querySelector(".last");
    const lastText = formatLast(last, card.dataset.mode);
    if (lastLine && lastLine.textContent !== lastText) lastLine.textContent = lastText;

    const suggestion = suggestionFor(card, store, state, programme);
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
}

function bind(root, programme, training, state) {
    if (!programmeBodyweightOnly(programme)) {
        mountUnitToggle(document.getElementById("unitSlot"), () => render(root, programme, training, state));
    }
    root.querySelectorAll("[data-week]").forEach((button) => {
        button.addEventListener("click", () => {
            state.week = Number(button.dataset.week);
            writeWeek(programme.id, state.week);
            render(root, programme, training, state);
        });
    });
    root.querySelectorAll("[data-day-id]").forEach((button) => {
        button.addEventListener("click", () => {
            state.dayId = button.dataset.dayId;
            render(root, programme, training, state);
        });
    });
    const store = loadStore();
    root.querySelectorAll(".lift").forEach((card) => {
        fillRating(card, currentEntry(store, card.dataset.log, state.week, state.date));
        paintMeta(card, store, state, programme);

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
            paintMeta(card, fresh, state, programme);
            return fresh;
        };

        card.querySelectorAll("input").forEach((input) => input.addEventListener("input", persist));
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
            }
            persist();
        });
    });
}

function render(root, programme, training, state) {
    const store = loadStore();
    root.innerHTML = pageHtml(programme, training, state, store);
    bind(root, programme, training, state);
}

export async function renderUserProgramme(root) {
    const training = await loadTrainingProgramme();
    if (!training) return false;
    const programme = training.programme;
    if (sameProgrammeName(programme.name, "Tewie's program")) return false;
    const plan = blockPlan(programme);
    const state = {
        date: today(),
        dayId: programme.days[0]?.id || "",
        weeks: plan.weeks,
        deloadWeek: plan.deloadWeek,
        week: savedWeek(programme.id, plan.weeks)
    };
    const merged = await mergeRemoteLogs(loadStore());
    if (merged.changed) writeJSON(LOG_KEY, merged.store);
    render(root, programme, training, state);
    return true;
}
