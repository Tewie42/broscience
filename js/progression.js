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
    if (suggestion.kg != null) {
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
    if (suggestion.reps != null) {
        const shown = formatWorkAmount(suggestion.reps, suggestion.unit);
        if (suggestion.kind === "increase" || suggestion.kind === "next-block") {
            const delta = suggestion.delta == null ? "" : `  ↑ +${trimNumber(suggestion.delta)}`;
            return `Next: ${shown}${delta}`;
        }
        if (suggestion.kind === "drop" || suggestion.kind === "deload") return `Ease to ${shown}`;
        if (suggestion.kind === "hold") return `Hold ${shown}`;
        return `Start around ${shown}`;
    }
    return suggestion.reason;
}

function trimNumber(value) {
    const rounded = Math.round(Number(value) * 1000) / 1000;
    return String(rounded);
}

function formatWorkAmount(value, unit) {
    const amount = trimNumber(value);
    if (unit === "s") return `${amount} s`;
    return `${amount} reps`;
}

const TIME_TOKEN = String.raw`(?:s|sec|secs|second|seconds)\b`;

export function parseWorkTarget(reps) {
    const text = String(reps ?? "").trim();
    if (!text) return { mode: "open", bottom: null, top: null, unit: "reps" };
    if (/\bamrap\b/i.test(text)) return { mode: "amrap", bottom: null, top: null, unit: "reps" };
    const timeRange = text.match(new RegExp(String.raw`(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*${TIME_TOKEN}`, "i"));
    const timeOne = text.match(new RegExp(String.raw`(\d+(?:\.\d+)?)\s*${TIME_TOKEN}`, "i"));
    if (timeRange || timeOne) {
        const bottom = timeRange ? Number(timeRange[1]) : Number(timeOne[1]);
        const top = timeRange ? Number(timeRange[2]) : Number(timeOne[1]);
        const stripped = text.replace(new RegExp(String.raw`\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?\s*${TIME_TOKEN}`, "ig"), " ");
        const mode = /\d/.test(stripped) ? "mixed" : "time";
        return { mode, bottom, top, unit: "s" };
    }
    const range = parseRepRange(text);
    if (!range) return { mode: "open", bottom: null, top: null, unit: "reps" };
    return { mode: "reps", bottom: range.bottom, top: range.top, unit: "reps" };
}

export function isTimedTarget(reps) {
    const mode = parseWorkTarget(reps).mode;
    return mode === "time" || mode === "mixed";
}

const BODYWEIGHT_NAME = /push-?ups?|pike|pull-?ups?|chin-?ups?|planks?|hollow|wall sit|mountain climbers?|burpees?|air squats?|bodyweight|towel|shoulder taps?|y-t-w|dead bugs?|leg raises?|knee raises?|rollouts?|ring rows?|inverted rows?|glute bridges?|calf raises?|back extensions?|pallof|side plank|curl-?ups?/i;

export function isBodyweightExercise(name, { notes = "", startLoad = "", reps = "" } = {}) {
    if (parseStartKg(startLoad)) return false;
    if (equipmentOf(name, startLoad) === "bodyweight") return true;
    if (/bodyweight/i.test(`${name || ""} ${notes || ""} ${startLoad || ""}`)) return true;
    if (BODYWEIGHT_NAME.test(String(name || ""))) return true;
    if (isTimedTarget(reps) && !parseStartKg(startLoad)) return true;
    return false;
}

export function loadMode({
    name,
    reps = "",
    notes = "",
    startLoad = "",
    bodyweightOnly = false,
    last = null
} = {}) {
    const loggedLoad = workingKg(last?.sets);
    const timed = isTimedTarget(reps);
    if (loggedLoad) return timed ? "timed-loaded" : "weighted";
    if (parseWorkTarget(reps).mode === "mixed") return "mixed";
    if (bodyweightOnly || isBodyweightExercise(name, { notes, startLoad, reps })) {
        return timed ? "timed" : "bodyweight";
    }
    if (timed) return "timed";
    return "weighted";
}

export function workingReps(sets) {
    const values = (sets || [])
        .map((set) => Number(set?.reps))
        .filter((reps) => Number.isFinite(reps) && reps > 0);
    if (!values.length) return null;
    return values[values.length - 1];
}

export function blockPlan(programme) {
    const weeks = Math.max(1, Number(programme?.blockWeeks) || 8);
    return { weeks, deloadWeek: weeks };
}

function workStep(target, difficulty) {
    if (target.mode === "time" || target.unit === "s") return difficulty === "easy" ? 10 : 5;
    return difficulty === "easy" ? 2 : 1;
}

function loggedWork(last) {
    return workingReps(last?.sets);
}

function toppedWork(last, target) {
    if (!last || target.top == null) return false;
    const sets = last.sets || [];
    if (!sets.length) return false;
    return sets.every((set) => {
        const reps = Number(set?.reps);
        return Number.isFinite(reps) && reps >= target.top;
    });
}

function missedWork(last, target) {
    if (!last || target.bottom == null) return false;
    return (last.sets || []).some((set) => {
        const reps = Number(set?.reps);
        return Number.isFinite(reps) && reps < target.bottom;
    });
}

function cueFor(mode, kind) {
    if (mode === "mixed") {
        if (kind === "increase") return "Keep the written circuit and make every minute cleaner, or add a quiet round.";
        if (kind === "drop") return "Shorten the work or use an easier variation until every minute is clean.";
        if (kind === "deload") return "Deload week: 2 easy sets, stop well short of failure.";
        return "Follow the written circuit. Progress when every minute stays clean and it feels good.";
    }
    if (mode === "time") {
        if (kind === "increase") return "Add a few seconds, or keep the same hold with a slower tempo.";
        if (kind === "drop") return "Shorten the hold or use an easier variation until every set is clean.";
        if (kind === "deload") return "Deload week: 2 easy sets, stop well short of failure.";
        return "Stay with this hold until every set hits the top of the time range and it feels good.";
    }
    if (kind === "increase") return "Add a rep, slow the lowering, or use a harder variation. No extra load needed.";
    if (kind === "drop") return "A set was short. Drop a rep or use an easier variation.";
    if (kind === "deload") return "Deload week: 2 easy sets, stop well short of failure.";
    return "Stay at this rep target until every set hits the top of the range and it feels good.";
}

function suggestBodyweightWork({
    name,
    reps,
    rpe,
    last = null,
    week = 1,
    deloadWeek = 8,
    weekOneReps = null
}) {
    const target = parseWorkTarget(reps);
    const range = target.bottom == null ? null : { bottom: target.bottom, top: target.top };
    const rpeTarget = parseTargetRpe(rpe);
    const unit = target.unit;
    const lastAmount = loggedWork(last);

    if (week === deloadWeek) {
        const base = lastAmount ?? target.bottom;
        const eased = base == null ? null : Math.max(1, Math.round(base * 0.85));
        return {
            kind: "deload",
            kg: null,
            reps: eased,
            unit,
            delta: eased != null && base != null ? eased - base : null,
            reason: cueFor(target.mode, "deload"),
            warning: ""
        };
    }

    if (!last) {
        if (target.mode === "mixed") {
            return {
                kind: "start",
                kg: null,
                reps: null,
                unit: "reps",
                delta: null,
                reason: "No history yet. Follow the written circuit and log the reps or seconds you complete.",
                warning: ""
            };
        }
        const start = target.mode === "amrap" ? null : target.bottom;
        const reserve = target.mode === "time"
            ? "and stop with a few seconds left."
            : "and keep 1–2 reps in reserve.";
        return {
            kind: "start",
            kg: null,
            reps: start,
            unit,
            delta: null,
            reason: target.mode === "amrap"
                ? "No history yet. Log as many clean reps as you can with 1–2 left in the tank."
                : start != null
                    ? `No history yet. Start near ${formatWorkAmount(start, unit)} ${reserve}`
                    : "No history yet. Log the reps or seconds you complete.",
            warning: ""
        };
    }

    if (week === 1 && last.week === deloadWeek) {
        const base = weekOneReps ?? lastAmount ?? target.top ?? target.bottom;
        if (base == null) {
            return {
                kind: "next-block",
                kg: null,
                reps: target.bottom,
                unit,
                delta: null,
                reason: "New block: start a little above the week-1 work when you have it logged.",
                warning: ""
            };
        }
        const step = workStep(target, "good");
        const next = base + step;
        return {
            kind: "next-block",
            kg: null,
            reps: next,
            unit,
            delta: step,
            reason: "New block: a little above the week-1 work.",
            warning: ""
        };
    }

    if (target.mode === "mixed") {
        const feltGood = last.difficulty === "easy" || last.difficulty === "good";
        if (last.difficulty === "grinder" || missedWork(last, { bottom: 1 })) {
            return {
                kind: "hold",
                kg: null,
                reps: lastAmount,
                unit: "reps",
                delta: 0,
                reason: cueFor("mixed", "hold"),
                warning: ""
            };
        }
        if (feltGood) {
            return {
                kind: "increase",
                kg: null,
                reps: lastAmount,
                unit: "reps",
                delta: null,
                reason: cueFor("mixed", "increase"),
                warning: ""
            };
        }
        return {
            kind: "hold",
            kg: null,
            reps: lastAmount,
            unit: "reps",
            delta: 0,
            reason: last.difficulty ? cueFor("mixed", "hold") : "Rate the work before adding a round.",
            warning: ""
        };
    }

    if (target.mode === "amrap") {
        const feltGood = last.difficulty === "easy" || last.difficulty === "good";
        if (missedWork(last, { bottom: 1 }) || last.difficulty === "grinder") {
            return {
                kind: "hold",
                kg: null,
                reps: lastAmount,
                unit: "reps",
                delta: 0,
                reason: "Keep the same AMRAP target and make every rep cleaner.",
                warning: ""
            };
        }
        if (feltGood && lastAmount != null) {
            const step = last.difficulty === "easy" ? 2 : 1;
            return {
                kind: "increase",
                kg: null,
                reps: lastAmount + step,
                unit: "reps",
                delta: step,
                reason: "AMRAP felt good. Beat last session by a rep if the reps stay clean.",
                warning: ""
            };
        }
        return {
            kind: "hold",
            kg: null,
            reps: lastAmount,
            unit: "reps",
            delta: 0,
            reason: last.difficulty ? "Hold this AMRAP target." : "Rate the work before adding reps.",
            warning: ""
        };
    }

    const decision = decide(last, range, rpeTarget);
    if (decision === "increase") {
        const step = workStep(target, last.difficulty);
        const base = Math.max(lastAmount ?? 0, target.top ?? 0);
        const next = (target.top ?? base) + step;
        return {
            kind: "increase",
            kg: null,
            reps: next,
            unit,
            delta: next - (lastAmount ?? target.top ?? next),
            reason: cueFor(target.mode, "increase"),
            warning: ""
        };
    }
    if (decision === "drop") {
        const floor = target.bottom ?? lastAmount ?? 1;
        const next = Math.max(1, Math.min(floor, (lastAmount ?? floor) - 1) || floor);
        return {
            kind: "drop",
            kg: null,
            reps: next,
            unit,
            delta: lastAmount == null ? null : next - lastAmount,
            reason: cueFor(target.mode, "drop"),
            warning: ""
        };
    }
    return {
        kind: "hold",
        kg: null,
        reps: lastAmount ?? target.bottom,
        unit,
        delta: 0,
        reason: last.difficulty === "grinder"
            ? cueFor(target.mode, "hold")
            : (!last.difficulty && last.loggedRpe == null)
                ? "Rate the work before adding reps or time."
                : cueFor(target.mode, "hold"),
        warning: ""
    };
}

export function suggestProgression({
    name,
    reps,
    rpe,
    startLoad = "",
    notes = "",
    last = null,
    week = 1,
    deloadWeek = 8,
    lastWorkingKg = null,
    weekOneKg = null,
    weekOneReps = null,
    shoulderWarning = "",
    bodyweightOnly = false
} = {}) {
    const mode = loadMode({ name, reps, notes, startLoad, bodyweightOnly, last });
    if (mode === "weighted" || mode === "timed-loaded") {
        const load = suggestLoad({
            name,
            reps,
            rpe,
            startLoad,
            last,
            week,
            deloadWeek,
            lastWorkingKg,
            weekOneKg,
            shoulderWarning
        });
        return { ...load, mode, unit: "kg", reps: null };
    }
    const work = suggestBodyweightWork({
        name,
        reps,
        rpe,
        last,
        week,
        deloadWeek,
        weekOneReps
    });
    if (mode === "mixed") return { ...work, mode, unit: work.unit === "s" ? "reps" : work.unit };
    return { ...work, mode };
}
