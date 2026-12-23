import {
    communityError,
    getSupabase,
    isCommunityConfigured,
    pageUrl,
    safeProjectUrl,
    setupMessage
} from "./supabase-client.js";
import { compressImage } from "./images.js";
import { generateStrongPassword } from "./password.js";
import { getPrefs, setPref } from "./units.js";
import { afterAuthHref, checkinDue, loadCheckins, loadIntake } from "./intake.js";

const USERNAME = /^[A-Za-z0-9_]{3,20}$/;

function panel(text) {
    const node = document.createElement("p");
    node.className = "panel";
    node.textContent = text;
    return node;
}

function field(label, input) {
    const wrap = document.createElement("label");
    wrap.className = "field";
    const span = document.createElement("span");
    span.textContent = label;
    wrap.append(span, input);
    return wrap;
}

function input(type, name, autocomplete) {
    const node = document.createElement("input");
    node.type = type;
    node.name = name;
    node.autocomplete = autocomplete;
    node.required = true;
    return node;
}

function button(label) {
    const node = document.createElement("button");
    node.className = "primary";
    node.type = "submit";
    node.textContent = label;
    return node;
}

function statusNode() {
    const node = document.createElement("p");
    node.className = "error";
    node.hidden = true;
    return node;
}

function show(status, message) {
    status.hidden = !message;
    status.textContent = message || "";
}

function linkLine(href, label) {
    const p = document.createElement("p");
    const a = document.createElement("a");
    a.href = href;
    a.textContent = label;
    p.append(a);
    return p;
}

function eyeIcon(hidden) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "22");
    svg.setAttribute("height", "22");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("fill", "currentColor");
    path.setAttribute("d", hidden
        ? "M3.3 2.3 2 3.6l3.2 3.2A12.6 12.6 0 0 0 1 12c1.8 4.2 6.1 7 11 7 2 0 3.9-.5 5.6-1.4l3.1 3.1 1.3-1.3L3.3 2.3zM12 17c-3.7 0-7-2.2-8.6-5 .7-1.2 1.7-2.3 2.9-3.1l2.1 2.1A4 4 0 0 0 12 16c.4 0 .8 0 1.1-.1l1.6 1.6c-.8.3-1.7.5-2.7.5zm9.6-2.2-1.5-1.5c.6-.7 1.1-1.5 1.5-2.3-1.6-2.8-4.9-5-8.6-5-.7 0-1.3.1-1.9.2l-1.7-1.7C10.2 4.2 11.1 4 12 4c4.9 0 9.2 2.8 11 7-.5 1.2-1.2 2.3-2 3.3z"
        : "M12 5C7.1 5 2.8 7.8 1 12c1.8 4.2 6.1 7 11 7s9.2-2.8 11-7c-1.8-4.2-6.1-7-11-7zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8z");
    svg.append(path);
    return svg;
}

let passwordHintId = 0;
let passwordFieldId = 0;
const passwordVisibility = new WeakMap();

function preparePasswordInput(node) {
    node.spellcheck = false;
    node.autocapitalize = "off";
    node.classList.add("password-input");
}

function withPasswordToggle(input) {
    preparePasswordInput(input);
    if (!input.id) {
        input.id = `password-field-${passwordFieldId}`;
        passwordFieldId += 1;
    }

    const wrap = document.createElement("div");
    wrap.className = "password-wrap";

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "password-toggle";
    toggle.setAttribute("aria-controls", input.id);

    const setVisible = (shown) => {
        const start = input.selectionStart;
        const end = input.selectionEnd;
        input.type = shown ? "text" : "password";
        toggle.setAttribute("aria-pressed", shown ? "true" : "false");
        toggle.setAttribute("aria-label", shown ? "Hide password" : "Show password");
        toggle.replaceChildren(eyeIcon(!shown));
        if (document.activeElement === input && start != null) {
            try {
                input.setSelectionRange(start, end);
            } catch (err) {
                // Some browsers block selection on password inputs.
            }
        }
    };

    toggle.addEventListener("click", (event) => {
        setVisible(input.type === "password");
        // Pointer users can keep typing. Keyboard users stay on the toggle.
        if (event.detail !== 0) input.focus();
    });

    setVisible(false);
    passwordVisibility.set(input, setVisible);
    wrap.append(input, toggle);
    return wrap;
}

function passwordField(label, input) {
    const wrap = document.createElement("div");
    wrap.className = "field";
    if (!input.id) {
        input.id = `password-field-${passwordFieldId}`;
        passwordFieldId += 1;
    }
    const lab = document.createElement("label");
    lab.htmlFor = input.id;
    lab.textContent = label;
    wrap.append(lab, withPasswordToggle(input));
    return wrap;
}

function passwordTools(inputs) {
    inputs.forEach((node) => {
        preparePasswordInput(node);
        if (!node.autocomplete) node.autocomplete = "new-password";
    });

    const wrap = document.createElement("div");
    wrap.className = "password-tools";
    const hintId = `password-hint-${passwordHintId}`;
    passwordHintId += 1;

    const suggest = document.createElement("button");
    suggest.type = "button";
    suggest.className = "chip suggest-password";
    suggest.textContent = "Suggest strong password";

    const hint = document.createElement("p");
    hint.className = "fine password-hint";
    hint.id = hintId;
    hint.textContent = "Save it in your password manager. This page does not store it.";

    const actions = document.createElement("div");
    actions.className = "password-actions";
    actions.hidden = true;

    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "chip";
    copy.textContent = "Copy";

    const live = document.createElement("p");
    live.className = "password-live";
    live.setAttribute("aria-live", "polite");

    const setVisible = (shown) => {
        inputs.forEach((node) => {
            const reveal = passwordVisibility.get(node);
            if (reveal) reveal(shown);
            else node.type = shown ? "text" : "password";
        });
    };

    suggest.addEventListener("click", () => {
        const value = generateStrongPassword();
        inputs.forEach((node) => {
            node.value = value;
        });
        actions.hidden = false;
        setVisible(true);
        live.textContent = "";
    });

    copy.addEventListener("click", async () => {
        const value = inputs[0].value;
        if (!value) return;
        let copied = false;
        try {
            await navigator.clipboard.writeText(value);
            copied = true;
        } catch (err) {
            copied = false;
        }
        live.textContent = copied ? "Copied" : "Could not copy. Select the password and copy it.";
        if (copied) {
            window.setTimeout(() => {
                if (live.textContent === "Copied") live.textContent = "";
            }, 2000);
        }
    });

    inputs.forEach((node) => {
        const described = node.getAttribute("aria-describedby");
        node.setAttribute("aria-describedby", described ? `${described} ${hintId}` : hintId);
    });

    actions.append(copy, live);
    wrap.append(suggest, hint, actions);
    return wrap;
}

async function init() {
    const root = document.getElementById("authApp");
    if (!root) return;
    if (!isCommunityConfigured()) {
        root.append(panel(setupMessage()));
        return;
    }
    let supabase;
    try {
        supabase = await getSupabase();
    } catch (err) {
        root.append(panel(setupMessage()));
        return;
    }
    if (!supabase) {
        root.append(panel(setupMessage()));
        return;
    }
    const mode = root.dataset.mode;
    try {
        if (mode === "signup") renderSignup(root, supabase);
        else if (mode === "profile") await renderProfile(root, supabase);
        else await renderLogin(root, supabase);
    } catch (err) {
        root.append(panel(setupMessage()));
    }
}

async function renderLogin(root, supabase) {
    const form = document.createElement("form");
    form.className = "card";
    const email = input("email", "email", "username");
    const password = input("password", "password", "current-password");
    password.minLength = 8;
    const status = statusNode();
    form.append(field("Email", email), passwordField("Password", password), button("Log in"), status);
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        show(status, "");
        const { error } = await supabase.auth.signInWithPassword({
            email: email.value.trim(),
            password: password.value
        });
        if (error) {
            show(status, communityError(error));
            return;
        }
        window.location.href = await afterAuthHref();
    });

    const reset = document.createElement("form");
    reset.className = "card";
    const resetEmail = input("email", "email", "username");
    const resetStatus = statusNode();
    reset.append(field("Email for a reset link", resetEmail), button("Send reset link"), resetStatus);
    reset.addEventListener("submit", async (event) => {
        event.preventDefault();
        show(resetStatus, "");
        const { error } = await supabase.auth.resetPasswordForEmail(resetEmail.value.trim(), {
            redirectTo: pageUrl("login.html")
        });
        if (error) {
            show(resetStatus, communityError(error));
            return;
        }
        show(resetStatus, "Check your email for the reset link. Open it in this browser.");
        resetStatus.className = "save-state";
    });

    const next = document.createElement("form");
    next.className = "card";
    next.hidden = true;
    const newPassword = input("password", "password", "new-password");
    newPassword.minLength = 8;
    const nextStatus = statusNode();
    next.append(passwordField("New password", newPassword), passwordTools([newPassword]), button("Save new password"), nextStatus);
    next.addEventListener("submit", async (event) => {
        event.preventDefault();
        const { error } = await supabase.auth.updateUser({ password: newPassword.value });
        if (error) {
            show(nextStatus, communityError(error));
            return;
        }
        window.location.href = await afterAuthHref();
    });

    root.append(form, reset, next, linkLine("signup.html", "Need an account? Sign up"));

    const showNewPassword = () => {
        form.hidden = true;
        reset.hidden = true;
        next.hidden = false;
    };
    supabase.auth.onAuthStateChange((event) => {
        if (event === "PASSWORD_RECOVERY") showNewPassword();
    });
    const { data: existing } = await supabase.auth.getSession();
    const recovery = window.location.hash.includes("type=recovery");
    if (recovery) showNewPassword();
    else if (existing.session) {
        form.hidden = true;
        reset.hidden = true;
        root.insertBefore(panel("You're already logged in."), form);
        root.append(linkLine("profile.html", "Go to your profile"));
    }
}

function renderSignup(root, supabase) {
    const form = document.createElement("form");
    form.className = "card";
    const email = input("email", "email", "username");
    const username = input("text", "username", "nickname");
    username.minLength = 3;
    username.maxLength = 20;
    username.pattern = "[A-Za-z0-9_]{3,20}";
    const display = input("text", "display", "nickname");
    display.required = false;
    display.maxLength = 40;
    const password = input("password", "password", "new-password");
    password.minLength = 8;
    const status = statusNode();
    form.append(
        field("Email", email),
        field("Username (letters, numbers, underscore)", username),
        field("Display name (optional)", display),
        passwordField("Password", password),
        passwordTools([password]),
        button("Sign up"),
        status
    );
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        show(status, "");
        const name = username.value.trim();
        if (!USERNAME.test(name)) {
            show(status, "Username needs 3 to 20 letters, numbers, or underscores.");
            return;
        }
        const { data: free, error: freeError } = await supabase.rpc("username_available", { candidate: name });
        if (freeError) {
            show(status, communityError(freeError));
            return;
        }
        if (free === false) {
            show(status, "That username is taken.");
            return;
        }
        const { data, error } = await supabase.auth.signUp({
            email: email.value.trim(),
            password: password.value,
            options: {
                data: {
                    username: name,
                    display_name: display.value.trim() || name
                },
                emailRedirectTo: pageUrl("login.html")
            }
        });
        if (error) {
            const text = /already/i.test(error.message || "")
                ? "That email is already registered. Log in instead."
                : communityError(error);
            show(status, text);
            return;
        }
        if (!data.session) {
            show(status, "Check your email to confirm the account, then log in. Open the link in this browser.");
            status.className = "save-state";
            return;
        }
        window.location.href = await afterAuthHref();
    });
    root.append(form, linkLine("login.html", "Already have an account? Log in"));
}

async function renderProfile(root, supabase) {
    const { data: authData, error: authError } = await supabase.auth.getSession();
    if (authError) {
        root.append(panel(communityError(authError)));
        return;
    }
    if (!authData.session) {
        root.append(panel("Log in to see your profile."));
        root.append(linkLine("login.html", "Log in"));
        return;
    }
    const user = authData.session.user;
    let profileQuery = await supabase
        .from("profiles")
        .select("username, display_name, avatar_url, division")
        .eq("id", user.id)
        .maybeSingle();
    if (profileQuery.error) {
        profileQuery = await supabase
            .from("profiles")
            .select("username, display_name, avatar_url")
            .eq("id", user.id)
            .maybeSingle();
    }
    const { data: profile, error } = profileQuery;
    if (error) {
        root.append(panel(communityError(error)));
        return;
    }
    if (!profile) {
        root.append(panel(setupMessage()));
        return;
    }

    const form = document.createElement("form");
    form.className = "card";
    const who = document.createElement("p");
    who.textContent = user.email || "";
    const username = input("text", "username", "nickname");
    username.value = profile.username || "";
    username.minLength = 3;
    username.maxLength = 20;
    const display = input("text", "display", "nickname");
    display.required = false;
    display.maxLength = 40;
    display.value = profile.display_name || "";
    const file = document.createElement("input");
    file.type = "file";
    file.accept = "image/*";
    const preview = document.createElement("img");
    preview.alt = "";
    preview.className = "avatar";
    const avatarUrl = safeProjectUrl(profile.avatar_url || "");
    preview.hidden = !avatarUrl;
    if (avatarUrl) preview.src = avatarUrl;
    const status = statusNode();
    const hasDivision = Object.prototype.hasOwnProperty.call(profile, "division");
    let division = profile.division === "brodette" || profile.division === "bro"
        ? profile.division
        : (getPrefs().gender || "");
    const divisionWrap = document.createElement("div");
    divisionWrap.className = "field";
    if (hasDivision) {
        const label = document.createElement("span");
        label.textContent = "Hall of Fame division";
        const chips = document.createElement("div");
        chips.className = "unit-toggle";
        chips.setAttribute("role", "group");
        chips.setAttribute("aria-label", "Hall of Fame division");
        [["bro", "Bro"], ["brodette", "Brodette"]].forEach(([value, text]) => {
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "chip";
            chip.dataset.division = value;
            chip.textContent = text;
            chip.setAttribute("aria-pressed", division === value ? "true" : "false");
            chip.addEventListener("click", () => {
                division = division === value ? "" : value;
                chips.querySelectorAll("[data-division]").forEach((btn) => {
                    btn.setAttribute("aria-pressed", btn.dataset.division === division ? "true" : "false");
                });
            });
            chips.append(chip);
        });
        const hint = document.createElement("p");
        hint.className = "fine";
        hint.textContent = "Used only for the Hall of Fame Bros / Brodettes filters. Leave both off to appear under All.";
        divisionWrap.append(label, chips, hint);
    }
    form.append(
        who,
        preview,
        field("Username", username),
        field("Display name", display),
        field("Avatar image (optional)", file)
    );
    if (hasDivision) form.append(divisionWrap);
    form.append(
        button("Save profile"),
        status
    );
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        show(status, "");
        const name = username.value.trim();
        if (!USERNAME.test(name)) {
            show(status, "Username needs 3 to 20 letters, numbers, or underscores.");
            return;
        }
        let avatar = profile.avatar_url || null;
        if (file.files && file.files[0]) {
            try {
                const blob = await compressImage(file.files[0]);
                const path = `${user.id}/avatar.jpg`;
                const { error: uploadError } = await supabase.storage.from("memes").upload(path, blob, {
                    contentType: "image/jpeg",
                    upsert: true
                });
                if (uploadError) {
                    show(status, communityError(uploadError));
                    return;
                }
                avatar = supabase.storage.from("memes").getPublicUrl(path).data.publicUrl;
            } catch (err) {
                show(status, err.message || "Could not use that image.");
                return;
            }
        }
        const patch = {
            username: name,
            display_name: display.value.trim() || name,
            avatar_url: avatar
        };
        if (hasDivision) patch.division = division || null;
        const { error: updateError } = await supabase.from("profiles").update(patch).eq("id", user.id);
        if (!updateError && (division === "bro" || division === "brodette")) setPref({ gender: division });
        if (updateError) {
            const text = /duplicate|unique/i.test(updateError.message || "")
                ? "That username is taken."
                : communityError(updateError);
            show(status, text);
            return;
        }
        show(status, "Saved.");
        status.className = "save-state";
        if (avatar) {
            const nextUrl = safeProjectUrl(avatar);
            if (nextUrl) {
                preview.hidden = false;
                preview.src = nextUrl;
            }
        }
    });

    const out = document.createElement("button");
    out.className = "primary";
    out.type = "button";
    out.textContent = "Log out";
    out.addEventListener("click", async () => {
        await supabase.auth.signOut();
        window.location.href = "index.html";
    });
    const tools = document.createElement("div");
    tools.className = "card";
    const toolsTitle = document.createElement("h2");
    toolsTitle.textContent = "Stats and check-in";
    const toolsCopy = document.createElement("p");
    toolsCopy.textContent = "Update current stats, goal stats, or log this week's bodyweight.";
    const intakeLink = document.createElement("p");
    const questionnaire = document.createElement("a");
    questionnaire.href = "onboarding.html";
    questionnaire.textContent = "Open questionnaire";
    intakeLink.append(questionnaire);
    const checkLink = document.createElement("p");
    const checkin = document.createElement("a");
    checkin.href = "onboarding.html#checkin";
    checkin.textContent = "Log a weekly check-in";
    checkLink.append(checkin);
    tools.append(toolsTitle, toolsCopy, intakeLink, checkLink);
    try {
        const loaded = await loadIntake();
        const checks = await loadCheckins();
        if (checkinDue(loaded.intake, checks.checkins)) {
            const due = document.createElement("p");
            due.className = "panel";
            due.textContent = "Weekly check-in is due. Log this week's bodyweight when you can.";
            tools.append(due);
        }
        if (!loaded.intake.completedAt) {
            const pending = document.createElement("p");
            pending.className = "fine";
            pending.textContent = loaded.intake.skippedAt
                ? "Questionnaire skipped. You can still fill it in from here."
                : "Questionnaire is not finished yet.";
            tools.append(pending);
        }
    } catch (err) {
        /* Profile still works if intake cannot load. */
    }

    root.append(tools, form, out);
}

init();
