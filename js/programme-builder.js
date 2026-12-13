import { esc } from "./html.js";
import {
    createProgramme,
    deleteProgramme,
    listMine,
    saveProgramme
} from "./programme-data.js";

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
}

function button(label, className = "chip") {
    const node = el("button", className, label);
    node.type = "button";
    return node;
}

function field(label, input) {
    const wrap = el("label", "field");
    wrap.append(el("span", "", label), input);
    return wrap;
}

function textInput(value) {
    const node = document.createElement("input");
    node.type = "text";
    node.value = value || "";
    return node;
}

function move(list, index, direction) {
    const next = index + direction;
    if (next < 0 || next >= list.length) return;
    const item = list[index];
    list.splice(index, 1);
    list.splice(next, 0, item);
    list.forEach((entry, position) => {
        entry.position = position;
    });
}

function paint(root, state) {
    root.replaceChildren();
    if (!state.owner) {
        root.append(el("p", "panel", "Log in to build programmes on your profile."));
        return;
    }
    if (state.comingSoon) {
        root.append(el("p", "panel", "Library coming soon. The programme tables are not on the server yet. Anything you build here stays on this phone."));
    } else if (state.phonePreview) {
        root.append(el("p", "panel", "Phone preview. These programmes stay in this browser."));
    }

    const add = button("New programme", "primary");
    add.addEventListener("click", async () => {
        add.disabled = true;
        try {
            const programme = await createProgramme();
            state.programmes.unshift(programme);
            state.editing = programme.id;
            paint(root, state);
        } catch (err) {
            root.append(el("p", "error", "Could not start a programme."));
        }
    });
    root.append(add);

    if (!state.programmes.length) {
        root.append(el("p", "", "No programmes yet. Start with one day and one lift."));
    }

    state.programmes.forEach((programme) => {
        const card = el("article", "card");
        const title = el("h2", "", programme.name);
        const meta = el("p", "fine", programme.isActive ? "Active" : "Not active");
        card.append(title, meta);
        if (state.editing === programme.id) card.append(editor(programme, state, root));
        else {
            const open = button("Edit");
            open.addEventListener("click", () => {
                state.editing = programme.id;
                paint(root, state);
            });
            card.append(open);
        }
        root.append(card);
    });
}

function editor(programme, state, root) {
    const box = el("div", "builder");
    const name = textInput(programme.name);
    name.maxLength = 80;
    name.required = true;
    const description = document.createElement("textarea");
    description.value = programme.description || "";
    description.maxLength = 500;
    const share = button(programme.shared ? "Shared" : "Private");
    share.setAttribute("aria-pressed", programme.shared ? "true" : "false");
    share.setAttribute("aria-label", "Share in the library");
    share.addEventListener("click", () => {
        programme.shared = !programme.shared;
        share.textContent = programme.shared ? "Shared" : "Private";
        share.setAttribute("aria-pressed", programme.shared ? "true" : "false");
    });
    const active = button(programme.isActive ? "Active programme" : "Make active");
    active.setAttribute("aria-pressed", programme.isActive ? "true" : "false");
    active.addEventListener("click", () => {
        state.programmes.forEach((item) => {
            item.isActive = item.id === programme.id;
        });
        programme.isActive = true;
        active.textContent = "Active programme";
        active.setAttribute("aria-pressed", "true");
    });
    box.append(field("Name", name), field("Short description", description));
    const switches = el("div", "tool-row");
    switches.append(share, active);
    box.append(switches);

    const days = el("div", "builder-days");
    const drawDays = () => {
        days.replaceChildren();
        programme.days.forEach((day, dayIndex) => {
            const block = el("section", "builder-day");
            const dayName = textInput(day.name);
            dayName.maxLength = 60;
            dayName.addEventListener("input", () => {
                day.name = dayName.value;
            });
            const dayTools = el("div", "tool-row");
            const up = button("Move day up");
            const down = button("Move day down");
            const remove = button("Delete day");
            up.disabled = dayIndex === 0;
            down.disabled = dayIndex === programme.days.length - 1;
            up.addEventListener("click", () => {
                move(programme.days, dayIndex, -1);
                drawDays();
            });
            down.addEventListener("click", () => {
                move(programme.days, dayIndex, 1);
                drawDays();
            });
            remove.addEventListener("click", () => {
                programme.days.splice(dayIndex, 1);
                programme.days.forEach((item, position) => {
                    item.position = position;
                });
                drawDays();
            });
            dayTools.append(up, down, remove);
            block.append(field("Day or session", dayName), dayTools);
            day.exercises.forEach((exercise, exerciseIndex) => {
                const row = el("div", "builder-exercise");
                const lift = textInput(exercise.name);
                lift.maxLength = 80;
                const sets = document.createElement("input");
                sets.type = "number";
                sets.min = "1";
                sets.max = "20";
                sets.value = String(exercise.sets || 3);
                const reps = textInput(exercise.reps);
                reps.maxLength = 40;
                const notes = textInput(exercise.notes);
                notes.maxLength = 300;
                lift.addEventListener("input", () => {
                    exercise.name = lift.value;
                });
                sets.addEventListener("input", () => {
                    exercise.sets = Math.min(20, Math.max(1, Number(sets.value) || 1));
                });
                reps.addEventListener("input", () => {
                    exercise.reps = reps.value;
                });
                notes.addEventListener("input", () => {
                    exercise.notes = notes.value;
                });
                const tools = el("div", "tool-row");
                const exerciseUp = button("Move up");
                const exerciseDown = button("Move down");
                const exerciseDelete = button("Delete exercise");
                exerciseUp.disabled = exerciseIndex === 0;
                exerciseDown.disabled = exerciseIndex === day.exercises.length - 1;
                exerciseUp.addEventListener("click", () => {
                    move(day.exercises, exerciseIndex, -1);
                    drawDays();
                });
                exerciseDown.addEventListener("click", () => {
                    move(day.exercises, exerciseIndex, 1);
                    drawDays();
                });
                exerciseDelete.addEventListener("click", () => {
                    day.exercises.splice(exerciseIndex, 1);
                    day.exercises.forEach((item, position) => {
                        item.position = position;
                    });
                    drawDays();
                });
                tools.append(exerciseUp, exerciseDown, exerciseDelete);
                row.append(
                    field("Exercise", lift),
                    field("Sets", sets),
                    field("Reps", reps),
                    field("Notes (optional)", notes),
                    tools
                );
                block.append(row);
            });
            const addExercise = button("Add exercise");
            addExercise.addEventListener("click", () => {
                day.exercises.push({
                    id: crypto.randomUUID(),
                    name: "New exercise",
                    sets: 3,
                    reps: "8",
                    notes: "",
                    position: day.exercises.length
                });
                drawDays();
            });
            block.append(addExercise);
            days.append(block);
        });
    };
    drawDays();
    const addDay = button("Add day");
    addDay.addEventListener("click", () => {
        programme.days.push({
            id: crypto.randomUUID(),
            name: `Day ${programme.days.length + 1}`,
            position: programme.days.length,
            exercises: []
        });
        drawDays();
    });
    const status = el("p", "error");
    status.hidden = true;
    const save = button("Save programme", "primary");
    save.addEventListener("click", async () => {
        programme.name = name.value.trim();
        programme.description = description.value.trim();
        if (!programme.name) {
            status.hidden = false;
            status.textContent = "Give the programme a name.";
            return;
        }
        save.disabled = true;
        try {
            await saveProgramme(programme);
            status.className = "save-state";
            status.hidden = false;
            status.textContent = "Saved.";
        } catch (err) {
            status.className = "error";
            status.hidden = false;
            status.textContent = "Could not save.";
        }
        save.disabled = false;
    });
    const remove = button("Delete programme");
    remove.addEventListener("click", async () => {
        await deleteProgramme(programme.id);
        state.programmes = state.programmes.filter((item) => item.id !== programme.id);
        state.editing = null;
        paint(root, state);
    });
    box.append(days, addDay, save, remove, status);
    return box;
}

async function init() {
    const root = document.getElementById("programmeStudio");
    if (!root) return;
    root.append(el("h2", "", "Your programmes"));
    try {
        const state = await listMine();
        state.editing = null;
        paint(root, state);
    } catch (err) {
        root.append(el("p", "panel", "Library coming soon. The programme tables are not on the server yet."));
    }
}

init();
