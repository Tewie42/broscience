import { esc } from "./html.js";
import { epley1RM, generateWorkout } from "./ppl.js";
import { readJSON, writeJSON } from "./store.js";
import { getUnits, kgToLb, lbToKg, mountUnitToggle, preferredSex, rememberSex, round1, weightLabel } from "./units.js";

const PROFILE_KEY = "broscience.strengthProfile";
const LOG_KEY = "broscience.trackerLog";
const DOMS_KEY = "broscience.doms";

function formatLoad(load) {
    if (typeof load === "number" && Number.isFinite(load)) {
        if (getUnits() === "imperial") return `${Math.round(kgToLb(load))} lb`;
        return `${load} kg`;
    }
    return String(load ?? "");
}

function displayEntered(entry) {
    if (!entry || entry.weightKg == null || entry.weightKg === "") return "";
    const units = getUnits();
    if (entry.unit === units && entry.entered != null && entry.entered !== "") return entry.entered;
    const shown = units === "imperial" ? kgToLb(entry.weightKg) : entry.weightKg;
    return String(round1(shown));
}

function readProfile() {
    const profile = readJSON(PROFILE_KEY, null);
    if (!profile || typeof profile !== "object") return null;
    if (![profile.bench1RM, profile.squat1RM, profile.dead1RM].every((n) => Number.isFinite(Number(n)))) return null;
    return profile;
}

function toKg(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return null;
    return getUnits() === "imperial" ? lbToKg(n) : n;
}

function fromKg(kg) {
    if (!Number.isFinite(Number(kg))) return "";
    return String(round1(getUnits() === "imperial" ? kgToLb(kg) : kg));
}

function saveProfileFromForm() {
    const error = document.getElementById("strengthError");
    const numbers = ["bench3rm", "squat3rm", "dead3rm"].map((id) => toKg(document.getElementById(id).value));
    if (numbers.some((n) => n == null || n > 500)) {
        error.hidden = false;
        error.textContent = getUnits() === "imperial"
            ? "Enter each 3RM in pounds, up to about 1,100 lb."
            : "Enter each 3RM in kilograms, between 1 and 500.";
        return null;
    }
    const [bench, squat, dead] = numbers;
    const profile = {
        bench3RM: bench,
        squat3RM: squat,
        dead3RM: dead,
        bench1RM: epley1RM(bench, 3),
        squat1RM: epley1RM(squat, 3),
        dead1RM: epley1RM(dead, 3),
        sex: document.getElementById("sex").value,
        split: document.getElementById("split").value
    };
    if (!writeJSON(PROFILE_KEY, profile)) {
        error.hidden = false;
        error.textContent = "Could not save the strength profile in this browser.";
        return null;
    }
    error.hidden = true;
    return profile;
}

function paintProfile(profile) {
    const box = document.getElementById("strengthSummary");
    if (!profile) {
        box.hidden = true;
        box.textContent = "";
        return;
    }
    const unit = weightLabel();
    const show = (kg) => getUnits() === "imperial" ? `${Math.round(kgToLb(kg))} ${unit}` : `${Math.round(kg)} ${unit}`;
    box.hidden = false;
    box.textContent = `Estimated 1RM · bench ${show(profile.bench1RM)}, squat ${show(profile.squat1RM)}, deadlift ${show(profile.dead1RM)}.`;
}

function logMap() {
    const data = readJSON(LOG_KEY, {});
    return data && typeof data === "object" ? data : {};
}

function renderWorkout(profile) {
    const sex = document.getElementById("sex").value;
    const split = document.getElementById("split").value;
    const screen = document.getElementById("workoutScreen");
    const sections = generateWorkout(split, sex, profile);
    const logs = logMap();
    const jumps = sections.map((section) => `<a class="chip" href="#section-${esc(section.id)}">${esc(section.title)}</a>`).join("");
    const html = sections.map((section) => `
        <section class="card" id="section-${esc(section.id)}">
            <h2>${esc(section.title)}</h2>
            ${section.exercises.map((ex) => {
                const entry = logs[ex.name] || {};
                const difficulty = entry.difficulty || "medium";
                return `
                    <article class="lift" data-exercise="${esc(ex.name)}">
                        <h3>${esc(ex.name)}</h3>
                        <p><strong>Load:</strong> ${esc(formatLoad(ex.load))}</p>
                        <p><strong>Prescription:</strong> ${esc(ex.sets)} sets × ${esc(ex.reps)} reps</p>
                        <label class="field"><span>Weight used (${esc(weightLabel())})</span>
                            <input type="text" data-field="weight" inputmode="decimal" min="0" step="0.5" value="${esc(displayEntered(entry))}">
                        </label>
                        <label class="field"><span>Reps completed</span>
                            <input type="text" data-field="reps" inputmode="numeric" min="0" step="1" value="${esc(entry.reps || "")}">
                        </label>
                        <label class="field"><span>Difficulty</span>
                            <select data-field="difficulty">
                                ${["easy", "medium", "hard", "impossible"].map((option) => `<option value="${option}"${option === difficulty ? " selected" : ""}>${option}</option>`).join("")}
                            </select>
                        </label>
                        <p class="save-state" aria-live="polite"></p>
                    </article>
                `;
            }).join("")}
        </section>
    `).join("");
    screen.innerHTML = `<div class="jump-row">${jumps}</div>${html}`;
    screen.querySelectorAll(".lift").forEach((card) => {
        const save = () => persistExercise(card);
        card.querySelectorAll("input, select").forEach((input) => {
            input.addEventListener("change", save);
            input.addEventListener("input", save);
        });
    });
}

function persistExercise(card) {
    const name = card.dataset.exercise;
    const units = getUnits();
    const weightInput = card.querySelector("[data-field=weight]");
    const repsInput = card.querySelector("[data-field=reps]");
    const difficulty = card.querySelector("[data-field=difficulty]").value;
    const entered = weightInput.value.trim();
    let weightKg = null;
    if (entered !== "") {
        const n = Number(entered);
        if (Number.isFinite(n) && n >= 0) weightKg = units === "imperial" ? lbToKg(n) : n;
    }
    const logs = logMap();
    const empty = entered === "" && repsInput.value.trim() === "" && difficulty === "medium";
    if (empty) delete logs[name];
    else {
        logs[name] = {
            weightKg,
            entered,
            unit: units,
            reps: repsInput.value.trim(),
            difficulty
        };
    }
    const status = card.querySelector(".save-state");
    if (!writeJSON(LOG_KEY, logs)) {
        status.textContent = "Could not save in this browser.";
        return;
    }
    status.textContent = "Saved on this device.";
}

function bindDoms() {
    const saved = readJSON(DOMS_KEY, null);
    const input = document.getElementById("domsRating");
    const out = document.getElementById("domsStatus");
    if (saved && Number.isFinite(Number(saved.rating))) {
        input.value = String(saved.rating);
        out.textContent = `Last check-in ${saved.date}: ${saved.rating} / 5.`;
    }
    document.getElementById("domsForm").addEventListener("submit", (event) => {
        event.preventDefault();
        const rating = Number(input.value);
        const now = new Date();
        const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
        if (!writeJSON(DOMS_KEY, { date, rating })) {
            out.textContent = "Could not save in this browser.";
            return;
        }
        out.textContent = `Saved for ${date}: ${rating} / 5.`;
    });
}

function fillForm(profile) {
    const sex = document.getElementById("sex");
    const split = document.getElementById("split");
    if (profile) {
        sex.value = profile.sex === "female" ? "female" : "male";
        if (profile.split) split.value = profile.split;
        document.getElementById("bench3rm").value = fromKg(profile.bench3RM);
        document.getElementById("squat3rm").value = fromKg(profile.squat3RM);
        document.getElementById("dead3rm").value = fromKg(profile.dead3RM);
        return;
    }
    const preferred = preferredSex();
    if (preferred) sex.value = preferred;
}

function start() {
    const sex = document.getElementById("sex").value;
    if (sex !== "male" && sex !== "female") return;
    rememberSex(sex);
    const profile = saveProfileFromForm();
    if (!profile) return;
    paintProfile(profile);
    renderWorkout(profile);
}

function init() {
    const form = document.getElementById("trackerForm");
    if (!form) return;
    const paintUnits = () => {
        const unit = weightLabel();
        document.querySelectorAll("[data-rm-label]").forEach((el) => {
            el.textContent = `${el.dataset.rmLabel} 3RM (${unit})`;
        });
    };
    mountUnitToggle(document.getElementById("unitSlot"), () => {
        const next = getUnits();
        const previous = next === "imperial" ? "metric" : "imperial";
        ["bench3rm", "squat3rm", "dead3rm"].forEach((id) => {
            const input = document.getElementById(id);
            const amount = Number(input.value);
            if (input.value.trim() === "" || !Number.isFinite(amount)) return;
            const kg = previous === "imperial" ? lbToKg(amount) : amount;
            input.value = String(round1(next === "imperial" ? kgToLb(kg) : kg));
        });
        paintUnits();
        const profile = readProfile();
        paintProfile(profile);
        if (profile && document.getElementById("workoutScreen").childElementCount) renderWorkout(profile);
    });
    paintUnits();
    const profile = readProfile();
    fillForm(profile);
    paintProfile(profile);
    form.addEventListener("submit", (event) => {
        event.preventDefault();
        start();
    });
    document.getElementById("strengthForm").addEventListener("submit", (event) => {
        event.preventDefault();
        const saved = saveProfileFromForm();
        if (saved) paintProfile(saved);
    });
    bindDoms();
    if (profile) renderWorkout(profile);
}

init();
