export const LB_PER_KG = 2.2046226218;
export const CM_PER_IN = 2.54;

const PREFS_KEY = "broscience.prefs";

export function round1(n) {
    return Math.round(Number(n) * 10) / 10;
}

export function kgToLb(kg) {
    return Number(kg) * LB_PER_KG;
}

export function lbToKg(lb) {
    return Number(lb) / LB_PER_KG;
}

export function cmToInches(cm) {
    return Number(cm) / CM_PER_IN;
}

export function inchesToCm(inches) {
    return Number(inches) * CM_PER_IN;
}

function readSaved() {
    try {
        const data = JSON.parse(localStorage.getItem(PREFS_KEY));
        return data && typeof data === "object" ? data : {};
    } catch (err) {
        return {};
    }
}

function cleanGender(value) {
    return value === "bro" || value === "brodette" ? value : null;
}

function cleanUnits(value) {
    return value === "metric" || value === "imperial" ? value : null;
}

export function getPrefs() {
    const saved = readSaved();
    let gender = saved.gender || null;
    let units = saved.units || null;
    try {
        gender = sessionStorage.getItem("gender") || gender;
        units = sessionStorage.getItem("units") || units;
    } catch (err) {
        /* sessionStorage can be blocked; the saved prefs still apply. */
    }
    return { gender: cleanGender(gender), units: cleanUnits(units) };
}

export function setPref(partial) {
    const next = { ...getPrefs(), ...partial };
    next.gender = cleanGender(next.gender);
    next.units = cleanUnits(next.units);
    try {
        if (partial.gender) sessionStorage.setItem("gender", next.gender || "");
        if (partial.units) sessionStorage.setItem("units", next.units || "");
    } catch (err) {
        /* ignore */
    }
    try {
        localStorage.setItem(PREFS_KEY, JSON.stringify({
            gender: next.gender,
            units: next.units
        }));
    } catch (err) {
        /* ignore */
    }
    return next;
}

export function getUnits() {
    return getPrefs().units === "imperial" ? "imperial" : "metric";
}

export function weightLabel(units = getUnits()) {
    return units === "imperial" ? "lb" : "kg";
}

export function preferredSex() {
    try {
        const saved = sessionStorage.getItem("calcSex");
        if (saved === "male" || saved === "female") return saved;
    } catch (err) {
        /* ignore */
    }
    const gender = getPrefs().gender;
    if (gender === "brodette") return "female";
    if (gender === "bro") return "male";
    return "";
}

export function rememberSex(sex) {
    if (sex !== "male" && sex !== "female") return;
    try {
        sessionStorage.setItem("calcSex", sex);
    } catch (err) {
        /* ignore */
    }
}

export function mountUnitToggle(el, onChange) {
    if (!el) return;
    el.innerHTML = `
        <div class="unit-toggle" role="group" aria-label="Units">
            <button type="button" class="chip" data-unit="metric">Metric</button>
            <button type="button" class="chip" data-unit="imperial">Imperial</button>
        </div>
    `;
    const paint = () => {
        const units = getUnits();
        el.querySelectorAll("[data-unit]").forEach((btn) => {
            const on = btn.dataset.unit === units;
            btn.setAttribute("aria-pressed", on ? "true" : "false");
        });
    };
    el.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-unit]");
        if (!btn || btn.dataset.unit === getUnits()) return;
        setPref({ units: btn.dataset.unit });
        paint();
        if (onChange) onChange(getUnits());
    });
    paint();
}
