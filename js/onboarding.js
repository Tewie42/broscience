import { copyAndActivateProgramme } from "./programme-data.js";
import { getSupabase, isCommunityConfigured } from "./supabase-client.js";
import {
    EQUIPMENT,
    GOALS,
    applyIntakeToCalculators,
    checkinDue,
    currentIntakeUser,
    displayHeight,
    displayMass,
    isIntakeDemo,
    loadCheckins,
    loadIntake,
    localISODate,
    parseHeightToCm,
    parseWeightToKg,
    progressSummary,
    recommendProgrammes,
    saveCheckin,
    saveIntake,
    validateIntake
} from "./intake.js";
import { getUnits, mountUnitToggle, weightLabel } from "./units.js";

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
}

function chip(label, pressed) {
    const node = el("button", "chip", label);
    node.type = "button";
    node.setAttribute("aria-pressed", pressed ? "true" : "false");
    return node;
}

function field(label, control) {
    const wrap = el("label", "field");
    wrap.append(el("span", "", label), control);
    return wrap;
}

function textInput(value, mode) {
    const node = document.createElement("input");
    node.type = "text";
    node.inputMode = mode || "decimal";
    node.value = value == null ? "" : String(value);
    node.autocomplete = "off";
    return node;
}

function showTab(name) {
    const next = name === "checkin" ? "checkin" : "intake";
    document.querySelectorAll("[data-tab]").forEach((btn) => {
        btn.setAttribute("aria-pressed", btn.dataset.tab === next ? "true" : "false");
    });
    document.querySelectorAll("[data-panel]").forEach((panel) => {
        panel.hidden = panel.dataset.panel !== next;
    });
    const url = new URL(location.href);
    if (next === "checkin") url.hash = "checkin";
    else url.hash = "";
    history.replaceState(null, "", url);
}

function currentTab() {
    return location.hash === "#checkin" ? "checkin" : "intake";
}

function redraw(state) {
    const root = document.getElementById("onboardingApp");
    if (root) paint(root, state);
}

async function requireUser(root) {
    if (isIntakeDemo()) return { id: "demo-user", demo: true };
    if (!isCommunityConfigured()) {
        const user = await currentIntakeUser();
        if (user) return user;
    }
    const user = await currentIntakeUser();
    if (user) return user;
    root.replaceChildren();
    root.append(el("p", "panel", "Log in to save your questionnaire and weekly check-ins."));
    const link = document.createElement("a");
    link.href = "login.html";
    link.textContent = "Log in";
    const p = document.createElement("p");
    p.append(link);
    root.append(p);
    return null;
}

function paintChips(wrap, value, onPick) {
    wrap.querySelectorAll("[data-value]").forEach((btn) => {
        btn.setAttribute("aria-pressed", btn.dataset.value === String(value) ? "true" : "false");
    });
    wrap.onclick = (event) => {
        const btn = event.target.closest("[data-value]");
        if (!btn) return;
        onPick(btn.dataset.value);
        wrap.querySelectorAll("[data-value]").forEach((node) => {
            node.setAttribute("aria-pressed", node === btn ? "true" : "false");
        });
    };
}

function renderIntake(root, state) {
    const units = getUnits();
    const intake = state.intake;
    const height = displayHeight(intake.heightCm, units);
    const card = el("form", "card intake-card");
    card.id = "intakeForm";

    const unitSlot = el("div");
    unitSlot.id = "intakeUnits";
    card.append(unitSlot);

    const weight = textInput(displayMass(intake.currentWeightKg, units));
    const age = textInput(intake.age == null ? "" : intake.age, "numeric");
    const heightCm = textInput(height.cm);
    const heightFt = textInput(height.feet, "numeric");
    const heightIn = textInput(height.inches);
    const daysWrap = el("div", "chip-row");
    daysWrap.setAttribute("role", "group");
    daysWrap.setAttribute("aria-label", "Training days per week");
    for (let day = 1; day <= 7; day += 1) {
        const btn = chip(String(day), intake.trainingDays === day);
        btn.dataset.value = String(day);
        daysWrap.append(btn);
    }
    const divisionWrap = el("div", "chip-row");
    divisionWrap.setAttribute("role", "group");
    divisionWrap.setAttribute("aria-label", "Training division");
    [["bro", "Bro"], ["brodette", "Brodette"]].forEach(([value, label]) => {
        const btn = chip(label, intake.division === value);
        btn.dataset.value = value;
        divisionWrap.append(btn);
    });
    const gearWrap = el("div", "chip-row");
    gearWrap.setAttribute("role", "group");
    gearWrap.setAttribute("aria-label", "Equipment access");
    EQUIPMENT.forEach((item) => {
        const btn = chip(item.label, intake.equipment === item.id);
        btn.dataset.value = item.id;
        gearWrap.append(btn);
    });
    const injuries = document.createElement("textarea");
    injuries.maxLength = 200;
    injuries.rows = 3;
    injuries.value = intake.injuries || "";
    injuries.placeholder = "Optional. Knees, shoulders, anything to work around.";

    card.append(
        el("h2", "", "Current stats"),
        field(`Current bodyweight (${weightLabel(units)})`, weight)
    );
    if (units === "imperial") {
        const split = el("div", "split-fields");
        split.append(field("Height (ft)", heightFt), field("Height (in)", heightIn));
        card.append(split);
    } else {
        card.append(field("Height (cm)", heightCm));
    }
    card.append(
        field("Age (optional)", age),
        el("p", "field-label", "Hall of Fame / training division"),
        divisionWrap,
        el("p", "field-label", "Training days per week"),
        daysWrap,
        el("p", "field-label", "Equipment access"),
        gearWrap,
        field("Injuries or limitations (optional)", injuries)
    );

    const goalWrap = el("div", "chip-row");
    goalWrap.setAttribute("role", "group");
    goalWrap.setAttribute("aria-label", "Primary goal");
    GOALS.forEach((item) => {
        const btn = chip(item.label, intake.primaryGoal === item.id);
        btn.dataset.value = item.id;
        goalWrap.append(btn);
    });
    const goalWeight = textInput(displayMass(intake.goalWeightKg, units));
    const targetDate = document.createElement("input");
    targetDate.type = "date";
    targetDate.value = intake.targetDate || "";

    card.append(
        el("h2", "", "Goal stats"),
        el("p", "field-label", "Primary goal"),
        goalWrap,
        field(`Goal bodyweight (${weightLabel(units)})`, goalWeight),
        field("Target date (optional)", targetDate)
    );

    const error = el("p", "error");
    error.hidden = true;
    const status = el("p", "save-state");
    status.hidden = true;
    const save = el("button", "primary", intake.completedAt ? "Save questionnaire" : "Save and see a programme match");
    save.type = "submit";
    const skip = el("button", "chip skip-btn", "Skip for now");
    skip.type = "button";
    card.append(save, skip, error, status);

    let division = intake.division;
    let days = intake.trainingDays;
    let equipment = intake.equipment;
    let goal = intake.primaryGoal;
    paintChips(divisionWrap, division, (value) => { division = value; });
    paintChips(daysWrap, days, (value) => { days = Number(value); });
    paintChips(gearWrap, equipment, (value) => { equipment = value; });
    paintChips(goalWrap, goal, (value) => { goal = value; });

    const readForm = () => ({
        currentWeightKg: parseWeightToKg(weight.value, units),
        heightCm: parseHeightToCm({ cm: heightCm.value, feet: heightFt.value, inches: heightIn.value }, units),
        age: age.value.trim() === "" ? null : Number(age.value),
        division,
        trainingDays: days,
        equipment,
        injuries: injuries.value.trim(),
        primaryGoal: goal,
        goalWeightKg: parseWeightToKg(goalWeight.value, units),
        targetDate: targetDate.value
    });

    card.addEventListener("submit", async (event) => {
        event.preventDefault();
        error.hidden = true;
        const next = readForm();
        const problem = validateIntake(next);
        if (problem) {
            error.hidden = false;
            error.textContent = problem;
            return;
        }
        save.disabled = true;
        try {
            const saved = await saveIntake(next, { complete: true });
            state.intake = saved.intake;
            applyIntakeToCalculators(saved.intake);
            status.hidden = false;
            status.textContent = saved.remote
                ? "Saved. Calculators now use these stats."
                : "Saved on this phone. Calculators now use these stats.";
            await paintRecommend(root, state);
        } catch (err) {
            error.hidden = false;
            error.textContent = err.message || "Could not save that questionnaire.";
        }
        save.disabled = false;
    });

    skip.addEventListener("click", async () => {
        skip.disabled = true;
        await saveIntake(readForm(), { skip: true });
        window.location.href = "profile.html";
    });

    root.append(card);
    mountUnitToggle(unitSlot, () => {
        const draft = readForm();
        state.intake = { ...state.intake, ...draft };
        redraw(state);
    });
}

async function paintRecommend(root, state) {
    const existing = root.querySelector("[data-recommend]");
    if (existing) existing.remove();
    const box = el("section", "card recommend-card");
    box.dataset.recommend = "1";
    box.append(el("h2", "", "Programme match"));
    const rec = await recommendProgrammes(state.intake);
    if (!rec.best) {
        box.append(el("p", "", "No library programme is available yet. You can still open the library."));
        root.append(box);
        return;
    }
    const title = el("p", "match-name", rec.best.name);
    const why = el("p", "fine", rec.best.description || "Best match from the programme library.");
    const copy = el("button", "primary", "Copy and make this my active programme");
    copy.type = "button";
    const status = el("p", "save-state");
    status.hidden = true;
    copy.addEventListener("click", async () => {
        copy.disabled = true;
        const result = await copyAndActivateProgramme(rec.best.id);
        if (result.needsLogin) {
            window.location.href = "login.html";
            return;
        }
        status.hidden = false;
        status.textContent = result.programme
            ? `${result.programme.name} is now your active programme.`
            : "Could not copy that programme.";
        copy.disabled = false;
    });
    box.append(title, why, copy, status);
    if (rec.others.length) {
        const more = el("p", "fine", "Other close matches:");
        box.append(more);
        rec.others.forEach((item) => {
            const line = document.createElement("p");
            const link = document.createElement("a");
            link.href = `library.html?id=${encodeURIComponent(item.id)}`;
            link.textContent = item.name;
            line.append(link);
            box.append(line);
        });
    }
    const calc = document.createElement("p");
    const calcLink = document.createElement("a");
    calcLink.href = "calorie.html";
    calcLink.textContent = "Open the calorie calculator with these stats";
    calc.append(calcLink);
    box.append(calc);
    root.append(box);
}

function scaleChips(label, value, onPick) {
    const wrap = el("div", "chip-row");
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", label);
    for (let n = 1; n <= 5; n += 1) {
        const btn = chip(String(n), Number(value) === n);
        btn.dataset.value = String(n);
        wrap.append(btn);
    }
    paintChips(wrap, value, onPick);
    return wrap;
}

function renderCheckin(root, state) {
    const units = getUnits();
    const due = checkinDue(state.intake, state.checkins);
    if (due) {
        root.append(el("p", "panel", "It has been a week or more since your last check-in. Log this week when you can."));
    }
    const summary = progressSummary(state.intake, state.checkins);
    const progress = el("section", "card progress-card");
    progress.append(el("h2", "", "Progress"));
    const grid = el("div", "progress-grid");
    [
        ["Starting", summary.start],
        ["Current", summary.current],
        ["Goal", summary.goal],
        ["Since last check-in", summary.delta],
        ["Remaining to goal", summary.remaining]
    ].forEach(([label, value]) => {
        const cell = el("div", "progress-cell");
        cell.append(el("span", "fine", label), el("strong", "calc-readout", value));
        grid.append(cell);
    });
    progress.append(grid);
    root.append(progress);

    const form = el("form", "card checkin-card");
    const unitSlot = el("div");
    form.append(el("h2", "", "Weekly check-in"), unitSlot);
    const date = document.createElement("input");
    date.type = "date";
    date.value = localISODate();
    date.max = localISODate();
    const weight = textInput(displayMass(state.intake.currentWeightKg, units));
    const waist = textInput("");
    const notes = document.createElement("textarea");
    notes.maxLength = 300;
    notes.rows = 3;
    notes.placeholder = "Optional notes";
    let adherence = "";
    let energy = "";
    form.append(
        field("Check-in date", date),
        field(`Current bodyweight (${weightLabel(units)})`, weight),
        field(`Waist (${units === "imperial" ? "in" : "cm"}, optional)`, waist),
        el("p", "field-label", "Adherence (optional, 1–5)"),
        scaleChips("Adherence", adherence, (value) => { adherence = value; }),
        el("p", "field-label", "Energy (optional, 1–5)"),
        scaleChips("Energy", energy, (value) => { energy = value; }),
        field("Notes (optional)", notes)
    );
    const error = el("p", "error");
    error.hidden = true;
    const status = el("p", "save-state");
    status.hidden = true;
    const save = el("button", "primary", "Save check-in");
    save.type = "submit";
    form.append(save, error, status);
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        error.hidden = true;
        const kg = parseWeightToKg(weight.value, units);
        if (kg == null || kg < 30 || kg > 300) {
            error.hidden = false;
            error.textContent = "Enter a current bodyweight between 30 and 300 kg (about 66 to 660 lb).";
            return;
        }
        let waistCm = null;
        if (waist.value.trim()) {
            const raw = Number(waist.value);
            waistCm = units === "imperial" ? raw * 2.54 : raw;
        }
        save.disabled = true;
        try {
            await saveCheckin({
                date: date.value || localISODate(),
                weightKg: kg,
                waistCm,
                adherence: adherence || null,
                energy: energy || null,
                notes: notes.value.trim()
            });
            const freshIntake = await loadIntake();
            const freshChecks = await loadCheckins();
            state.intake = freshIntake.intake;
            state.checkins = freshChecks.checkins;
            redraw(state);
        } catch (err) {
            error.hidden = false;
            error.textContent = err.message || "Could not save that check-in.";
            save.disabled = false;
        }
    });
    root.append(form);
    mountUnitToggle(unitSlot, () => redraw(state));

    const history = el("section", "card history-card");
    history.append(el("h2", "", "Recent check-ins"));
    if (!state.checkins.length) {
        history.append(el("p", "fine", "No check-ins yet. Log this week to start the list."));
    } else {
        const list = document.createElement("ul");
        list.className = "checkin-history";
        state.checkins.slice(0, 12).forEach((item) => {
            const row = document.createElement("li");
            const bits = [
                item.date,
                `${displayMass(item.weightKg, units)} ${weightLabel(units)}`
            ];
            if (item.waistCm != null) {
                const waistShow = units === "imperial" ? (item.waistCm / 2.54) : item.waistCm;
                bits.push(`waist ${Math.round(waistShow * 10) / 10} ${units === "imperial" ? "in" : "cm"}`);
            }
            if (item.adherence) bits.push(`adherence ${item.adherence}/5`);
            if (item.energy) bits.push(`energy ${item.energy}/5`);
            row.textContent = bits.join(" · ");
            if (item.notes) {
                const note = el("p", "fine", item.notes);
                row.append(note);
            }
            list.append(row);
        });
        history.append(list);
    }
    root.append(history);
}

function paint(root, state) {
    root.replaceChildren();
    const tabs = el("div", "chip-row tab-row");
    const intakeTab = chip("Questionnaire", currentTab() === "intake");
    intakeTab.dataset.tab = "intake";
    const checkTab = chip("Weekly check-in", currentTab() === "checkin");
    checkTab.dataset.tab = "checkin";
    intakeTab.addEventListener("click", () => {
        showTab("intake");
        paint(root, state);
    });
    checkTab.addEventListener("click", () => {
        showTab("checkin");
        paint(root, state);
    });
    tabs.append(intakeTab, checkTab);
    root.append(tabs);

    const intakePanel = el("div");
    intakePanel.dataset.panel = "intake";
    intakePanel.hidden = currentTab() !== "intake";
    const checkPanel = el("div");
    checkPanel.dataset.panel = "checkin";
    checkPanel.hidden = currentTab() !== "checkin";
    root.append(intakePanel, checkPanel);

    if (state.remote === false && !isIntakeDemo()) {
        intakePanel.append(el("p", "panel", "Questionnaire tables are not on the server yet. Answers stay on this phone until that SQL is run."));
    }
    renderIntake(intakePanel, state);
    if (state.intake.completedAt) paintRecommend(intakePanel, state);
    renderCheckin(checkPanel, state);
}

async function init() {
    const root = document.getElementById("onboardingApp");
    if (!root) return;
    const user = await requireUser(root);
    if (!user) return;
    try {
        if (isCommunityConfigured() && !isIntakeDemo()) await getSupabase();
        const loaded = await loadIntake();
        const checks = await loadCheckins();
        const state = {
            intake: loaded.intake,
            checkins: checks.checkins,
            remote: loaded.remote
        };
        if (location.hash === "#checkin") showTab("checkin");
        paint(root, state);
    } catch (err) {
        root.replaceChildren(el("p", "panel", "Could not load the questionnaire. Try again in a moment."));
    }
}

init();
