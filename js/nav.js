import { esc } from "./html.js";
import { getSupabase, isCommunityConfigured } from "./supabase-client.js";
import { mountCheckinNudge } from "./checkin-nudge.js";

const LINKS = [
    { href: "index.html", label: "Home" },
    { href: "programme.html", label: "My Programme" },
    { href: "library.html", label: "Library" },
    { href: "program.html", label: "Program Builder" },
    { href: "training-tracker.html", label: "Training Tracker" },
    { href: "hall-of-fame.html", label: "Hall of Fame" },
    { href: "calorie.html", label: "Calorie Calculator" },
    { href: "macros.html", label: "Macro Calculator" },
    { href: "onboarding.html", label: "Check-in" },
    { href: "chat.html", label: "Chatroom" },
    { href: "memes.html", label: "Memes" },
    { href: "profile.html", label: "Profile" }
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
    return linkName === currentFile();
}

function linkHtml(item) {
    const current = isCurrent(item.href);
    return `<a class="nav-btn${current ? " active" : ""}" href="${esc(item.href)}"${current ? " aria-current=\"page\"" : ""}>${esc(item.label)}</a>`;
}

function authHtml(session) {
    if (!session) {
        return `
            <a class="nav-btn${isCurrent("login.html") ? " active" : ""}" href="login.html">Log In</a>
            <a class="nav-btn${isCurrent("signup.html") ? " active" : ""}" href="signup.html">Sign Up</a>
        `;
    }
    return `
        <span class="nav-user" data-who></span>
        <button class="nav-btn" type="button" data-logout>Log out</button>
    `;
}

async function labelFor(supabase, session) {
    const fallback = session.user.email || "Account";
    try {
        const { data, error } = await supabase
            .from("profiles")
            .select("username, display_name")
            .eq("id", session.user.id)
            .maybeSingle();
        if (error || !data) return fallback;
        return data.display_name || data.username || fallback;
    } catch (err) {
        return fallback;
    }
}

const root = document.querySelector("[data-nav]");
if (root) {
    let session = null;
    let label = "";

    const paint = () => {
        const open = document.body.classList.contains("nav-open");
        root.innerHTML = `
            <div class="nav-bar">
                <a class="logo" href="index.html">BROSCIENCE</a>
                <button type="button" class="nav-toggle" aria-expanded="${open ? "true" : "false"}" aria-controls="nav-panel">${open ? "Close" : "Menu"}</button>
            </div>
            <div id="nav-panel" class="nav-panel">
                ${LINKS.map(linkHtml).join("")}
                <div class="auth-section">${authHtml(session)}</div>
            </div>
        `;
        const who = root.querySelector("[data-who]");
        if (who) who.textContent = label;
    };

    root.addEventListener("click", async (event) => {
        const toggle = event.target.closest(".nav-toggle");
        if (toggle) {
            const open = document.body.classList.toggle("nav-open");
            toggle.setAttribute("aria-expanded", open ? "true" : "false");
            toggle.textContent = open ? "Close" : "Menu";
            return;
        }
        if (event.target.closest("a")) document.body.classList.remove("nav-open");
        const button = event.target.closest("[data-logout]");
        if (!button) return;
        event.preventDefault();
        document.body.classList.remove("nav-open");
        try {
            const supabase = await getSupabase();
            if (supabase) await supabase.auth.signOut();
        } catch (err) {
            /* Still leave the page signed out locally if the request failed. */
        }
        window.location.href = "index.html";
    });

    paint();

    if (isCommunityConfigured()) {
        getSupabase().then(async (supabase) => {
            if (!supabase) return;
            const { data } = await supabase.auth.getSession();
            session = data.session;
            label = session ? await labelFor(supabase, session) : "";
            paint();
            mountCheckinNudge();
            supabase.auth.onAuthStateChange(async (_event, next) => {
                session = next;
                label = next ? await labelFor(supabase, next) : "";
                paint();
                mountCheckinNudge();
            });
        }).catch(() => {
            /* Nav stays on the logged-out links. */
        });
    }
}
