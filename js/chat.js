import { communityError, getSupabase, isCommunityConfigured, setupMessage } from "./supabase-client.js";
import { createRateLimit } from "./rate-limit.js";

const allowSend = createRateLimit();
const MAX = 500;

function panel(text) {
    const node = document.createElement("p");
    node.className = "panel";
    node.textContent = text;
    return node;
}

function stamp(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function nameOf(row) {
    const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    return profile?.display_name || profile?.username || "bro";
}

async function init() {
    const root = document.getElementById("chatApp");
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
    const { data: authData, error: authError } = await supabase.auth.getSession();
    if (authError) {
        root.append(panel(communityError(authError)));
        return;
    }
    if (!authData.session) {
        root.append(panel("Log in to read and post in the room."));
        const link = document.createElement("a");
        link.href = "login.html";
        link.textContent = "Log in";
        root.append(link);
        return;
    }
    const me = authData.session.user.id;
    const status = document.createElement("p");
    status.className = "error";
    status.hidden = true;
    const log = document.createElement("div");
    log.className = "chat-log";
    const form = document.createElement("form");
    form.className = "card";
    const box = document.createElement("textarea");
    box.maxLength = MAX;
    box.required = true;
    box.placeholder = "Message the room";
    const send = document.createElement("button");
    send.className = "primary";
    send.type = "submit";
    send.textContent = "Send";
    form.append(box, send);
    root.append(status, log, form);

    let rows = [];

    function paint() {
        log.replaceChildren(...rows.map((row) => renderRow(row)));
        log.scrollTop = log.scrollHeight;
    }

    function renderRow(row) {
        const article = document.createElement("article");
        article.className = "chat-line";
        const who = document.createElement("strong");
        who.textContent = nameOf(row);
        const time = document.createElement("time");
        time.dateTime = row.created_at || "";
        time.textContent = stamp(row.created_at);
        const body = document.createElement("p");
        body.textContent = row.body || "";
        article.append(who, time, body);
        if (row.user_id === me) {
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "text-btn";
            remove.textContent = "Delete";
            remove.addEventListener("click", () => removeMessage(row.id));
            article.append(remove);
        } else {
            article.append(reportControl("message", row.id));
        }
        return article;
    }

    function reportControl(targetType, targetId) {
        const wrap = document.createElement("div");
        const open = document.createElement("button");
        open.type = "button";
        open.className = "text-btn";
        open.textContent = "Report";
        const reason = document.createElement("input");
        reason.type = "text";
        reason.maxLength = 300;
        reason.placeholder = "Why report this?";
        reason.hidden = true;
        const go = document.createElement("button");
        go.type = "button";
        go.className = "text-btn";
        go.textContent = "Send report";
        go.hidden = true;
        open.addEventListener("click", () => {
            reason.hidden = false;
            go.hidden = false;
        });
        go.addEventListener("click", async () => {
            const text = reason.value.trim();
            if (!text) {
                status.hidden = false;
                status.textContent = "Add a short reason.";
                return;
            }
            const { error } = await supabase.from("reports").insert({
                reporter_id: me,
                target_type: targetType,
                target_id: targetId,
                reason: text
            });
            status.hidden = false;
            if (error && /duplicate|unique/i.test(error.message || "")) {
                status.textContent = "You already reported this.";
                return;
            }
            status.textContent = error ? communityError(error) : "Report sent.";
            if (!error) status.className = "save-state";
        });
        wrap.append(open, reason, go);
        return wrap;
    }

    async function load() {
        const { data, error } = await supabase
            .from("messages")
            .select("id, body, created_at, user_id, profiles(username, display_name)")
            .order("created_at", { ascending: false })
            .limit(100);
        if (error) {
            status.hidden = false;
            status.textContent = communityError(error);
            return;
        }
        rows = (data || []).slice().reverse();
        paint();
    }

    async function removeMessage(id) {
        const { error } = await supabase.from("messages").delete().eq("id", id);
        if (error) {
            status.hidden = false;
            status.textContent = communityError(error);
            return;
        }
        rows = rows.filter((row) => row.id !== id);
        paint();
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const body = box.value.trim();
        if (!body) return;
        if (body.length > MAX) {
            status.hidden = false;
            status.textContent = "Keep it to 500 characters.";
            return;
        }
        const limited = allowSend();
        if (limited) {
            status.hidden = false;
            status.textContent = limited;
            return;
        }
        const { error } = await supabase.from("messages").insert({ user_id: me, body });
        if (error) {
            status.hidden = false;
            status.textContent = communityError(error);
            return;
        }
        box.value = "";
        status.hidden = true;
        await load();
    });

    await load();
    supabase.channel("room-general")
        .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, () => {
            load();
        })
        .subscribe();
}

init();
