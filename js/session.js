import { getPrefs, setPref } from "./units.js";

const modal = document.getElementById("entryModal");
if (modal) {
    const broBtn = document.getElementById("broBtn");
    const brodetteBtn = document.getElementById("brodetteBtn");
    const metricBtn = document.getElementById("metricBtn");
    const imperialBtn = document.getElementById("imperialBtn");
    const anonBtn = document.getElementById("anonBtn");
    const modalError = document.getElementById("modalError");
    const genderBtns = [broBtn, brodetteBtn];
    const unitBtns = [metricBtn, imperialBtn];

    const prefs = getPrefs();
    let selectedGender = prefs.gender;
    let selectedUnits = prefs.units;

    function selectKey(button, group) {
        group.forEach((btn) => {
            if (!btn) return;
            btn.classList.remove("selected");
            btn.setAttribute("aria-pressed", "false");
        });
        if (!button) return;
        button.classList.add("selected");
        button.setAttribute("aria-pressed", "true");
    }

    function showError(message) {
        if (!modalError) return;
        modalError.hidden = !message;
        modalError.textContent = message || "";
    }

    if (selectedGender === "bro") selectKey(broBtn, genderBtns);
    if (selectedGender === "brodette") selectKey(brodetteBtn, genderBtns);
    if (selectedUnits === "metric") selectKey(metricBtn, unitBtns);
    if (selectedUnits === "imperial") selectKey(imperialBtn, unitBtns);

    if (selectedGender && selectedUnits) {
        modal.style.display = "none";
    }

    broBtn?.addEventListener("click", () => {
        selectKey(broBtn, genderBtns);
        selectedGender = "bro";
        setPref({ gender: "bro" });
        showError("");
    });

    brodetteBtn?.addEventListener("click", () => {
        selectKey(brodetteBtn, genderBtns);
        selectedGender = "brodette";
        setPref({ gender: "brodette" });
        showError("");
    });

    metricBtn?.addEventListener("click", () => {
        selectKey(metricBtn, unitBtns);
        selectedUnits = "metric";
        setPref({ units: "metric" });
        showError("");
    });

    imperialBtn?.addEventListener("click", () => {
        selectKey(imperialBtn, unitBtns);
        selectedUnits = "imperial";
        setPref({ units: "imperial" });
        showError("");
    });

    anonBtn?.addEventListener("click", () => {
        if (!selectedGender || !selectedUnits) {
            showError("Choose identity and units first.");
            return;
        }
        setPref({ gender: selectedGender, units: selectedUnits });
        showError("");
        modal.style.display = "none";
    });
}
