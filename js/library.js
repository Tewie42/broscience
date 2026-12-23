import { copyProgramme, getProgramme, libraryState } from "./programme-data.js";

function panel(text) {
    const node = document.createElement("p");
    node.className = "panel";
    node.textContent = text;
    return node;
}

function card(item) {
    const article = document.createElement("article");
    article.className = "card library-card";
    const title = document.createElement("h2");
    const link = document.createElement("a");
    link.href = `library.html?id=${encodeURIComponent(item.id)}`;
    link.textContent = item.name;
    title.append(link);
    if (item.featured) {
        const featured = document.createElement("p");
        featured.className = "featured";
        featured.textContent = item.featuredLabel || "Featured programme";
        article.append(title, featured);
    } else {
        article.append(title);
    }
    const by = document.createElement("p");
    by.textContent = `By ${item.author}`;
    const description = document.createElement("p");
    description.textContent = item.description || "No description.";
    article.append(by, description);
    return article;
}

function exerciseLine(exercise) {
    const item = document.createElement("li");
    const title = document.createElement("strong");
    title.textContent = exercise.name;
    item.append(title);
    const detail = document.createElement("span");
    const bits = [` ${exercise.sets} × ${exercise.reps || "reps"}`];
    if (exercise.rpe) bits.push(`RPE ${exercise.rpe}`);
    if (exercise.rest) bits.push(`rest ${exercise.rest}`);
    detail.textContent = bits.join(" · ");
    item.append(detail);
    if (exercise.notes) {
        const notes = document.createElement("p");
        notes.className = "fine";
        notes.textContent = exercise.notes;
        item.append(notes);
    }
    if ((exercise.swaps || []).length) {
        const swaps = document.createElement("p");
        swaps.className = "fine";
        swaps.textContent = `Swap: ${exercise.swaps.join("; ")}`;
        item.append(swaps);
    }
    return item;
}

function section(titleText) {
    const node = document.createElement("section");
    node.className = "card";
    const heading = document.createElement("h2");
    heading.textContent = titleText;
    node.append(heading);
    return node;
}

async function showDetail(root, id) {
    root.replaceChildren();
    const programme = await getProgramme(id);
    if (!programme) {
        root.append(panel("That programme is not available."));
        return;
    }
    const back = document.createElement("p");
    const link = document.createElement("a");
    link.href = "library.html";
    link.textContent = "Back to the library";
    back.append(link);
    const title = document.createElement("h1");
    title.textContent = programme.name;
    const by = document.createElement("p");
    by.textContent = `By ${programme.author}`;
    const description = document.createElement("p");
    description.textContent = programme.description || "";
    root.append(back, title, by, description);
    if (programme.audience) {
        const audience = document.createElement("p");
        audience.textContent = programme.audience;
        root.append(audience);
    }
    const overviewBits = [
        programme.blockWeeks ? `${programme.blockWeeks}-week block` : "",
        programme.daysPerWeek ? `${programme.daysPerWeek} days/week` : "",
        (programme.sessionDurationMin || programme.durationMin) ? `${programme.sessionDurationMin || programme.durationMin} min` : "",
        (programme.equipment || []).length ? `Equipment: ${(programme.equipment || []).join("; ")}` : ""
    ].filter(Boolean);
    if (overviewBits.length) {
        const overview = section("Overview");
        overviewBits.forEach((line) => {
            const text = document.createElement("p");
            text.textContent = line;
            overview.append(text);
        });
        root.append(overview);
    }
    if (programme.intensityRules) {
        const intensity = section("Intensity");
        const text = document.createElement("p");
        text.textContent = programme.intensityRules;
        intensity.append(text);
        root.append(intensity);
    }
    if (programme.warmUp) {
        const warm = section(`Warm-up · ${programme.warmUp.durationMin || ""} min`.replace(" ·  min", ""));
        if (programme.warmUp.rounds) {
            const rounds = document.createElement("p");
            rounds.textContent = `${programme.warmUp.rounds} rounds`;
            warm.append(rounds);
        }
        const list = document.createElement("ul");
        (programme.warmUp.exercises || []).forEach((exercise) => {
            const item = document.createElement("li");
            item.textContent = `${exercise.name} · ${exercise.reps}${exercise.notes ? `. ${exercise.notes}` : ""}`;
            list.append(item);
        });
        warm.append(list);
        root.append(warm);
    }
    if ((programme.weeklySchedule || []).length) {
        const week = section("Weekly schedule");
        const list = document.createElement("ul");
        programme.weeklySchedule.forEach((item) => {
            const row = document.createElement("li");
            const focus = item.focus || [item.morning, item.evening].filter(Boolean).join(" · ");
            row.textContent = `${item.day}${focus ? ` · ${focus}` : ""}`;
            list.append(row);
        });
        week.append(list);
        root.append(week);
    }
    (programme.days || []).forEach((day) => {
        const block = section(day.suggestedDay ? `${day.name} · suggested ${day.suggestedDay}` : day.name);
        if (day.durationMin) {
            const duration = document.createElement("p");
            duration.className = "fine";
            duration.textContent = `${day.durationMin} min`;
            block.append(duration);
        }
        const list = document.createElement("ul");
        day.exercises.forEach((exercise) => list.append(exerciseLine(exercise)));
        block.append(list);
        root.append(block);
    });
    if ((programme.dailyTravelHabits || []).length) {
        const habits = section("Daily travel habits");
        const list = document.createElement("ul");
        programme.dailyTravelHabits.forEach((habit) => {
            const item = document.createElement("li");
            item.textContent = habit;
            list.append(item);
        });
        habits.append(list);
        root.append(habits);
    }
    if (programme.nutritionAndRecovery) {
        const food = programme.nutritionAndRecovery;
        const nutrition = section("Nutrition and recovery");
        const rows = [
            ["Polish phase", food.polishPhaseWeeks ? `${food.polishPhaseWeeks} weeks` : ""],
            ["Calories", food.caloriesKcal || ""],
            ["Protein", food.proteinG || ""],
            ["Steps", food.stepsPerDay ? `${food.stepsPerDay} steps/day` : ""],
            ["Hydration", food.hydration || ""]
        ];
        rows.forEach(([label, value]) => {
            if (!value) return;
            const heading = document.createElement("h3");
            heading.textContent = label;
            const text = document.createElement("p");
            text.textContent = value;
            nutrition.append(heading, text);
        });
        if (food.healthGuardrail) {
            const guard = document.createElement("p");
            guard.className = "health-guardrail";
            guard.textContent = `Health guardrail: ${food.healthGuardrail}`;
            nutrition.append(guard);
        }
        root.append(nutrition);
    }
    const status = document.createElement("p");
    status.className = "save-state";
    status.hidden = true;
    const train = document.createElement("p");
    const trainLink = document.createElement("a");
    trainLink.href = `programme.html?id=${encodeURIComponent(id)}`;
    trainLink.textContent = "Open in My Programme";
    train.append(trainLink);
    root.append(train);
    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "primary";
    copy.textContent = "Copy to my profile";
    copy.addEventListener("click", async () => {
        copy.disabled = true;
        const result = await copyProgramme(id);
        if (result.needsLogin) {
            window.location.href = "login.html";
            return;
        }
        status.hidden = false;
        status.textContent = result.programme ? "Copied. It is on your profile now." : "Could not copy that programme.";
        copy.disabled = false;
    });
    root.append(copy, status);
}

async function showList(root) {
    root.replaceChildren();
    const state = await libraryState();
    const title = document.createElement("h1");
    title.textContent = "Programme library";
    const intro = document.createElement("p");
    intro.textContent = "Shared programmes. Open one and copy it if you want your own version.";
    root.append(title, intro);
    if (state.comingSoon) root.append(panel("Library coming soon. Shared programmes from other people show up here after the programme tables are added. The built-in plans are below."));
    if (state.phonePreview) root.append(panel("Phone preview. Shared plans from this browser are listed with the built-in templates."));
    if (!state.items.length) root.append(panel("Nothing shared yet."));
    state.items.forEach((item) => root.append(card(item)));
}

async function init() {
    const root = document.getElementById("libraryApp");
    if (!root) return;
    try {
        const id = new URLSearchParams(location.search).get("id");
        if (id) await showDetail(root, id);
        else await showList(root);
    } catch (err) {
        root.append(panel("Library coming soon. The programme tables are not on the server yet."));
    }
}

init();
