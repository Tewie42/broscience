import { inchesToCm, lbToKg, rememberSex } from "./units.js";

export const ACTIVITY_LEVELS = [
    {
        id: "sedentary",
        label: "Sedentary",
        factor: 1.2,
        description: "Little to no exercise, about 1,000–2,500 steps a day"
    },
    {
        id: "light",
        label: "Lightly active",
        factor: 1.375,
        description: "Light exercise (about 30 min) 1–3 days a week, and 2,500–5,000 steps a day"
    },
    {
        id: "moderate",
        label: "Moderately active",
        factor: 1.55,
        description: "Moderate exercise (about 45 min) 3–5 days a week, and 2,500–5,000 steps a day"
    },
    {
        id: "very",
        label: "Very active",
        factor: 1.725,
        description: "Hard exercise (60+ min) 6–7 days a week, and 5,000–8,000 steps a day"
    },
    {
        id: "extreme",
        label: "Extremely active",
        factor: 1.9,
        description: "Physical job or intense training (90+ min) 6–7 days a week, and 8,000+ steps a day"
    }
];

const ACTIVITY_BY_ID = new Map(ACTIVITY_LEVELS.map((level) => [level.id, level]));

export function mifflinStJeor({ sex, kg, cm, age }) {
    const base = (10 * kg) + (6.25 * cm) - (5 * age);
    return sex === "male" ? base + 5 : base - 161;
}

export function computePlan(input) {
    const sex = input.sex === "female" ? "female" : input.sex === "male" ? "male" : "";
    const age = Number(input.age);
    const units = input.units === "imperial" ? "imperial" : "metric";
    const activity = ACTIVITY_BY_ID.get(input.activity);

    let kg;
    let cm;
    let goalKg;
    if (units === "imperial") {
        const pounds = Number(input.weight);
        const goalPounds = Number(input.goal);
        const feet = Number(input.heightFt || 0);
        const inches = Number(input.heightIn || 0);
        kg = lbToKg(pounds);
        goalKg = lbToKg(goalPounds);
        cm = inchesToCm((feet * 12) + inches);
    } else {
        kg = Number(input.weight);
        goalKg = Number(input.goal);
        cm = Number(input.heightCm);
    }

    if (!sex) return { error: "Choose male or female. The formula uses that for its constant." };
    if (!Number.isFinite(age) || age < 13 || age > 100) {
        return { error: "Enter an age between 13 and 100." };
    }
    if (!Number.isFinite(cm) || cm < 120 || cm > 230) {
        return { error: "Enter a height between 120 and 230 cm (about 3 ft 11 in to 7 ft 6 in)." };
    }
    if (!Number.isFinite(kg) || kg < 30 || kg > 300) {
        return { error: "Enter a body weight between 30 and 300 kg (about 66 to 660 lb)." };
    }
    if (!Number.isFinite(goalKg) || goalKg < 30 || goalKg > 300) {
        return { error: "Enter a goal weight between 30 and 300 kg (about 66 to 660 lb)." };
    }
    if (!activity) return { error: "Choose an activity level." };

    const bmr = mifflinStJeor({ sex, kg, cm, age });
    const tdee = bmr * activity.factor;
    let direction = "maintain";
    let target = tdee;
    if (goalKg < kg - 0.05) {
        direction = "lose";
        target = tdee - 400;
    } else if (goalKg > kg + 0.05) {
        direction = "gain";
        target = tdee + 300;
    }

    const protein = goalKg * 2.2;
    const fat = kg * 0.5;
    const used = (protein * 4) + (fat * 9);
    let carbs = (target - used) / 4;
    const carbsClamped = carbs < 0;
    if (carbsClamped) carbs = 0;

    let weeks = null;
    const dailyDelta = Math.abs(tdee - target);
    const kgDifference = Math.abs(kg - goalKg);
    if (direction !== "maintain" && dailyDelta > 0) {
        weeks = ((7700 * kgDifference) / dailyDelta) / 7;
    }

    return {
        error: null,
        sex,
        age,
        kg,
        cm,
        goalKg,
        activity,
        bmr,
        tdee,
        target,
        direction,
        protein,
        fat,
        carbs,
        carbsClamped,
        weeks
    };
}

export function rememberFormSex(sex) {
    rememberSex(sex);
}
