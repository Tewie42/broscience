import {
    communityError,
    getSupabase,
    isCommunityConfigured,
    safeProjectUrl,
    safeStoragePath,
    setupMessage
} from "./supabase-client.js";
import { compressImage } from "./images.js";

function panel(text) {
    const node = document.createElement("p");
    node.className = "panel";
    node.textContent = text;
    return node;
}

function nameOf(row) {
    const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    return profile?.display_name || profile?.username || "bro";
}

async function init() {
    const root = document.getElementById("memeApp");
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
    const { data: authData } = await supabase.auth.getSession();
    const me = authData.session?.user?.id || "";
    const status = document.createElement("p");
    status.className = "error";
    status.hidden = true;
    const feed = document.createElement("div");
    feed.className = "meme-grid";
    root.append(status, feed);

    if (me) {
        const form = document.createElement("form");
        form.className = "card";
        const file = document.createElement("input");
        file.type = "file";
        file.accept = "image/*";
        file.required = true;
        const caption = document.createElement("input");
        caption.type = "text";
        caption.maxLength = 200;
        caption.placeholder = "Caption (optional)";
        const send = document.createElement("button");
        send.className = "primary";
        send.type = "submit";
        send.textContent = "Post meme";
        const note = document.createElement("p");
        note.className = "fine";
        note.textContent = "Images are compressed to JPEG and kept under 2 MB.";
        form.append(file, caption, note, send);
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            status.hidden = true;
            try {
                const blob = await compressImage(file.files[0]);
                const path = `${me}/${crypto.randomUUID()}.jpg`;
                const { error: uploadError } = await supabase.storage.from("memes").upload(path, blob, {
                    contentType: "image/jpeg",
                    upsert: false
                });
                if (uploadError) {
                    status.hidden = false;
                    status.textContent = communityError(uploadError);
                    return;
                }
                const { error } = await supabase.from("memes").insert({
                    user_id: me,
                    caption: caption.value.trim().slice(0, 200),
                    path
                });
                if (error) {
                    status.hidden = false;
                    status.textContent = communityError(error);
                    return;
                }
                form.reset();
                await load();
            } catch (err) {
                status.hidden = false;
                status.textContent = err.message || "Could not post that image.";
            }
        });
        root.insertBefore(form, status);
    } else {
        const link = document.createElement("a");
        link.href = "login.html";
        link.textContent = "Log in to post, like, or report.";
        root.insertBefore(link, status);
    }

    async function load() {
        const { data, error } = await supabase
            .from("memes")
            .select("id, caption, path, created_at, user_id, profiles(username, display_name), meme_likes(user_id)")
            .order("created_at", { ascending: false })
            .limit(40);
        if (error) {
            status.hidden = false;
            status.textContent = communityError(error);
            return;
        }
        feed.replaceChildren(...(data || []).map((row) => renderMeme(row)));
    }

    function renderMeme(row) {
        const card = document.createElement("article");
        card.className = "card meme-card";
        const path = safeStoragePath(row.path);
        const publicUrl = path
            ? safeProjectUrl(supabase.storage.from("memes").getPublicUrl(path).data.publicUrl)
            : "";
        if (publicUrl) {
            const img = document.createElement("img");
            img.src = publicUrl;
            img.alt = row.caption || "meme";
            card.append(img);
        }
        const who = document.createElement("p");
        const strong = document.createElement("strong");
        strong.textContent = nameOf(row);
        who.append(strong);
        const caption = document.createElement("p");
        caption.textContent = row.caption || "";
        const likes = Array.isArray(row.meme_likes) ? row.meme_likes : [];
        const liked = likes.some((like) => like.user_id === me);
        const like = document.createElement("button");
        like.type = "button";
        like.className = "text-btn";
        like.textContent = `${liked ? "Unlike" : "Like"} · ${likes.length}`;
        like.addEventListener("click", () => toggleLike(row.id, liked));
        card.append(who, caption, like);
        if (me && row.user_id === me) {
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "text-btn";
            remove.textContent = "Delete";
            remove.addEventListener("click", () => removeMeme(row));
            card.append(remove);
        } else if (me) {
            card.append(reportControl(row.id));
        }
        return card;
    }

    function reportControl(targetId) {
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
            if (!text) return;
            const { error } = await supabase.from("reports").insert({
                reporter_id: me,
                target_type: "meme",
                target_id: targetId,
                reason: text
            });
            status.hidden = false;
            if (error && /duplicate|unique/i.test(error.message || "")) {
                status.textContent = "You already reported this.";
                return;
            }
            status.textContent = error ? communityError(error) : "Report sent.";
        });
        wrap.append(open, reason, go);
        return wrap;
    }

    async function toggleLike(id, liked) {
        if (!me) {
            window.location.href = "login.html";
            return;
        }
        const query = liked
            ? supabase.from("meme_likes").delete().match({ meme_id: id, user_id: me })
            : supabase.from("meme_likes").insert({ meme_id: id, user_id: me });
        const { error } = await query;
        if (error) {
            status.hidden = false;
            status.textContent = communityError(error);
            return;
        }
        await load();
    }

    async function removeMeme(row) {
        const path = safeStoragePath(row.path);
        const { error } = await supabase.from("memes").delete().eq("id", row.id);
        if (error) {
            status.hidden = false;
            status.textContent = communityError(error);
            return;
        }
        if (path) await supabase.storage.from("memes").remove([path]);
        await load();
    }

    await load();
}

init();
