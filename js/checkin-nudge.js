import { checkinDue, dismissCheckinNudge, loadCheckins, loadIntake, nudgeDismissedToday } from "./intake.js";

function currentFile() {
    const path = location.pathname;
    if (path.endsWith("/")) return "index.html";
    return path.split("/").pop() || "index.html";
}

function ensureNudgeCss() {
    if (document.querySelector('link[href="css/onboarding.css"]')) return;
    if (!document.querySelector('link[href="css/set-display.css"]')) {
        const font = document.createElement("link");
        font.rel = "stylesheet";
        font.href = "css/set-display.css";
        document.head.append(font);
    }
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "css/onboarding.css";
    document.head.append(link);
}

export async function mountCheckinNudge() {
    if (currentFile() === "onboarding.html" || currentFile() === "login.html" || currentFile() === "signup.html") return;
    if (nudgeDismissedToday()) return;
    try {
        const { user, intake } = await loadIntake();
        if (!user) return;
        const { checkins } = await loadCheckins();
        if (!checkinDue(intake, checkins)) return;
        if (document.querySelector("[data-checkin-nudge]")) return;
        ensureNudgeCss();
        const banner = document.createElement("div");
        banner.className = "checkin-nudge";
        banner.dataset.checkinNudge = "1";
        const text = document.createElement("p");
        text.textContent = "Weekly check-in is due. Log this week's bodyweight when you have a minute.";
        const go = document.createElement("a");
        go.className = "chip";
        go.href = "onboarding.html#checkin";
        go.textContent = "Log check-in";
        const later = document.createElement("button");
        later.type = "button";
        later.className = "chip";
        later.textContent = "Later";
        later.addEventListener("click", () => {
            dismissCheckinNudge();
            banner.remove();
        });
        banner.append(text, go, later);
        const page = document.querySelector("main.page") || document.body;
        page.insertBefore(banner, page.firstChild);
    } catch (err) {
        /* Nudge stays off if intake cannot load. */
    }
}
