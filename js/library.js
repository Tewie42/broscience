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
    const by = document.createElement("p");
    by.textContent = `By ${item.author}`;
    const description = document.createElement("p");
    description.textContent = item.description || "No description.";
    article.append(title, by, description);
    return article;
}

function exerciseLine(exercise) {
    const item = document.createElement("li");
    const title = document.createElement("strong");
    title.textContent = exercise.name;
    item.append(title);
    const detail = document.createElement("span");
    detail.textContent = ` ${exercise.sets} × ${exercise.reps || "reps"}`;
    item.append(detail);
    if (exercise.notes) {
        const notes = document.createElement("p");
        notes.className = "fine";
        notes.textContent = exercise.notes;
        item.append(notes);
    }
    return item;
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
    (programme.days || []).forEach((day) => {
        const section = document.createElement("section");
        section.className = "card";
        const heading = document.createElement("h2");
        heading.textContent = day.name;
        const list = document.createElement("ul");
        day.exercises.forEach((exercise) => list.append(exerciseLine(exercise)));
        section.append(heading, list);
        root.append(section);
    });
    const status = document.createElement("p");
    status.className = "save-state";
    status.hidden = true;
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
    if (state.comingSoon) root.append(panel("Library coming soon. Shared programmes from other people show up here after the programme tables are added. The built-in plan is below."));
    if (state.phonePreview) root.append(panel("Phone preview. Shared plans from this browser are listed with the built-in template."));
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
