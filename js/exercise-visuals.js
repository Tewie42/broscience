/* Exercise form visuals lookup. Classic script + CommonJS.
   Custom anime START/FINISH illustrations (Tewie and Brodette characters). */
(function (root) {
    "use strict";

    const LOOKUP = {
    "exercises": {
        "back-extension-45": {
            "file": "back-extension-45.webp",
            "label": "45-degree Back Extension",
            "aliases": [
                "45-degree back extension (glute-biased)"
            ]
        },
        "back-squat": {
            "file": "back-squat.webp",
            "label": "Back Squat",
            "aliases": [
                "Back squat"
            ]
        },
        "barbell-bench-press": {
            "file": "barbell-bench-press.webp",
            "label": "Barbell Bench Press",
            "aliases": [
                "Barbell bench press"
            ]
        },
        "bulgarian-split-squat": {
            "file": "bulgarian-split-squat.webp",
            "label": "Bulgarian Split Squat",
            "aliases": [
                "Bulgarian split squat",
                "Bulgarian split squats",
                "Bulgarian split squat (glute bias)"
            ]
        },
        "cable-external-rotation": {
            "file": "cable-external-rotation.webp",
            "label": "Cable External Rotation",
            "aliases": [
                "Cable external rotation"
            ]
        },
        "chest-supported-row": {
            "file": "chest-supported-row.webp",
            "label": "Chest-Supported or Seated Cable Row",
            "aliases": [
                "Chest-supported or seated cable row",
                "Chest-supported or barbell row",
                "Chest-supported row",
                "Seated cable row"
            ]
        },
        "close-grip-push-ups": {
            "file": "close-grip-push-ups.webp",
            "label": "Close-grip Push-ups",
            "aliases": [
                "Close-grip push-ups (or desk triceps extensions)"
            ]
        },
        "dead-bug": {
            "file": "dead-bug.webp",
            "label": "Dead Bug",
            "aliases": [
                "Dead bug or curl-up",
                "Dead bugs"
            ]
        },
        "dumbbell-push-press": {
            "file": "dumbbell-push-press.webp",
            "label": "Dumbbell Push Press",
            "aliases": [
                "Dumbbell push press (or seated overhead press)",
                "Dumbbell push press or seated overhead press"
            ]
        },
        "ez-bar-curl": {
            "file": "ez-bar-curl.webp",
            "label": "EZ-bar Curl",
            "aliases": [
                "EZ-bar curl"
            ]
        },
        "face-pulls": {
            "file": "face-pulls.webp",
            "label": "Face Pulls",
            "aliases": [
                "Face pulls",
                "Cable face pulls",
                "Face pull",
                "Cable face pull"
            ]
        },
        "goblet-squat": {
            "file": "goblet-squat.webp",
            "label": "Goblet Squat",
            "aliases": [
                "Kettlebell or dumbbell goblet squat",
                "Goblet squat or leg press (feet high and wide)"
            ]
        },
        "hammer-curl": {
            "file": "hammer-curl.webp",
            "label": "Hammer Curl",
            "aliases": [
                "Hammer curl",
                "Dumbbell hammer curls",
                "Dumbbell hammer curl",
                "Dumbbell hammer curl + cable triceps pushdown superset"
            ]
        },
        "hanging-knee-raise": {
            "file": "hanging-knee-raise.webp",
            "label": "Hanging Knee Raise",
            "aliases": [
                "Hanging knee raise or cable crunch",
                "Hanging knee raise"
            ]
        },
        "hanging-leg-raises": {
            "file": "hanging-leg-raises.webp",
            "label": "Hanging Leg Raises",
            "aliases": [
                "Hanging leg raises",
                "Hanging leg raise"
            ]
        },
        "hip-abduction-machine": {
            "file": "hip-abduction-machine.webp",
            "label": "Hip Abduction Machine",
            "aliases": [
                "Hip abduction machine"
            ]
        },
        "hip-thrust": {
            "file": "hip-thrust.webp",
            "label": "Hip Thrust",
            "aliases": [
                "Hip thrust",
                "Barbell hip thrust"
            ]
        },
        "hollow-body-hold": {
            "file": "hollow-body-hold.webp",
            "label": "Hollow-body Hold",
            "aliases": [
                "Hollow-body hold"
            ]
        },
        "incline-dumbbell-press": {
            "file": "incline-dumbbell-press.webp",
            "label": "Incline Dumbbell Press",
            "aliases": [
                "Incline dumbbell press"
            ]
        },
        "landmine-press": {
            "file": "landmine-press.webp",
            "label": "Landmine Press",
            "aliases": [
                "Landmine press"
            ]
        },
        "lat-pulldown": {
            "file": "lat-pulldown.webp",
            "label": "Neutral-grip Lat Pulldown",
            "aliases": [
                "Neutral-grip lat pulldown",
                "Lat pulldown",
                "Lat pulldown or assisted pull-up"
            ]
        },
        "lateral-raise": {
            "file": "lateral-raise.webp",
            "label": "Lateral Raise",
            "aliases": [
                "Lateral raise",
                "Dumbbell lateral raises",
                "Dumbbell lateral raise",
                "Lateral raises + rear delt flyes"
            ]
        },
        "leg-curl": {
            "file": "leg-curl.webp",
            "label": "Leg Curl",
            "aliases": [
                "Leg curl",
                "Seated or lying leg curl"
            ]
        },
        "leg-extension": {
            "file": "leg-extension.webp",
            "label": "Leg Extension",
            "aliases": [
                "Leg extension"
            ]
        },
        "lunge-squat-complex": {
            "file": "lunge-squat-complex.webp",
            "label": "Lunge + Squat Complex",
            "aliases": [
                "Lunge + squat complex"
            ]
        },
        "machine-chest-press": {
            "file": "machine-chest-press.webp",
            "label": "Machine Chest Press",
            "aliases": [
                "Machine chest press"
            ]
        },
        "pallof-press": {
            "file": "pallof-press.webp",
            "label": "Pallof Press",
            "aliases": [
                "Pallof press or side plank",
                "Cable Pallof press"
            ]
        },
        "pike-push-ups": {
            "file": "pike-push-ups.webp",
            "label": "Pike Push-ups",
            "aliases": [
                "Pike push-ups"
            ]
        },
        "prone-towel-lat-pulldowns": {
            "file": "prone-towel-lat-pulldowns.webp",
            "label": "Prone Towel Lat Pull-downs",
            "aliases": [
                "Prone towel lat pull-downs"
            ]
        },
        "prone-y-t-w-raises": {
            "file": "prone-y-t-w-raises.webp",
            "label": "Prone Y-T-W Raises",
            "aliases": [
                "Prone Y-T-W raises"
            ]
        },
        "pull-ups": {
            "file": "pull-ups.webp",
            "label": "Pull-ups",
            "aliases": [
                "Pull-ups",
                "Pull-ups (bodyweight or assisted)",
                "Lightly weighted strict pull-ups",
                "Pull-ups or lat pulldown (volume)"
            ]
        },
        "push-up-shoulder-tap": {
            "file": "push-up-shoulder-tap.webp",
            "label": "Push-up to Shoulder Tap",
            "aliases": [
                "Push-up to shoulder tap"
            ]
        },
        "quiet-emom": {
            "file": "quiet-emom.webp",
            "label": "8-minute Quiet EMOM",
            "aliases": [
                "8-minute quiet EMOM"
            ]
        },
        "reverse-lunges": {
            "file": "reverse-lunges.webp",
            "label": "Reverse Lunges",
            "aliases": [
                "Reverse lunges"
            ]
        },
        "ring-rollouts": {
            "file": "ring-rollouts.webp",
            "label": "Gymnastic Ring Rollouts",
            "aliases": [
                "Gymnastic ring rollouts"
            ]
        },
        "ring-rows": {
            "file": "ring-rows.webp",
            "label": "Gymnastic Ring Rows",
            "aliases": [
                "Gymnastic ring rows (or single-arm DB row)",
                "Gymnastic ring row"
            ]
        },
        "romanian-deadlift": {
            "file": "romanian-deadlift.webp",
            "label": "Romanian Deadlift",
            "aliases": [
                "Romanian deadlift",
                "Romanian deadlift (barbell or dumbbell)",
                "Dumbbell Romanian deadlift"
            ]
        },
        "seated-calf-raise": {
            "file": "seated-calf-raise.webp",
            "label": "Seated Calf Raise",
            "aliases": [
                "Seated calf raise"
            ]
        },
        "side-plank": {
            "file": "side-plank.webp",
            "label": "Side Plank",
            "aliases": [
                "Side plank"
            ]
        },
        "single-leg-calf-raises": {
            "file": "single-leg-calf-raises.webp",
            "label": "Single-leg Calf Raises",
            "aliases": [
                "Single-leg calf raises"
            ]
        },
        "single-leg-glute-bridge": {
            "file": "single-leg-glute-bridge.webp",
            "label": "Single-leg Glute Bridge",
            "aliases": [
                "Single-leg glute bridge (or bed hip thrust)"
            ]
        },
        "slow-mountain-climbers": {
            "file": "slow-mountain-climbers.webp",
            "label": "Slow Mountain Climbers",
            "aliases": [
                "Slow mountain climbers"
            ]
        },
        "standing-calf-raise": {
            "file": "standing-calf-raise.webp",
            "label": "Standing Calf Raise",
            "aliases": [
                "Standing calf raise"
            ]
        },
        "tempo-air-squats": {
            "file": "tempo-air-squats.webp",
            "label": "Tempo Air Squats",
            "aliases": [
                "Tempo air squats"
            ]
        },
        "tempo-push-ups": {
            "file": "tempo-push-ups.webp",
            "label": "Tempo Push-ups",
            "aliases": [
                "Tempo push-ups",
                "Push-ups (or ring push-ups)"
            ]
        },
        "trap-bar-deadlift": {
            "file": "trap-bar-deadlift.webp",
            "label": "Trap-bar Deadlift",
            "aliases": [
                "Trap-bar deadlift"
            ]
        },
        "triceps-pushdown": {
            "file": "triceps-pushdown.webp",
            "label": "Triceps Pushdown",
            "aliases": [
                "Triceps pushdown",
                "Cable triceps pushdown"
            ]
        },
        "walking-lunge": {
            "file": "walking-lunge.webp",
            "label": "Walking Lunge",
            "aliases": [
                "Walking lunge or leg press",
                "Walking lunges",
                "Walking lunge (long stride, glute bias)"
            ]
        },
        "wall-sit-high-knee-march": {
            "file": "wall-sit-high-knee-march.webp",
            "label": "Wall Sit + High-knee March",
            "aliases": [
                "Quiet hotel finisher: wall sit + high-knee march"
            ]
        },
        "weighted-cable-crunch": {
            "file": "weighted-cable-crunch.webp",
            "label": "Weighted Cable Crunch",
            "aliases": [
                "Weighted cable crunch"
            ]
        },
        "assisted-dip": {
            "file": "assisted-dip.webp",
            "label": "Assisted Dip",
            "aliases": [
                "Band-assisted or assisted-machine dip",
                "Band-assisted or assisted-machine dip + top-support hold"
            ]
        },
        "band-assisted-muscle-up-negative": {
            "file": "band-assisted-muscle-up-negative.webp",
            "label": "Band-Assisted Muscle-Up Negative",
            "aliases": [
                "Muscle-up skill: explosive high pull-ups + band-assisted muscle-up negatives"
            ]
        },
        "cable-glute-kickback": {
            "file": "cable-glute-kickback.webp",
            "label": "Cable Glute Kickback",
            "aliases": [
                "Cable glute kickback"
            ]
        },
        "explosive-high-pull-ups": {
            "file": "explosive-high-pull-ups.webp",
            "label": "Explosive High Pull-ups",
            "aliases": [
                "Muscle-up skill: explosive high pull-ups"
            ]
        },
        "farmer-carry": {
            "file": "farmer-carry.webp",
            "label": "Farmer Carry",
            "aliases": [
                "Farmer carry"
            ]
        },
        "flat-dumbbell-bench-press": {
            "file": "flat-dumbbell-bench-press.webp",
            "label": "Flat Dumbbell Bench Press",
            "aliases": [
                "Flat dumbbell bench press"
            ]
        },
        "muscle-up-transition": {
            "file": "muscle-up-transition.webp",
            "label": "Muscle-Up Transition",
            "aliases": [
                "Muscle-up skill: transition drills"
            ]
        },
        "scapular-pull-ups": {
            "file": "scapular-pull-ups.webp",
            "label": "Scapular Pull-ups",
            "aliases": [
                "Scapular pull-ups"
            ]
        },
        "seated-dumbbell-shoulder-press": {
            "file": "seated-dumbbell-shoulder-press.webp",
            "label": "Seated Dumbbell Shoulder Press",
            "aliases": [
                "Seated dumbbell shoulder press"
            ]
        },
        "single-arm-dumbbell-row": {
            "file": "single-arm-dumbbell-row.webp",
            "label": "Single-Arm Dumbbell Row",
            "aliases": [
                "Single-arm dumbbell row"
            ]
        },
        "slow-dip-negatives": {
            "file": "slow-dip-negatives.webp",
            "label": "Slow Dip Negatives",
            "aliases": [
                "Slow dip negatives"
            ]
        },
        "step-up": {
            "file": "step-up.webp",
            "label": "Step-Up",
            "aliases": [
                "Step-up (knee-height box, glute bias)"
            ]
        },
        "zone-2-cardio": {
            "file": "zone-2-cardio.webp",
            "label": "Zone 2 Cardio",
            "aliases": [
                "Easy Zone 2 cardio"
            ]
        }
    },
    "byExactName": {
        "band-assisted or assisted-machine dip": "assisted-dip.webp",
        "band-assisted or assisted-machine dip + top-support hold": "assisted-dip.webp",
        "cable glute kickback": "cable-glute-kickback.webp",
        "dumbbell hammer curl + cable triceps pushdown superset": "hammer-curl.webp",
        "easy zone 2 cardio": "zone-2-cardio.webp",
        "farmer carry": "farmer-carry.webp",
        "flat dumbbell bench press": "flat-dumbbell-bench-press.webp",
        "muscle-up skill: explosive high pull-ups": "explosive-high-pull-ups.webp",
        "muscle-up skill: explosive high pull-ups + band-assisted muscle-up negatives": "band-assisted-muscle-up-negative.webp",
        "muscle-up skill: transition drills": "muscle-up-transition.webp",
        "push-ups (or ring push-ups)": "tempo-push-ups.webp",
        "scapular pull-ups": "scapular-pull-ups.webp",
        "seated dumbbell shoulder press": "seated-dumbbell-shoulder-press.webp",
        "single-arm dumbbell row": "single-arm-dumbbell-row.webp",
        "slow dip negatives": "slow-dip-negatives.webp",
        "step-up (knee-height box, glute bias)": "step-up.webp",
        "45-degree back extension (glute-biased)": "back-extension-45.webp",
        "8-minute quiet emom": "quiet-emom.webp",
        "back squat": "back-squat.webp",
        "barbell bench press": "barbell-bench-press.webp",
        "barbell hip thrust": "hip-thrust.webp",
        "bulgarian split squat": "bulgarian-split-squat.webp",
        "bulgarian split squats": "bulgarian-split-squat.webp",
        "cable external rotation": "cable-external-rotation.webp",
        "cable face pulls": "face-pulls.webp",
        "cable pallof press": "pallof-press.webp",
        "cable triceps pushdown": "triceps-pushdown.webp",
        "chest-supported or barbell row": "chest-supported-row.webp",
        "chest-supported or seated cable row": "chest-supported-row.webp",
        "close-grip push-ups (or desk triceps extensions)": "close-grip-push-ups.webp",
        "dead bug or curl-up": "dead-bug.webp",
        "dumbbell hammer curls": "hammer-curl.webp",
        "dumbbell lateral raises": "lateral-raise.webp",
        "dumbbell push press (or seated overhead press)": "dumbbell-push-press.webp",
        "ez-bar curl": "ez-bar-curl.webp",
        "face pulls": "face-pulls.webp",
        "gymnastic ring rollouts": "ring-rollouts.webp",
        "gymnastic ring rows (or single-arm db row)": "ring-rows.webp",
        "hammer curl": "hammer-curl.webp",
        "hanging knee raise or cable crunch": "hanging-knee-raise.webp",
        "hanging leg raises": "hanging-leg-raises.webp",
        "hip abduction machine": "hip-abduction-machine.webp",
        "hip thrust": "hip-thrust.webp",
        "hollow-body hold": "hollow-body-hold.webp",
        "incline dumbbell press": "incline-dumbbell-press.webp",
        "kettlebell or dumbbell goblet squat": "goblet-squat.webp",
        "landmine press": "landmine-press.webp",
        "lat pulldown or assisted pull-up": "lat-pulldown.webp",
        "lateral raise": "lateral-raise.webp",
        "lateral raises + rear delt flyes": "lateral-raise.webp",
        "leg curl": "leg-curl.webp",
        "leg extension": "leg-extension.webp",
        "lunge + squat complex": "lunge-squat-complex.webp",
        "machine chest press": "machine-chest-press.webp",
        "neutral-grip lat pulldown": "lat-pulldown.webp",
        "pallof press or side plank": "pallof-press.webp",
        "pike push-ups": "pike-push-ups.webp",
        "prone towel lat pull-downs": "prone-towel-lat-pulldowns.webp",
        "prone y-t-w raises": "prone-y-t-w-raises.webp",
        "pull-ups": "pull-ups.webp",
        "pull-ups (bodyweight or assisted)": "pull-ups.webp",
        "push-up to shoulder tap": "push-up-shoulder-tap.webp",
        "quiet hotel finisher: wall sit + high-knee march": "wall-sit-high-knee-march.webp",
        "reverse lunges": "reverse-lunges.webp",
        "romanian deadlift": "romanian-deadlift.webp",
        "romanian deadlift (barbell or dumbbell)": "romanian-deadlift.webp",
        "seated calf raise": "seated-calf-raise.webp",
        "seated or lying leg curl": "leg-curl.webp",
        "side plank": "side-plank.webp",
        "single-leg calf raises": "single-leg-calf-raises.webp",
        "single-leg glute bridge (or bed hip thrust)": "single-leg-glute-bridge.webp",
        "slow mountain climbers": "slow-mountain-climbers.webp",
        "standing calf raise": "standing-calf-raise.webp",
        "tempo air squats": "tempo-air-squats.webp",
        "tempo push-ups": "tempo-push-ups.webp",
        "trap-bar deadlift": "trap-bar-deadlift.webp",
        "triceps pushdown": "triceps-pushdown.webp",
        "walking lunge or leg press": "walking-lunge.webp",
        "walking lunges": "walking-lunge.webp",
        "weighted cable crunch": "weighted-cable-crunch.webp"
    }
};

    const ASSET_DIR = "assets/exercises/";
    const ASSET_VERSION = "anime2";

    function exactKey(name) {
        return String(name || "").trim().toLowerCase();
    }

    function stemWord(word) {
        if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss") && !word.endsWith("us")) {
            return word.slice(0, -1);
        }
        return word;
    }

    function normalizeName(name) {
        return exactKey(name)
            .replace(/\([^)]*\)/g, " ")
            .replace(/[:/,+&]/g, " ")
            .replace(/[^a-z0-9\s-]/g, " ")
            .replace(/-/g, " ")
            .split(/\s+/)
            .filter(Boolean)
            .map(stemWord)
            .join(" ");
    }

    function visualFromFile(file) {
        const clean = String(file || "").split("?")[0];
        const slug = clean.replace(/\.webp$/i, "");
        const meta = LOOKUP.exercises[slug] || {};
        return {
            src: ASSET_DIR + (meta.file || clean) + "?v=" + ASSET_VERSION,
            label: meta.label || slug,
            slug: slug
        };
    }

    const byExact = new Map();
    const byNormalized = new Map();
    const normalizedKeys = [];

    function remember(name, file) {
        if (!name || !file) return;
        const visual = visualFromFile(file);
        const exact = exactKey(name);
        if (exact && !byExact.has(exact)) byExact.set(exact, visual);
        const normalized = normalizeName(name);
        if (normalized && !byNormalized.has(normalized)) {
            byNormalized.set(normalized, visual);
            normalizedKeys.push(normalized);
        }
    }

    Object.keys(LOOKUP.byExactName).forEach((name) => {
        remember(name, LOOKUP.byExactName[name]);
    });

    Object.keys(LOOKUP.exercises).forEach((slug) => {
        const meta = LOOKUP.exercises[slug] || {};
        remember(slug.replace(/-/g, " "), meta.file);
        remember(meta.label, meta.file);
        (meta.aliases || []).forEach((alias) => remember(alias, meta.file));
    });

    normalizedKeys.sort((a, b) => b.length - a.length);

    function lookupNormalized(name) {
        const normalized = normalizeName(name);
        if (!normalized) return null;
        if (byNormalized.has(normalized)) return byNormalized.get(normalized);

        const beforeOr = normalizeName(String(name || "").split(/\s+or\s+/i)[0]);
        if (beforeOr && byNormalized.has(beforeOr)) return byNormalized.get(beforeOr);

        for (let i = 0; i < normalizedKeys.length; i += 1) {
            const key = normalizedKeys[i];
            if (key.split(" ").length < 2 && key.length < 10) continue;
            if (normalized === key) return byNormalized.get(key);
            if (normalized.startsWith(key + " ") || normalized.endsWith(" " + key) || normalized.includes(" " + key + " ")) {
                return byNormalized.get(key);
            }
        }
        return null;
    }

    const NO_VISUAL = new Set([]);

    function lookup(name) {
        const exact = byExact.get(exactKey(name));
        if (exact) return { src: exact.src, label: exact.label, slug: exact.slug };
        if (NO_VISUAL.has(exactKey(name))) return null;
        const stripped = exactKey(name).replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
        if (stripped && byExact.has(stripped)) {
            const hit = byExact.get(stripped);
            return { src: hit.src, label: hit.label, slug: hit.slug };
        }
        const fallback = lookupNormalized(name);
        if (!fallback) return null;
        return { src: fallback.src, label: fallback.label, slug: fallback.slug };
    }

    const api = {
        lookup: lookup,
        resolve: lookup,
        normalizeName: normalizeName,
        byExactName: LOOKUP.byExactName,
        exercises: LOOKUP.exercises
    };

    root.BroExerciseVisuals = api;
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    }
})(typeof globalThis !== "undefined" ? globalThis : this);
