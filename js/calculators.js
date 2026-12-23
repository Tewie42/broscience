import { esc } from "./html.js";
import { ACTIVITY_LEVELS, computePlan, rememberFormSex } from "./nutrition.js";
import {
    cmToInches,
    getUnits,
    inchesToCm,
    kgToLb,
    lbToKg,
    mountUnitToggle,
    preferredSex,
    round1,
    setPref
} from "./units.js";
import { readJSON, writeJSON } from "./store.js";
import { hydrateCalcForm } from "./intake.js";

const FORM_KEY = "broscience.calcForm";

function blankForm() {
    return {
        sex: "",
        age: "",
        heightCm: "",
        heightFt: "",
        heightIn: "",
        weight: "",
        goal: "",
        activity: ""
    };
}

function loadForm() {
    const saved = readJSON(FORM_KEY, null);
    const form = hydrateCalcForm({ ...blankForm(), ...(saved || {}) });
    if (!form.sex) form.sex = preferredSex();
    return form;
}

function field(label, control) {
    return `<label class="field"><span>${label}</span>${control}</label>`;
}

function renderForm(root, mode) {
    const form = loadForm();
    const units = getUnits();
    const sexOptions = ["", "male", "female"].map((value) => {
        const label = value === "" ? "Select" : value === "male" ? "Male" : "Female";
        return `<option value="${value}"${form.sex === value ? " selected" : ""}>${label}</option>`;
    }).join("");
    const activityOptions = [`<option value="">Select activity</option>`].concat(
        ACTIVITY_LEVELS.map((level) => `<option value="${esc(level.id)}"${form.activity === level.id ? " selected" : ""}>${esc(level.label)} (${level.factor})</option>`)
    ).join("");
    const height = units === "imperial"
        ? `<div class="split-fields">
            ${field("Feet", `<input id="heightFt" type="text" inputmode="numeric" min="0" step="1" value="${esc(form.heightFt)}">`)}
            ${field("Inches", `<input id="heightIn" type="text" inputmode="decimal" min="0" step="0.1" value="${esc(form.heightIn)}">`)}
           </div>`
        : field("Height (cm)", `<input id="heightCm" type="text" inputmode="decimal" min="0" step="0.1" value="${esc(form.heightCm)}">`);
    const weightUnit = units === "imperial" ? "lb" : "kg";

    root.innerHTML = `
        <form class="card" id="calcForm">
            <div id="unitSlot"></div>
            ${field("Sex", `<select id="sex">${sexOptions}</select>`)}
            ${field("Age", `<input id="age" type="text" inputmode="numeric" min="0" step="1" value="${esc(form.age)}">`)}
            ${height}
            ${field(`Weight (${weightUnit})`, `<input id="weight" type="text" inputmode="decimal" min="0" step="0.1" value="${esc(form.weight)}">`)}
            ${field(`Goal weight (${weightUnit})`, `<input id="goal" type="text" inputmode="decimal" min="0" step="0.1" value="${esc(form.goal)}">`)}
            ${field("Activity", `<select id="activity">${activityOptions}</select>`)}
            <button class="primary" type="submit">${mode === "macro" ? "Calculate macros" : "Calculate calories"}</button>
            <p class="error" id="calcError" hidden></p>
            <div class="result" id="calcResult" hidden></div>
        </form>
        <div class="table-wrap">
            <table class="activity-table">
                <thead>
                    <tr><th>Level</th><th>Factor</th><th>Description</th></tr>
                </thead>
                <tbody>
                    ${ACTIVITY_LEVELS.map((level) => `<tr><td data-label="Level">${esc(level.label)}</td><td data-label="Factor">${level.factor}</td><td data-label="Description">${esc(level.description)}</td></tr>`).join("")}
                </tbody>
            </table>
        </div>
    `;
}

function readInputs() {
    const value = (id) => {
        const el = document.getElementById(id);
        return el ? el.value.trim() : "";
    };
    return {
        sex: value("sex"),
        age: value("age"),
        heightCm: value("heightCm"),
        heightFt: value("heightFt"),
        heightIn: value("heightIn"),
        weight: value("weight"),
        goal: value("goal"),
        activity: value("activity"),
        units: getUnits()
    };
}

function convertStored(form, from, to) {
    if (from === to) return form;
    const next = { ...form };
    const weight = Number(form.weight);
    const goal = Number(form.goal);
    if (form.weight !== "" && Number.isFinite(weight)) {
        next.weight = String(round1(to === "imperial" ? kgToLb(from === "imperial" ? lbToKg(weight) : weight) : (from === "imperial" ? lbToKg(weight) : weight)));
    }
    if (form.goal !== "" && Number.isFinite(goal)) {
        next.goal = String(round1(to === "imperial" ? kgToLb(from === "imperial" ? lbToKg(goal) : goal) : (from === "imperial" ? lbToKg(goal) : goal)));
    }
    if (from === "metric") {
        const cm = Number(form.heightCm);
        if (form.heightCm !== "" && Number.isFinite(cm)) {
            let inches = Math.round(cmToInches(cm));
            let feet = Math.floor(inches / 12);
            inches -= feet * 12;
            if (inches === 12) {
                feet += 1;
                inches = 0;
            }
            next.heightFt = String(feet);
            next.heightIn = String(inches);
        }
    } else {
        const feet = Number(form.heightFt || 0);
        const inches = Number(form.heightIn || 0);
        if (form.heightFt !== "" || form.heightIn !== "") {
            next.heightCm = String(round1(inchesToCm((feet * 12) + inches)));
        }
    }
    return next;
}

function showResult(mode, plan) {
    const error = document.getElementById("calcError");
    const box = document.getElementById("calcResult");
    if (plan.error) {
        error.hidden = false;
        error.textContent = plan.error;
        box.hidden = true;
        box.innerHTML = "";
        return;
    }
    error.hidden = true;
    const direction = plan.direction === "lose"
        ? "About 400 kcal under maintenance."
        : plan.direction === "gain"
            ? "About 300 kcal over maintenance."
            : "Goal weight matches current weight, so this is maintenance.";
    const weeks = plan.weeks == null ? "N/A" : `${plan.weeks.toFixed(1)} weeks`;
    let html = `
        <h3>Your results</h3>
        <p>Mifflin–St Jeor from ${round1(plan.kg)} kg, ${round1(plan.cm)} cm, age ${plan.age}.</p>
        <p><strong>BMR:</strong> ${Math.round(plan.bmr)} kcal</p>
        <p><strong>TDEE (${esc(plan.activity.label)} × ${plan.activity.factor}):</strong> ${Math.round(plan.tdee)} kcal</p>
        <p><strong>Calorie target:</strong> ${Math.round(plan.target)} kcal. ${esc(direction)}</p>
    `;
    if (mode === "macro") {
        html += `
            <p><strong>Protein:</strong> ${Math.round(plan.protein)} g</p>
            <p><strong>Fat:</strong> ${Math.round(plan.fat)} g</p>
            <p><strong>Carbs:</strong> ${Math.round(plan.carbs)} g</p>
            <p><strong>Estimated time to goal:</strong> ${esc(weeks)}</p>
        `;
        if (plan.carbsClamped) {
            html += `<p>Protein and fat already fill the calorie target, so carbs are shown as 0.</p>`;
        }
    }
    box.hidden = false;
    box.innerHTML = html;
}

function init() {
    const root = document.getElementById("calculator");
    if (!root) return;
    const mode = root.dataset.mode === "macro" ? "macro" : "calorie";

    const draw = () => {
        renderForm(root, mode);
        mountUnitToggle(document.getElementById("unitSlot"), (next) => {
            const current = readInputs();
            const previous = next === "imperial" ? "metric" : "imperial";
            writeJSON(FORM_KEY, convertStored(current, previous, next));
            setPref({ units: next });
            draw();
        });
        document.getElementById("calcForm").addEventListener("submit", (event) => {
            event.preventDefault();
            const input = readInputs();
            writeJSON(FORM_KEY, input);
            rememberFormSex(input.sex);
            showResult(mode, computePlan(input));
        });
    };

    draw();
}

init();
