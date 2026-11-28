import { esc } from "./html.js";
import { getPrefs } from "./units.js";

const BASE = {
    chest: ["Bench Press", "Incline DB Press", "Cable Flyes"],
    back: ["Deadlift", "Lat Pulldown", "Barbell Row"],
    shoulders: ["OHP", "Lateral Raises", "Rear Delt Fly"],
    biceps: ["Barbell Curl", "Hammer Curl"],
    triceps: ["Tricep Pushdown"],
    quads: ["Squat", "Leg Press"],
    hams: ["Hamstring Curl"],
    glutes: ["Hip Thrust", "Bulgarian Split Squat", "Cable Kickbacks"]
};

const FOCUS = {
    chest: ["chest"],
    back: ["back"],
    shoulders: ["shoulders"],
    arms: ["biceps", "triceps"],
    legs: ["quads", "hams"],
    glutes: ["glutes"]
};

const SPLITS = {
    brosplit: [
        { day: "Chest", groups: ["chest"] },
        { day: "Back", groups: ["back"] },
        { day: "Shoulders", groups: ["shoulders"] },
        { day: "Arms", groups: ["biceps", "triceps"] },
        { day: "Legs", groups: ["quads", "hams", "glutes"] }
    ],
    ppl: [
        { day: "Push", groups: ["chest", "shoulders", "triceps"] },
        { day: "Pull", groups: ["back", "biceps"] },
        { day: "Legs", groups: ["quads", "hams", "glutes"] }
    ],
    frontback: [
        { day: "Front (Chest/Shoulders/Quads)", groups: ["chest", "shoulders", "quads"] },
        { day: "Back (Back/Glutes/Hamstrings)", groups: ["back", "glutes", "hams"] }
    ]
};

function libraryFor(gender) {
    const lib = {};
    Object.keys(BASE).forEach((key) => {
        lib[key] = [...BASE[key]];
    });
    if (gender === "bro") {
        lib.chest.push("Weighted Dips");
        lib.triceps.push("Skullcrushers");
    }
    if (gender === "brodette") {
        lib.quads.push("Glute Bridge");
        lib.glutes.push("Sumo Deadlift");
    }
    return lib;
}

function fromGroups(lib, groups) {
    const seen = new Set();
    const list = [];
    groups.forEach((group) => {
        (lib[group] || []).forEach((name) => {
            if (seen.has(name)) return;
            seen.add(name);
            list.push(name);
        });
    });
    return list;
}

export function generateProgram({ split, focus1, focus2, gender }) {
    const lib = libraryFor(gender);

    if (!split) return { error: "Choose a split first." };

    if (split === "justlift") {
        if (!focus1 || !focus2 || focus1 === focus2 || !FOCUS[focus1] || !FOCUS[focus2]) {
            return { error: "Pick two different focus areas." };
        }
        const primary = fromGroups(lib, [...FOCUS[focus1], ...FOCUS[focus2]]);
        const auxGroups = Object.keys(FOCUS)
            .filter((key) => key !== focus1 && key !== focus2)
            .flatMap((key) => FOCUS[key]);
        return {
            title: "JUST LIFT BRO",
            subtitle: `Focus: ${focus1.toUpperCase()} + ${focus2.toUpperCase()}`,
            days: [
                { name: "Day 1 — Primary Focus", exercises: primary },
                { name: "Day 2 — Auxiliary", exercises: fromGroups(lib, auxGroups) }
            ]
        };
    }

    const plan = SPLITS[split];
    if (!plan) return { error: "That split is not in the builder." };

    return {
        title: split.toUpperCase(),
        subtitle: "",
        days: plan.map((day) => ({
            name: day.day,
            exercises: fromGroups(lib, day.groups)
        }))
    };
}

function renderProgram(result) {
    if (result.error) return `<p class="error">${esc(result.error)}</p>`;
    const days = result.days.map((day) => `
        <div class="day-box">
            <h3>${esc(day.name)}</h3>
            <ul>${day.exercises.map((name) => `<li>${esc(name)}</li>`).join("")}</ul>
        </div>
    `).join("");
    return `
        <h2 class="program-title">${esc(result.title)}</h2>
        ${result.subtitle ? `<p class="sub">${esc(result.subtitle)}</p>` : ""}
        <div class="program-list">${days}</div>
    `;
}

function init() {
    const splitSelect = document.getElementById("splitSelect");
    const focusAreaBox = document.getElementById("focusAreaBox");
    const focus1 = document.getElementById("focus1");
    const focus2 = document.getElementById("focus2");
    const generateBtn = document.getElementById("generateBtn");
    const output = document.getElementById("programOutput");
    if (!splitSelect || !generateBtn || !output) return;

    splitSelect.addEventListener("change", () => {
        if (!focusAreaBox) return;
        focusAreaBox.hidden = splitSelect.value !== "justlift";
    });

    generateBtn.addEventListener("click", () => {
        const result = generateProgram({
            split: splitSelect.value,
            focus1: focus1 ? focus1.value : "",
            focus2: focus2 ? focus2.value : "",
            gender: getPrefs().gender
        });
        output.innerHTML = renderProgram(result);
    });
}

if (typeof document !== "undefined") init();
