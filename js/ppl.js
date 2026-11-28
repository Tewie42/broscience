export function epley1RM(weight, reps) {
    return Number(weight) * (1 + (Number(reps) / 30));
}

function workingLoad(percent, oneRM) {
    const max = Number(oneRM);
    if (!Number.isFinite(max)) return "—";
    return Math.round(max * percent);
}

export function generatePPLWorkout(sex, strengthProfile) {
    const bench1RM = strengthProfile.bench1RM;
    const squat1RM = strengthProfile.squat1RM;
    const dead1RM = strengthProfile.dead1RM;
    const isFemale = sex === "female";

    const pushVolume = isFemale ? 3 : 4;
    const pullVolume = isFemale ? 3 : 4;
    const legVolume = isFemale ? 5 : 4;

    const push = [
        { name: "Bench Press", load: workingLoad(0.70, bench1RM), reps: 8, sets: pushVolume },
        { name: "Incline Dumbbell Press", load: "RPE 7", reps: 10, sets: pushVolume },
        { name: "Shoulder Press", load: "RPE 7", reps: 8, sets: pushVolume },
        { name: "Lateral Raises", load: "Light", reps: 15, sets: pushVolume + 1 },
        { name: "Tricep Pushdowns", load: "Moderate", reps: 12, sets: pushVolume }
    ];

    const pull = [
        // Row is a pull. The old generator used the bench max here.
        { name: "Barbell Row", load: workingLoad(0.50, dead1RM), reps: 8, sets: pullVolume },
        { name: "Lat Pulldown", load: "RPE 7", reps: 10, sets: pullVolume },
        { name: "Seated Cable Row", load: "RPE 7", reps: 10, sets: pullVolume },
        { name: "Face Pulls", load: "Light", reps: 15, sets: pullVolume + 1 },
        { name: "Bicep Curls", load: "Moderate", reps: 12, sets: pullVolume }
    ];

    const legs = isFemale
        ? [
            { name: "Back Squat", load: workingLoad(0.70, squat1RM), reps: 8, sets: legVolume },
            { name: "Hip Thrust", load: workingLoad(0.75, dead1RM), reps: 10, sets: legVolume + 1 },
            { name: "Romanian Deadlift", load: workingLoad(0.60, dead1RM), reps: 10, sets: legVolume },
            { name: "Bulgarian Split Squat", load: "Bodyweight/Light", reps: 12, sets: legVolume },
            { name: "Glute Kickbacks", load: "Light", reps: 15, sets: legVolume + 1 }
        ]
        : [
            { name: "Back Squat", load: workingLoad(0.75, squat1RM), reps: 6, sets: legVolume },
            { name: "Deadlift", load: workingLoad(0.70, dead1RM), reps: 5, sets: legVolume - 1 },
            { name: "Leg Press", load: "Heavy", reps: 10, sets: legVolume },
            { name: "Hamstring Curls", load: "Moderate", reps: 12, sets: legVolume },
            { name: "Calf Raises", load: "Moderate", reps: 15, sets: legVolume }
        ];

    return { push, pull, legs };
}

export function generateWorkout(split, sex, strengthProfile) {
    const ppl = generatePPLWorkout(sex, strengthProfile);
    if (split === "upperlower") {
        return [
            { id: "upper", title: "Upper", exercises: [...ppl.push, ...ppl.pull] },
            { id: "lower", title: "Lower", exercises: ppl.legs }
        ];
    }
    if (split === "frontback") {
        const frontLegs = ppl.legs.filter((ex) => /squat|leg press|calf/i.test(ex.name));
        const backLegs = ppl.legs.filter((ex) => /deadlift|hip|hamstring|glute/i.test(ex.name));
        return [
            {
                id: "front",
                title: "Front",
                exercises: [...ppl.push.filter((ex) => !/tricep/i.test(ex.name)), ...frontLegs]
            },
            { id: "back", title: "Back", exercises: [...ppl.pull, ...backLegs] }
        ];
    }
    if (split === "fullbody") {
        return [{
            id: "full",
            title: "Full body",
            exercises: [ppl.push[0], ppl.pull[0], ppl.legs[0], ppl.push[3], ppl.pull[4]].filter(Boolean)
        }];
    }
    return [
        { id: "push", title: "Push", exercises: ppl.push },
        { id: "pull", title: "Pull", exercises: ppl.pull },
        { id: "legs", title: "Legs", exercises: ppl.legs }
    ];
}
