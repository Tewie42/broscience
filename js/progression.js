// Load suggestions for one exercise. Kilograms in, kilograms out.
// The page formats units and never treats this as a required load.

export function parseRepRange(reps) {
    const text = String(reps ?? "");
    const range = text.match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/);
    if (range) return { bottom: Number(range[1]), top: Number(range[2]) };
    const one = text.match(/(\d+(?:\.\d+)?)/);
    if (!one) return null;
    const value = Number(one[1]);
    return { bottom: value, top: value };
}

export function parseTargetRpe(rpe) {
    const text = String(rpe ?? "").trim().toLowerCase();
    if (!text || text === "easy") return null;
    if (text.includes("rir")) return 8;
    const range = text.match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/);
    if (range) return Number(range[2]);
    const one = text.match(/(\d+(?:\.\d+)?)/);
    return one ? Number(one[1]) : null;
}

export function isPrehab(name) {
    return /pull-apart|face pull|external rotation/i.test(String(name || ""));
}

export function isPressingMovement(name) {
    const text = String(name || "").toLowerCase();
    if (!text || /^skip\b/.test(text)) return false;
    if (/leg press|pallof|overhead squat/.test(text)) return false;
    return /bench|incline|landmine|floor press|chest press|dumbbell press|overhead press|shoulder press|\bdips?\b/.test(text);
}

export function isLowerBarbell(name) {
    return /squat|romanian|\brdl\b/i.test(String(name || ""));
}

export function equipmentOf(name, startLoad = "") {
    const blob = `${name || ""} ${startLoad || ""}`.toLowerCase();
    if (/dumbbell|\bdb\b|kg each/.test(blob)) return "dumbbell";
    if (/bodyweight|pull-up|pull up/.test(String(name || "").toLowerCase()) && !/pulldown/.test(blob)) {
        return "bodyweight";
    }
    if (/cable|pulldown|pushdown|face pull|external rotation|kickback/.test(blob)) return "cable";
    if (/machine|leg press|leg curl|leg extension|hack|calf raise/.test(blob)) return "machine";
    return "barbell";
}

export function parseStartKg(startLoad) {
    const text = String(startLoad || "").trim();
    if (!text || /bodyweight|choose for rpe|^light$/i.test(text)) return null;
    const match = text.match(/(\d+(?:\.\d+)?)/);
    return match ? Number(match[1]) : null;
}

export function workingKg(sets) {
    const values = (sets || [])
        .map((set) => Number(set?.kg))
        .filter((kg) => Number.isFinite(kg) && kg > 0);
    if (!values.length) return null;
    return values[values.length - 1];
}

function roundTo(value, step) {
    const snapped = Math.round(value / step) * step;
    return Math.round(snapped * 1000) / 1000;
}

function ensureChange(next, current, step, direction) {
    if (direction > 0 && next <= current + 0.001) return roundTo(current + step, step);
    if (direction < 0 && next >= current - 0.001) return roundTo(current - step, step);
    return next;
}

export function loadStep(name, startLoad, { easy = false } = {}) {
    const gear = equipmentOf(name, startLoad);
    if (gear === "bodyweight") return 0;
    if (gear === "dumbbell") return 2;
    if (isLowerBarbell(name) && easy && !isPressingMovement(name)) return 5;
    return 2.5;
}

function plate(name, startLoad) {
    return equipmentOf(name, startLoad) === "dumbbell" ? 2 : 2.5;
}

export function suggestLoad({
    name,
    reps,
    rpe,
    startLoad = "",
    last = null,
    week = 1,
    deloadWeek = 8,
    lastWorkingKg = null,
    weekOneKg = null,
    shoulderWarning = ""
}) {
    if (isPrehab(name)) {
        return { kind: "none", kg: null, delta: null, reason: "", warning: "" };
    }

    const gear = equipmentOf(name, startLoad);
    const range = parseRepRange(reps);
    const target = parseTargetRpe(rpe);
    const stepSize = plate(name, startLoad);

    if (week === deloadWeek) {
        const base = lastWorkingKg ?? workingKg(last?.sets) ?? parseStartKg(startLoad);
        if (base == null) {
            return {
                kind: "deload",
                kg: null,
                delta: null,
                reason: "Deload week: about 10–15% less than the last working load, 2 sets, RPE 5–6.",
                warning: last?.shoulderOff ? shoulderWarning : ""
            };
        }
        let kg = roundTo(base * 0.875, stepSize);
        kg = ensureChange(kg, base, stepSize, -1);
        return {
            kind: "deload",
            kg,
            delta: Math.round((kg - base) * 1000) / 1000,
            reason: "Deload week: about 10–15% less than the last working load, 2 sets, RPE 5–6.",
            warning: last?.shoulderOff ? shoulderWarning : ""
        };
    }

    if (!last) {
        const kg = parseStartKg(startLoad);
        return {
            kind: "start",
            kg,
            delta: null,
            reason: startLoad
                ? `No history yet. Coach start: ${startLoad}`
                : "No history yet.",
            warning: ""
        };
    }

    if (week === 1 && last.week === deloadWeek) {
        const base = weekOneKg ?? lastWorkingKg ?? workingKg(last.sets);
        if (base == null) {
            return {
                kind: "next-block",
                kg: parseStartKg(startLoad),
                delta: null,
                reason: "New block: start a little above the week-1 load when you have one logged.",
                warning: ""
            };
        }
        const step = loadStep(name, startLoad, { easy: false });
        if (!step) {
            return {
                kind: "next-block",
                kg: null,
                delta: null,
                reason: "New block: a little above the week-1 work. Stay at bodyweight until the written progression adds load.",
                warning: ""
            };
        }
        const kg = ensureChange(roundTo(base + step, stepSize), base, step, 1);
        return {
            kind: "next-block",
            kg,
            delta: Math.round((kg - base) * 1000) / 1000,
            reason: "New block: a little above the week-1 load.",
            warning: ""
        };
    }

    const load = workingKg(last.sets);
    const decision = decide(last, range, target);

    if (load == null) {
        if (gear === "bodyweight") {
            return {
                kind: decision === "drop" ? "drop" : "hold",
                kg: null,
                delta: null,
                reason: decision === "drop"
                    ? "A set was short. Stay at bodyweight and keep the reps easier."
                    : "Hold bodyweight. Add load only after the written progression says so.",
                warning: last.shoulderOff ? shoulderWarning : ""
            };
        }
        const kg = parseStartKg(startLoad);
        return {
            kind: "start",
            kg,
            delta: null,
            reason: startLoad
                ? `Log a weight to get a number. Coach start: ${startLoad}`
                : "Log a weight to get a suggestion.",
            warning: last.shoulderOff ? shoulderWarning : ""
        };
    }

    if (decision === "increase" && last.shoulderOff && isPressingMovement(name)) {
        return {
            kind: "hold",
            kg: load,
            delta: 0,
            reason: "Shoulder felt off last time, so don't add load. Hold, or use a swap.",
            warning: shoulderWarning
        };
    }

    if (decision === "increase") {
        const step = loadStep(name, startLoad, { easy: last.difficulty === "easy" });
        if (!step) {
            return {
                kind: "hold",
                kg: null,
                delta: null,
                reason: "Hold bodyweight. Add load only after the written progression says so.",
                warning: ""
            };
        }
        const kg = ensureChange(roundTo(load + step, stepSize), load, step, 1);
        const viaRpe = !(last.difficulty === "easy" || last.difficulty === "good");
        return {
            kind: "increase",
            kg,
            delta: Math.round((kg - load) * 1000) / 1000,
            reason: viaRpe
                ? "Every set hit the top of the range and RPE was at or under target. Next time, start near the bottom of the range."
                : "Every set hit the top of the range and it felt good. Next time, start near the bottom of the range.",
            warning: ""
        };
    }

    if (decision === "drop") {
        const kg = ensureChange(roundTo(load * 0.925, stepSize), load, stepSize, -1);
        const highRpe = target != null && last.loggedRpe != null && last.loggedRpe >= target + 2;
        return {
            kind: "drop",
            kg,
            delta: Math.round((kg - load) * 1000) / 1000,
            reason: highRpe && !missedBottom(last, range)
                ? "RPE was 2 or more above the target."
                : "A set missed the bottom of the range.",
            warning: last.shoulderOff ? shoulderWarning : ""
        };
    }

    return {
        kind: "hold",
        kg: load,
        delta: 0,
        reason: holdReason(last, range),
        warning: last.shoulderOff && isPressingMovement(name) ? shoulderWarning : ""
    };
}

function missedBottom(last, range) {
    if (!range) return false;
    return (last.sets || []).some((set) => {
        const reps = Number(set?.reps);
        return Number.isFinite(reps) && reps < range.bottom;
    });
}

function decide(last, range, target) {
    const reps = (last.sets || []).map((set) => Number(set?.reps)).filter((value) => Number.isFinite(value));
    if (!range || !reps.length) return "hold";
    const topped = reps.length === (last.sets || []).length && reps.every((value) => value >= range.top);
    const missed = reps.some((value) => value < range.bottom);
    const rpeHigh = last.loggedRpe != null && target != null && last.loggedRpe >= target + 2;
    const rpeOk = last.loggedRpe != null && target != null && last.loggedRpe <= target;
    const feltGood = last.difficulty === "easy" || last.difficulty === "good";
    if (missed || rpeHigh) return "drop";
    if (last.difficulty === "grinder") return "hold";
    if (topped && (feltGood || (rpeOk && !last.difficulty))) return "increase";
    return "hold";
}

function holdReason(last, range) {
    if (last.difficulty === "grinder") return "Grinder, but the reps were still in range. Hold the load.";
    if (!last.difficulty && last.loggedRpe == null) return "Rate the work before adding load.";
    if (range) {
        const reps = (last.sets || []).map((set) => Number(set?.reps)).filter((value) => Number.isFinite(value));
        const topped = reps.length && reps.every((value) => value >= range.top);
        if (!topped) return "Reps stayed in range without every set at the top.";
    }
    return "Hold this load.";
}

export function formatSuggestion(suggestion, labelKg) {
    if (!suggestion || suggestion.kind === "none") return "";
    if (suggestion.kg == null) return suggestion.reason;
    const shown = labelKg(suggestion.kg);
    if (suggestion.kind === "increase" || suggestion.kind === "next-block") {
        const delta = suggestion.delta == null ? "" : `  ↑ +${trimNumber(suggestion.delta)}`;
        return `Next: ${shown}${delta}`;
    }
    if (suggestion.kind === "drop" || suggestion.kind === "deload") {
        return `Drop to ${shown}`;
    }
    if (suggestion.kind === "hold") return `Hold ${shown}`;
    return `Start around ${shown}`;
}

function trimNumber(value) {
    const rounded = Math.round(Number(value) * 1000) / 1000;
    return String(rounded);
}
