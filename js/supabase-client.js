import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabase-config.js";

const CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/+esm";
const PLACEHOLDER = "PASTE_PUBLISHABLE_KEY_HERE";

export function setupMessage() {
    return "Community features not set up yet.";
}

export function isCommunityConfigured(url = SUPABASE_URL, key = SUPABASE_PUBLISHABLE_KEY) {
    const trimmed = String(key || "").trim();
    if (!String(url || "").startsWith("https://")) return false;
    if (trimmed.length < 20) return false;
    if (trimmed === PLACEHOLDER) return false;
    if (/paste_publishable_key_here/i.test(trimmed)) return false;
    return true;
}

export function communityError(error) {
    const message = String(error?.message || error?.error_description || "");
    const code = String(error?.code || "");
    const blob = `${message} ${code} ${error?.details || ""} ${error?.hint || ""}`.toLowerCase();
    if (
        !message ||
        blob.includes("does not exist") ||
        blob.includes("schema cache") ||
        blob.includes("invalid api key") ||
        blob.includes("jwt") ||
        blob.includes("permission denied") ||
        blob.includes("failed to fetch") ||
        blob.includes("pgrst") ||
        code === "42P01" ||
        code === "PGRST205" ||
        code === "42501"
    ) {
        return setupMessage();
    }
    return message;
}

let clientPromise = null;

export function getSupabase() {
    if (!isCommunityConfigured()) return Promise.resolve(null);
    if (!clientPromise) {
        clientPromise = import(CDN).then(({ createClient }) => createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true
            }
        }));
    }
    return clientPromise;
}

// Host comes from the open page, so broscience.fit and /broscience/ on GitHub Pages both work.
export function pageUrl(file) {
    const here = new URL(window.location.href);
    const directory = here.pathname.endsWith("/")
        ? here.pathname
        : here.pathname.slice(0, here.pathname.lastIndexOf("/") + 1);
    const url = new URL(directory + String(file || "").replace(/^\//, ""), here.origin);
    url.search = "";
    url.hash = "";
    return url.href;
}

export function safeProjectUrl(value) {
    try {
        const url = new URL(value);
        const project = new URL(SUPABASE_URL);
        if (url.protocol !== "https:" || url.hostname !== project.hostname) return "";
        return url.href;
    } catch (err) {
        return "";
    }
}

export function safeStoragePath(path) {
    if (typeof path !== "string") return "";
    if (!/^[0-9a-f-]{36}\/[A-Za-z0-9._-]+$/i.test(path)) return "";
    return path;
}
