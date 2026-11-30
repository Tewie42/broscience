import { esc } from "./html.js";

const LINKS = [
    { href: "index.html", label: "Home" },
    { href: "programme.html", label: "My Programme" },
    { href: "program.html", label: "Program Builder" },
    { href: "training-tracker.html", label: "Training Tracker" },
    { href: "calorie.html", label: "Calorie Calculator" },
    { href: "macros.html", label: "Macro Calculator" },
    { href: "coming-soon.html?page=chatroom", label: "Chatroom" },
    { href: "coming-soon.html?page=memes", label: "Memes" },
    { href: "coming-soon.html?page=profile", label: "Profile" }
];

const AUTH = [
    { href: "coming-soon.html?page=login", label: "Log In" },
    { href: "coming-soon.html?page=signup", label: "Sign Up" }
];

function currentFile() {
    const path = location.pathname;
    if (path.endsWith("/")) return "index.html";
    const name = path.split("/").pop();
    return name || "index.html";
}

function isCurrent(href) {
    const url = new URL(href, location.href);
    const linkName = url.pathname.split("/").pop() || "index.html";
    if (linkName !== currentFile()) return false;
    if (linkName === "coming-soon.html") {
        const here = new URLSearchParams(location.search).get("page");
        return url.searchParams.get("page") === here;
    }
    return true;
}

function linkHtml(item) {
    const current = isCurrent(item.href);
    return `<a class="nav-btn${current ? " active" : ""}" href="${esc(item.href)}"${current ? " aria-current=\"page\"" : ""}>${esc(item.label)}</a>`;
}

const root = document.querySelector("[data-nav]");
if (root) {
    root.innerHTML = `
        <a class="logo" href="index.html">BROSCIENCE</a>
        ${LINKS.map(linkHtml).join("")}
        <div class="auth-section">
            ${AUTH.map(linkHtml).join("")}
        </div>
    `;
}
