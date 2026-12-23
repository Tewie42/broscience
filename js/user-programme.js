import { getUnits, lbToKg, weightLabel } from "./units.js";
import { readJSON, writeJSON } from "./store.js";
import { pushProgrammeSession } from "./programme-sync.js";
import { isBrodetteProgrammeName, isFeaturedBuiltinName, isHotelProgrammeName, loadTrainingProgramme, sameProgrammeName } from "./programme-data.js";

const LOG_KEY = "broscience.programme.logs.v1";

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
    if (!data.exercises) data.exercises = {};
    return data;
}

export async function renderUserProgramme(root) {
    const training = await loadTrainingProgramme();
    if (!training) return false;
    const programme = training.programme;
    // Seeded/active Tewie's program stores days in Supabase; cutPlan, food, and
    // athlete metadata live in data/programme.json. Use the full template view.
    if (sameProgrammeName(programme.name, "Tewie's program")) return false;
    const date = today();
    const store = loadStore();
    let dayId = programme.days[0]?.id || "";

    const paint = () => {
        const day = programme.days.find((item) => item.id === dayId) || programme.days[0];
        root.replaceChildren();
        const title = document.createElement("h1");
        title.textContent = programme.name;
        const note = document.createElement("p");
        note.textContent = training.source === "shared"
            ? `${programme.description || "Shared programme."} Log sets on this phone, or copy it from the library to make it yours.`
            : (programme.description || "Your active programme.");
        const days = document.createElement("div");
        days.className = "tool-row";
        programme.days.forEach((item) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "chip";
            button.textContent = item.name;
            button.setAttribute("aria-pressed", item.id === day?.id ? "true" : "false");
            button.addEventListener("click", () => {
                dayId = item.id;
                paint();
            });
            days.append(button);
        });
        root.append(title, note, days);
        if (isFeaturedBuiltinName(programme.name)) {
            const credit = document.createElement("p");
            credit.className = "fine";
            const fallbackCredit = isBrodetteProgrammeName(programme.name) ? "Brodette / Coach" : "Tewie / Coach";
            credit.textContent = `By ${programme.credit || programme.author || fallbackCredit}`;
            root.append(credit);
            if (programme.intensityRules) {
                const intensity = document.createElement("p");
                intensity.textContent = programme.intensityRules;
                root.append(intensity);
            }
            if (programme.warmUp) {
                const warm = document.createElement("section");
                warm.className = "card";
                const warmTitle = document.createElement("h2");
                warmTitle.textContent = `Warm-up · ${programme.warmUp.durationMin || 4} min`;
                warm.append(warmTitle);
                const list = document.createElement("ul");
                (programme.warmUp.exercises || []).forEach((exercise) => {
                    const item = document.createElement("li");
                    item.textContent = `${exercise.name} · ${exercise.reps}${exercise.notes ? `. ${exercise.notes}` : ""}`;
                    list.append(item);
                });
                warm.append(list);
                root.append(warm);
            }
        }
        if (!day) {
            const empty = document.createElement("p");
            empty.textContent = "This programme has no days yet.";
            root.append(empty);
            return;
        }
        day.exercises.forEach((exercise) => {
            const card = document.createElement("article");
            card.className = "card";
            const heading = document.createElement("h2");
            heading.textContent = exercise.name;
            card.append(heading);
            if (exercise.notes) {
                const notes = document.createElement("p");
                notes.className = "fine";
                notes.textContent = exercise.notes;
                card.append(notes);
            }
            if (exercise.rest || exercise.rpe) {
                const meta = document.createElement("p");
                meta.className = "fine";
                meta.textContent = [exercise.rpe ? `RPE ${exercise.rpe}` : "", exercise.rest ? `Rest ${exercise.rest}` : ""].filter(Boolean).join(" · ");
                card.append(meta);
            }
            if ((exercise.swaps || []).length) {
                const swaps = document.createElement("p");
                swaps.className = "fine";
                swaps.textContent = `Swap: ${exercise.swaps.join("; ")}`;
                card.append(swaps);
            }
            const key = logKey(programme.id, exercise.id);
            const current = (store.exercises[key] || []).find((item) => item.date === date && item.week === 1);
            const count = Math.min(20, Math.max(1, Number(exercise.sets) || 1));
            for (let index = 0; index < count; index += 1) {
                const row = document.createElement("div");
                row.className = "set-row";
                const label = document.createElement("span");
                label.textContent = `Set ${index + 1}`;
                const weight = document.createElement("input");
                weight.type = "text";
                weight.inputMode = "decimal";
                weight.autocomplete = "off";
                weight.setAttribute("aria-label", `${exercise.name} set ${index + 1} weight`);
                weight.value = current?.sets?.[index]?.entered || "";
                const unit = document.createElement("span");
                unit.textContent = weightLabel();
                const reps = document.createElement("input");
                reps.type = "text";
                reps.inputMode = "numeric";
                reps.autocomplete = "off";
                reps.setAttribute("aria-label", `${exercise.name} set ${index + 1} reps`);
                reps.value = current?.sets?.[index]?.reps || "";
                const repsLabel = document.createElement("span");
                repsLabel.textContent = "reps";
                const save = () => {
                    const sets = [];
                    card.querySelectorAll(".set-row").forEach((line, setIndex) => {
                        const inputs = line.querySelectorAll("input");
                        const entered = inputs[0].value.trim();
                        const amount = Number(entered);
                        const units = getUnits();
                        sets[setIndex] = {
                            entered,
                            unit: units,
                            kg: entered === "" || !Number.isFinite(amount) ? null : (units === "imperial" ? lbToKg(amount) : amount),
                            reps: inputs[1].value.trim()
                        };
                    });
                    const fresh = loadStore();
                    const list = fresh.exercises[key] || [];
                    const entry = { date, week: 1, sets };
                    const existing = list.findIndex((item) => item.date === date && item.week === 1);
                    if (existing === -1) list.push(entry);
                    else list[existing] = entry;
                    fresh.exercises[key] = list;
                    writeJSON(LOG_KEY, fresh);
                    Object.assign(store, fresh);
                    pushProgrammeSession(key, entry);
                };
                weight.addEventListener("input", save);
                reps.addEventListener("input", save);
                row.append(label, weight, unit, reps, repsLabel);
                card.append(row);
            }
            const target = document.createElement("p");
            target.className = "fine";
            target.textContent = exercise.reps ? `Plan: ${exercise.sets} × ${exercise.reps}` : "";
            card.append(target);
            root.append(card);
        });
        if (isHotelProgrammeName(programme.name) && (programme.dailyTravelHabits || []).length) {
            const habits = document.createElement("section");
            habits.className = "card";
            const habitsTitle = document.createElement("h2");
            habitsTitle.textContent = "Daily travel habits";
            habits.append(habitsTitle);
            const list = document.createElement("ul");
            programme.dailyTravelHabits.forEach((habit) => {
                const item = document.createElement("li");
                item.textContent = habit;
                list.append(item);
            });
            habits.append(list);
            root.append(habits);
        }
        if (isBrodetteProgrammeName(programme.name) && programme.nutritionAndRecovery) {
            const food = programme.nutritionAndRecovery;
            const nutrition = document.createElement("section");
            nutrition.className = "card";
            const nutritionTitle = document.createElement("h2");
            nutritionTitle.textContent = "Nutrition and recovery";
            nutrition.append(nutritionTitle);
            [
                food.caloriesKcal,
                food.proteinG,
                food.stepsPerDay ? `${food.stepsPerDay} steps/day` : "",
                food.hydration,
                food.healthGuardrail ? `Health guardrail: ${food.healthGuardrail}` : ""
            ].filter(Boolean).forEach((line) => {
                const text = document.createElement("p");
                text.textContent = line;
                nutrition.append(text);
            });
            root.append(nutrition);
        }
        const library = document.createElement("p");
        const libraryLink = document.createElement("a");
        libraryLink.href = "library.html";
        libraryLink.textContent = "Programme library";
        library.append(libraryLink);
        root.append(library);
    };

    paint();
    return true;
}
