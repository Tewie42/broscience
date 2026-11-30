import {
    communityError,
    getSupabase,
    isCommunityConfigured,
    pageUrl,
    safeProjectUrl,
    setupMessage
} from "./supabase-client.js";
import { compressImage } from "./images.js";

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
    form.append(field("Email", email), field("Password", password), button("Log in"), status);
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
        window.location.href = "profile.html";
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
    next.append(field("New password", newPassword), button("Save new password"), nextStatus);
    next.addEventListener("submit", async (event) => {
        event.preventDefault();
        const { error } = await supabase.auth.updateUser({ password: newPassword.value });
        if (error) {
            show(nextStatus, communityError(error));
            return;
        }
        window.location.href = "profile.html";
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
        field("Password", password),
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
        window.location.href = "profile.html";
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
    const { data: profile, error } = await supabase
        .from("profiles")
        .select("username, display_name, avatar_url")
        .eq("id", user.id)
        .maybeSingle();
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
    form.append(
        who,
        preview,
        field("Username", username),
        field("Display name", display),
        field("Avatar image (optional)", file),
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
        const { error: updateError } = await supabase.from("profiles").update({
            username: name,
            display_name: display.value.trim() || name,
            avatar_url: avatar
        }).eq("id", user.id);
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
    root.append(form, out);
}

init();
