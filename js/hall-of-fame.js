import { communityError, getSupabase, isCommunityConfigured, setupMessage } from "./supabase-client.js";
import { getPrefs, getUnits, kgToLb, lbToKg, mountUnitToggle, round1, weightLabel } from "./units.js";

const LIFTS = [
    { id: "bench", label: "Bench" },
    { id: "squat", label: "Squat" },
    { id: "deadlift", label: "Deadlift" }
];
const BOARDS = [
    { id: "overall", label: "Overall" },
    { id: "p2w", label: "Power-to-weight" },
    { id: "bench", label: "Bench" },
    { id: "squat", label: "Squat" },
    { id: "deadlift", label: "Deadlift" }
];
const MOCK_KEY = "broscience.hof.v1";
const COMING_SOON = "Hall of Fame coming soon. The lift tables are not on the server yet.";

function panel(text) {
    const node = document.createElement("p");
    node.className = "panel hof-empty";
    node.textContent = text;
    return node;
}

function tablesMissing(error) {
    if (!error) return false;
    const blob = `${error.message || ""} ${error.code || ""} ${error.details || ""} ${error.hint || ""}`.toLowerCase();
    return blob.includes("does not exist")
        || blob.includes("schema cache")
        || blob.includes("could not find")
        || error.code === "42P01"
        || error.code === "PGRST205"
        || error.code === "PGRST204"
        || error.code === "PGRST202";
}

function isDemo() {
    try {
        return new URLSearchParams(location.search).get("demo") === "1";
    } catch (err) {
        return false;
    }
}

function publicName(row) {
    const display = String(row.display_name || "").trim();
    const username = String(row.username || "").trim();
    return display || username || "Member";
}

function liftLabel(id) {
    return LIFTS.find((lift) => lift.id === id)?.label || id;
}

function showWeight(kg) {
    const units = getUnits();
    const value = units === "imperial" ? kgToLb(kg) : Number(kg);
    return `${round1(value)} ${weightLabel(units)}`;
}

function toKg(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return NaN;
    return getUnits() === "imperial" ? lbToKg(n) : n;
}

function fromKg(kg) {
    const n = Number(kg);
    if (!Number.isFinite(n)) return "";
    return String(round1(getUnits() === "imperial" ? kgToLb(n) : n));
}

function todayIso() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${now.getFullYear()}-${month}-${day}`;
}

function parseVideo(raw) {
    const text = String(raw || "").trim();
    if (text.length < 12 || text.length > 500) return null;
    let url;
    try {
        url = new URL(text);
    } catch (err) {
        return null;
    }
    if (url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    if (!host || host === "localhost" || host.endsWith(".local")) return null;
    return { href: url.href, host, url };
}

function youtubeId(parsed) {
    if (!parsed) return "";
    const host = parsed.host;
    const url = parsed.url;
    if (host === "youtu.be") {
        const id = url.pathname.split("/").filter(Boolean)[0] || "";
        return /^[\w-]{11}$/.test(id) ? id : "";
    }
    if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
        const fromQuery = url.searchParams.get("v") || "";
        if (/^[\w-]{11}$/.test(fromQuery)) return fromQuery;
        const parts = url.pathname.split("/").filter(Boolean);
        if ((parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live") && /^[\w-]{11}$/.test(parts[1] || "")) {
            return parts[1];
        }
    }
    return "";
}

function videoKind(parsed) {
    if (!parsed) return "link";
    if (youtubeId(parsed)) return "youtube";
    if (parsed.host === "instagram.com" || parsed.host.endsWith(".instagram.com")) return "instagram";
    if (parsed.host === "tiktok.com" || parsed.host.endsWith(".tiktok.com") || parsed.host === "vm.tiktok.com") return "tiktok";
    return "link";
}

function demoSeed() {
    return {
        me: {
            id: "demo-you",
            username: "demo_lifter",
            display_name: "Demo lifter",
            division: getPrefs().gender || "bro"
        },
        entries: [
            entry("e1", "u1", "iron_pat", "Iron Pat", "bro", "bench", 140, 92, "2026-11-02", "https://www.youtube.com/watch?v=rT7DgCr-3pg", "Paused bench."),
            entry("e2", "u1", "iron_pat", "Iron Pat", "bro", "squat", 200, 92, "2026-11-08", "https://www.youtube.com/watch?v=ultWZbUMPL8", ""),
            entry("e3", "u1", "iron_pat", "Iron Pat", "bro", "deadlift", 240, 93, "2026-12-01", "https://youtu.be/op9kVnSso6Q", "Hook grip."),
            entry("e4", "u2", "barbell_bea", "Barbell Bea", "brodette", "bench", 85, 64, "2026-10-12", "https://www.youtube.com/watch?v=rT7DgCr-3pg", ""),
            entry("e5", "u2", "barbell_bea", "Barbell Bea", "brodette", "squat", 130, 64, "2026-10-20", "https://www.instagram.com/reel/C0ffeeLift/", ""),
            entry("e6", "u2", "barbell_bea", "Barbell Bea", "brodette", "deadlift", 155, 63.5, "2026-11-18", "https://www.tiktok.com/@lifter/video/7123456789012345678", "Meet prep."),
            entry("e7", "u3", "rack_rax", "Rack Rax", "bro", "bench", 160, 110, "2026-09-04", "https://www.youtube.com/watch?v=rT7DgCr-3pg", ""),
            entry("e8", "u3", "rack_rax", "Rack Rax", "bro", "squat", 220, 111, "2026-09-22", "https://www.youtube.com/watch?v=ultWZbUMPL8", ""),
            entry("e9", "u3", "rack_rax", "Rack Rax", "bro", "deadlift", 250, 110, "2026-10-30", "https://www.youtube.com/watch?v=op9kVnSso6Q", ""),
            entry("e10", "u4", "hipdrive", "Hip Drive", "brodette", "squat", 145, 70, "2026-12-04", "https://www.youtube.com/watch?v=ultWZbUMPL8", "No bench or pull yet."),
            entry("e11", "u5", "quiet_kilo", "Quiet Kilo", null, "bench", 100, 80, "2026-08-15", "https://vimeo.com/123456789", "Division not set.")
        ]
    };
}

function entry(id, userId, username, display, division, lift, weight, bw, date, video, note) {
    return {
        id,
        user_id: userId,
        username,
        display_name: display,
        division,
        lift,
        weight_kg: weight,
        bodyweight_kg: bw,
        lifted_on: date,
        video_url: video,
        note,
        created_at: `${date}T12:00:00.000Z`,
        updated_at: `${date}T12:00:00.000Z`
    };
}

function readMock() {
    try {
        const data = JSON.parse(localStorage.getItem(MOCK_KEY) || "");
        if (data && Array.isArray(data.entries) && data.me) return data;
    } catch (err) {
        /* seed below */
    }
    const seed = demoSeed();
    writeMock(seed);
    return seed;
}

function writeMock(data) {
    localStorage.setItem(MOCK_KEY, JSON.stringify(data));
}

function qualifying(entries) {
    return (entries || []).filter((row) => parseVideo(row.video_url));
}

function bestLifts(entries) {
    const best = new Map();
    qualifying(entries).forEach((row) => {
        const key = `${row.user_id}:${row.lift}`;
        const current = best.get(key);
        if (!current || Number(row.weight_kg) > Number(current.weight_kg)) best.set(key, row);
        else if (Number(row.weight_kg) === Number(current.weight_kg) && String(row.lifted_on) > String(current.lifted_on)) {
            best.set(key, row);
        }
    });
    return best;
}

function latestBodyweight(entries) {
    const latest = new Map();
    qualifying(entries).forEach((row) => {
        const current = latest.get(row.user_id);
        if (!current) {
            latest.set(row.user_id, row);
            return;
        }
        const newerDate = String(row.lifted_on) > String(current.lifted_on);
        const sameDateNewer = String(row.lifted_on) === String(current.lifted_on)
            && String(row.created_at || "") > String(current.created_at || "");
        if (newerDate || sameDateNewer) latest.set(row.user_id, row);
    });
    return latest;
}

function peopleFrom(entries, division) {
    const filtered = qualifying(entries).filter((row) => !division || row.division === division);
    const best = bestLifts(filtered);
    const bw = latestBodyweight(filtered);
    const users = new Map();
    filtered.forEach((row) => {
        if (!users.has(row.user_id)) {
            users.set(row.user_id, {
                user_id: row.user_id,
                username: row.username,
                display_name: row.display_name,
                division: row.division
            });
        }
    });
    return [...users.values()].map((person) => {
        const bench = best.get(`${person.user_id}:bench`) || null;
        const squat = best.get(`${person.user_id}:squat`) || null;
        const deadlift = best.get(`${person.user_id}:deadlift`) || null;
        const total = [bench, squat, deadlift].reduce((sum, row) => sum + (row ? Number(row.weight_kg) : 0), 0);
        const body = bw.get(person.user_id);
        const bodyweight = body ? Number(body.bodyweight_kg) : 0;
        return {
            ...person,
            bench,
            squat,
            deadlift,
            complete: Boolean(bench && squat && deadlift),
            total_kg: total,
            bodyweight_kg: bodyweight,
            ratio: bodyweight > 0 ? total / bodyweight : 0
        };
    });
}

function rankRows(rows, score) {
    return rows
        .slice()
        .sort((a, b) => score(b) - score(a) || publicName(a).localeCompare(publicName(b)))
        .map((row, index) => ({ ...row, rank: index + 1 }));
}

function boardsFrom(entries, division) {
    const people = peopleFrom(entries, division);
    const complete = people.filter((row) => row.complete);
    const lifts = {};
    LIFTS.forEach((lift) => {
        const best = bestLifts(qualifying(entries).filter((row) => !division || row.division === division));
        lifts[lift.id] = rankRows(
            [...best.values()].filter((row) => row.lift === lift.id),
            (row) => Number(row.weight_kg)
        );
    });
    return {
        overall: rankRows(complete, (row) => row.total_kg),
        p2w: rankRows(complete.filter((row) => row.bodyweight_kg > 0), (row) => row.ratio),
        partial: rankRows(people.filter((row) => !row.complete), (row) => row.total_kg),
        bench: lifts.bench,
        squat: lifts.squat,
        deadlift: lifts.deadlift
    };
}

async function init() {
    const root = document.getElementById("hofApp");
    if (!root) return;

    const demo = isDemo();
    if (!demo && !isCommunityConfigured()) {
        root.replaceChildren(panel(setupMessage()));
        return;
    }

    let supabase = null;
    let me = "";
    let profile = null;
    if (!demo) {
        try {
            supabase = await getSupabase();
        } catch (err) {
            root.replaceChildren(panel(setupMessage()));
            return;
        }
        if (!supabase) {
            root.replaceChildren(panel(setupMessage()));
            return;
        }
        const { data } = await supabase.auth.getSession();
        me = data.session?.user?.id || "";
        if (me) {
            const withDivision = await supabase.from("profiles").select("username, display_name, division").eq("id", me).maybeSingle();
            if (!withDivision.error && withDivision.data) profile = withDivision.data;
            else {
                const basic = await supabase.from("profiles").select("username, display_name").eq("id", me).maybeSingle();
                profile = basic.data || null;
            }
        }
    } else {
        const mock = readMock();
        me = mock.me.id;
        profile = mock.me;
    }

    const state = {
        board: "overall",
        division: "",
        editing: null,
        proof: null,
        entries: [],
        missing: false,
        draft: null
    };

    const status = document.createElement("p");
    status.className = "error";
    status.hidden = true;
    status.setAttribute("role", "alert");

    function setStatus(message, ok, where) {
        const node = where === "form" && state.formStatus ? state.formStatus : status;
        node.hidden = !message;
        node.textContent = message || "";
        node.className = ok ? "save-state" : "error";
        if (where === "form" && message) {
            node.scrollIntoView({ behavior: "smooth", block: "center" });
        }
    }

    function convertDraftForUnits() {
        if (!state.draft) {
            if (!state.editing) return;
            state.draft = {
                lift: state.editing.lift,
                weight: fromKg(state.editing.weight_kg),
                body: fromKg(state.editing.bodyweight_kg),
                date: state.editing.lifted_on,
                video: state.editing.video_url,
                note: state.editing.note || ""
            };
            return;
        }
        const nextImperial = getUnits() === "imperial";
        const convert = (value) => {
            const n = Number(value);
            if (!Number.isFinite(n) || value === "") return value;
            return String(round1(nextImperial ? kgToLb(n) : lbToKg(n)));
        };
        state.draft = {
            ...state.draft,
            weight: convert(state.draft.weight),
            body: convert(state.draft.body)
        };
    }

    async function loadEntries() {
        if (demo) {
            state.entries = readMock().entries;
            state.missing = false;
            return;
        }
        const view = await supabase
            .from("hall_of_fame_entries")
            .select("id, user_id, username, display_name, division, lift, weight_kg, bodyweight_kg, lifted_on, video_url, note, created_at, updated_at")
            .order("created_at", { ascending: false })
            .limit(500);
        if (!view.error) {
            state.entries = view.data || [];
            state.missing = false;
            return;
        }
        if (tablesMissing(view.error)) {
            const table = await supabase
                .from("lift_entries")
                .select("id, user_id, lift, weight_kg, bodyweight_kg, lifted_on, video_url, note, created_at, updated_at")
                .order("created_at", { ascending: false })
                .limit(500);
            if (!table.error) {
                state.entries = (table.data || []).map((row) => ({ ...row, username: "", display_name: "", division: null }));
                state.missing = false;
                return;
            }
            if (tablesMissing(table.error)) {
                state.missing = true;
                state.entries = [];
                return;
            }
            throw table.error;
        }
        throw view.error;
    }

    function field(label, input) {
        const wrap = document.createElement("label");
        wrap.className = "field";
        const span = document.createElement("span");
        span.textContent = label;
        wrap.append(span, input);
        return wrap;
    }

    function renderForm() {
        const form = document.createElement("form");
        form.className = "card hof-form";
        const heading = document.createElement("h2");
        heading.textContent = state.editing ? "Edit your lift" : "Submit a lift";
        const intro = document.createElement("p");
        intro.className = "fine";
        intro.textContent = "Video proof is required. Weights are stored in kilograms and shown in your units.";

        const lift = document.createElement("select");
        LIFTS.forEach((item) => {
            const option = document.createElement("option");
            option.value = item.id;
            option.textContent = item.label;
            lift.append(option);
        });

        const weight = document.createElement("input");
        weight.type = "number";
        weight.inputMode = "decimal";
        weight.min = "1";
        weight.step = "0.1";
        weight.required = true;

        const body = document.createElement("input");
        body.type = "number";
        body.inputMode = "decimal";
        body.min = "1";
        body.step = "0.1";
        body.required = true;

        const date = document.createElement("input");
        date.type = "date";
        date.required = true;
        date.max = todayIso();
        date.value = todayIso();

        const video = document.createElement("input");
        video.type = "url";
        video.required = true;
        video.maxLength = 500;
        video.placeholder = "https://…";
        video.autocomplete = "off";

        const note = document.createElement("textarea");
        note.maxLength = 200;
        note.placeholder = "Optional note";

        if (state.editing) {
            lift.value = state.editing.lift;
            weight.value = fromKg(state.editing.weight_kg);
            body.value = fromKg(state.editing.bodyweight_kg);
            date.value = state.editing.lifted_on;
            video.value = state.editing.video_url;
            note.value = state.editing.note || "";
        }

        const imperial = getUnits() === "imperial";
        weight.min = imperial ? "2.2" : "1";
        body.min = imperial ? "66.1" : "30";

        if (state.draft) {
            lift.value = state.draft.lift || lift.value;
            weight.value = state.draft.weight || "";
            body.value = state.draft.body || "";
            date.value = state.draft.date || date.value;
            video.value = state.draft.video || "";
            note.value = state.draft.note || "";
        }

        const remember = () => {
            state.draft = {
                lift: lift.value,
                weight: weight.value,
                body: body.value,
                date: date.value,
                video: video.value,
                note: note.value
            };
        };
        form.addEventListener("input", remember);
        form.addEventListener("change", remember);

        const save = document.createElement("button");
        save.className = "primary";
        save.type = "submit";
        save.textContent = state.editing ? "Save lift" : "Add to the board";

        const formStatus = document.createElement("p");
        formStatus.className = "error";
        formStatus.hidden = true;
        formStatus.setAttribute("role", "alert");
        state.formStatus = formStatus;

        form.append(
            heading,
            intro,
            field("Lift", lift),
            field(`Weight lifted (${weightLabel()})`, weight),
            field(`Bodyweight that day (${weightLabel()})`, body),
            field("Date", date),
            field("Video proof URL", video),
            field("Note (optional)", note),
            save,
            formStatus
        );

        if (state.editing) {
            const cancel = document.createElement("button");
            cancel.type = "button";
            cancel.className = "text-btn";
            cancel.textContent = "Cancel edit";
            cancel.addEventListener("click", () => {
                state.editing = null;
                state.draft = null;
                paint();
            });
            form.append(cancel);
        }

        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            setStatus("", false, "form");
            const parsed = parseVideo(video.value);
            if (!parsed) {
                setStatus("Use an https video link, 500 characters or fewer.", false, "form");
                return;
            }
            const weightKg = toKg(weight.value);
            const bodyKg = toKg(body.value);
            if (!(weightKg >= 1 && weightKg <= 600)) {
                setStatus(`Weight must be between ${showWeight(1)} and ${showWeight(600)}.`, false, "form");
                return;
            }
            if (!(bodyKg >= 30 && bodyKg <= 300)) {
                setStatus(`Bodyweight must be between ${showWeight(30)} and ${showWeight(300)}.`, false, "form");
                return;
            }
            if (!date.value || date.value > todayIso()) {
                setStatus("Pick the date you lifted, today or earlier.", false, "form");
                return;
            }
            const payload = {
                lift: lift.value,
                weight_kg: Math.round(weightKg * 100) / 100,
                bodyweight_kg: Math.round(bodyKg * 100) / 100,
                lifted_on: date.value,
                video_url: parsed.href,
                note: note.value.trim().slice(0, 200)
            };
            try {
                if (demo) {
                    const mock = readMock();
                    if (state.editing) {
                        mock.entries = mock.entries.map((row) => row.id === state.editing.id
                            ? { ...row, ...payload, updated_at: new Date().toISOString() }
                            : row);
                    } else {
                        mock.entries.unshift({
                            id: crypto.randomUUID(),
                            user_id: mock.me.id,
                            username: mock.me.username,
                            display_name: mock.me.display_name,
                            division: mock.me.division,
                            created_at: new Date().toISOString(),
                            updated_at: new Date().toISOString(),
                            ...payload
                        });
                    }
                    writeMock(mock);
                } else if (state.editing) {
                    const { error } = await supabase.from("lift_entries").update(payload).eq("id", state.editing.id);
                    if (error) {
                        setStatus(communityError(error), false, "form");
                        return;
                    }
                } else {
                    const { error } = await supabase.from("lift_entries").insert({ ...payload, user_id: me });
                    if (error) {
                        setStatus(tablesMissing(error) ? COMING_SOON : communityError(error), false, "form");
                        return;
                    }
                }
                state.editing = null;
                state.draft = null;
                await loadEntries();
                paint();
                setStatus("Saved.", true, "form");
            } catch (err) {
                setStatus(err.message || "Could not save that lift.", false, "form");
            }
        });
        return form;
    }

    function renderProof() {
        const wrap = document.createElement("section");
        wrap.className = "card hof-proof";
        wrap.hidden = !state.proof;
        if (!state.proof) return wrap;
        const heading = document.createElement("h2");
        heading.textContent = "Video proof";
        const who = document.createElement("p");
        who.textContent = `${publicName(state.proof)} · ${liftLabel(state.proof.lift)} · ${showWeight(state.proof.weight_kg)}`;
        wrap.append(heading, who);
        const parsed = parseVideo(state.proof.video_url);
        const yt = youtubeId(parsed);
        if (yt) {
            const frame = document.createElement("div");
            frame.className = "hof-embed";
            const iframe = document.createElement("iframe");
            iframe.src = `https://www.youtube-nocookie.com/embed/${yt}`;
            iframe.title = "Lift video proof";
            iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
            iframe.allowFullscreen = true;
            iframe.referrerPolicy = "strict-origin-when-cross-origin";
            frame.append(iframe);
            wrap.append(frame);
        } else if (parsed) {
            const kind = videoKind(parsed);
            const note = document.createElement("p");
            note.className = "fine";
            note.textContent = kind === "instagram" || kind === "tiktok"
                ? "This host does not always allow an embed. Open the proof in a new tab."
                : "Open the video proof in a new tab.";
            wrap.append(note);
        }
        if (parsed) {
            const link = document.createElement("p");
            const a = document.createElement("a");
            a.href = parsed.href;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            a.textContent = "Open video proof";
            link.append(a);
            wrap.append(link);
        }
        if (state.proof.note) {
            const note = document.createElement("p");
            note.textContent = state.proof.note;
            wrap.append(note);
        }
        const close = document.createElement("button");
        close.type = "button";
        close.className = "text-btn";
        close.textContent = "Close proof";
        close.addEventListener("click", () => {
            state.proof = null;
            paint();
        });
        wrap.append(close);
        return wrap;
    }

    function reportControl(targetId) {
        const wrap = document.createElement("div");
        wrap.className = "hof-report";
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
                setStatus("Add a short reason.");
                return;
            }
            if (demo) {
                setStatus("Report sent.", true);
                return;
            }
            const { error } = await supabase.from("reports").insert({
                reporter_id: me,
                target_type: "lift_entry",
                target_id: targetId,
                reason: text
            });
            if (error && /duplicate|unique/i.test(error.message || "")) {
                setStatus("You already reported this.");
                return;
            }
            setStatus(error ? communityError(error) : "Report sent.", !error);
        });
        wrap.append(open, reason, go);
        return wrap;
    }

    function proofButton(row, label) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "text-btn";
        button.textContent = label || "Video proof";
        button.addEventListener("click", () => {
            state.proof = row;
            paint();
            document.querySelector(".hof-proof")?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
        return button;
    }

    function thumbFor(row) {
        const parsed = parseVideo(row.video_url);
        const yt = youtubeId(parsed);
        if (!yt) return null;
        const img = document.createElement("img");
        img.className = "hof-thumb";
        img.src = `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`;
        img.alt = "";
        img.loading = "lazy";
        img.addEventListener("click", () => {
            state.proof = row;
            paint();
        });
        return img;
    }

    function ownerActions(row) {
        const wrap = document.createElement("div");
        wrap.className = "hof-actions";
        wrap.append(proofButton(row));
        if (me && row.user_id === me) {
            const edit = document.createElement("button");
            edit.type = "button";
            edit.className = "text-btn";
            edit.textContent = "Edit";
            edit.addEventListener("click", () => {
                state.editing = row;
                state.draft = null;
                paint();
                document.querySelector(".hof-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
            });
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "text-btn";
            remove.textContent = "Delete";
            remove.addEventListener("click", () => removeEntry(row));
            wrap.append(edit, remove);
        } else if (me) {
            wrap.append(reportControl(row.id));
        }
        return wrap;
    }

    async function removeEntry(row) {
        if (!window.confirm("Delete this lift from the Hall of Fame?")) return;
        try {
            if (demo) {
                const mock = readMock();
                mock.entries = mock.entries.filter((item) => item.id !== row.id);
                writeMock(mock);
            } else {
                const { error } = await supabase.from("lift_entries").delete().eq("id", row.id);
                if (error) {
                    setStatus(communityError(error));
                    return;
                }
            }
            if (state.proof?.id === row.id) state.proof = null;
            if (state.editing?.id === row.id) state.editing = null;
            await loadEntries();
            setStatus("Deleted.", true);
            paint();
        } catch (err) {
            setStatus(err.message || "Could not delete that lift.");
        }
    }

    function rankCard(place, title, score, meta, liftsLine, proofRow) {
        const card = document.createElement("article");
        card.className = "card hof-card";
        const rank = document.createElement("div");
        rank.className = "hof-rank";
        const num = document.createElement("div");
        num.className = "hof-place";
        num.textContent = String(place);
        const body = document.createElement("div");
        body.className = "hof-rank-body";
        const who = document.createElement("p");
        who.className = "hof-who";
        who.textContent = title;
        const scoreNode = document.createElement("p");
        scoreNode.className = "hof-score";
        scoreNode.textContent = score;
        body.append(who, scoreNode);
        if (meta) {
            const metaNode = document.createElement("p");
            metaNode.className = "hof-meta";
            metaNode.textContent = meta;
            body.append(metaNode);
        }
        if (liftsLine) {
            const lifts = document.createElement("p");
            lifts.className = "hof-lifts";
            lifts.textContent = liftsLine;
            body.append(lifts);
        }
        if (proofRow) {
            const thumb = thumbFor(proofRow);
            if (thumb) body.append(thumb);
            body.append(ownerActions(proofRow));
        }
        rank.append(num, body);
        card.append(rank);
        return card;
    }

    function liftLine(person) {
        const bits = [];
        LIFTS.forEach((lift) => {
            const row = person[lift.id];
            bits.push(`${lift.label} ${row ? showWeight(row.weight_kg) : "—"}`);
        });
        return bits.join(" · ");
    }

    function paint() {
        if (state.missing) {
            root.replaceChildren(panel(COMING_SOON));
            return;
        }
        state.formStatus = null;

        const lead = document.createElement("p");
        lead.className = "hof-lead";
        lead.textContent = "Big three only: bench, squat, and deadlift. A lift counts when it has video proof. Names on the board are usernames or display names.";

        const rules = document.createElement("p");
        rules.className = "hof-note";
        rules.textContent = "Overall is best bench + best squat + best deadlift. People missing a lift sit below with a partial total. Power-to-weight is that total divided by bodyweight from the most recent qualifying entry, shown like 4.2x BW.";

        const unitHost = document.createElement("div");
        mountUnitToggle(unitHost, () => {
            convertDraftForUnits();
            paint();
        });

        const filters = document.createElement("div");
        filters.className = "hof-filters";
        filters.setAttribute("role", "group");
        filters.setAttribute("aria-label", "Division");
        [["", "All"], ["bro", "Bros"], ["brodette", "Brodettes"]].forEach(([value, label]) => {
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "chip";
            chip.textContent = label;
            chip.setAttribute("aria-pressed", state.division === value ? "true" : "false");
            chip.addEventListener("click", () => {
                state.division = value;
                paint();
            });
            filters.append(chip);
        });

        const boards = document.createElement("div");
        boards.className = "hof-boards";
        boards.setAttribute("role", "group");
        boards.setAttribute("aria-label", "Leaderboard");
        BOARDS.forEach((board) => {
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "chip";
            chip.textContent = board.label;
            chip.setAttribute("aria-pressed", state.board === board.id ? "true" : "false");
            chip.addEventListener("click", () => {
                state.board = board.id;
                paint();
            });
            boards.append(chip);
        });

        const nodes = [lead, rules, unitHost, filters, boards, status, renderProof()];
        const boardData = boardsFrom(state.entries, state.division);
        const heading = document.createElement("h2");
        heading.textContent = BOARDS.find((board) => board.id === state.board)?.label || "Board";
        nodes.push(heading);

        if (state.board === "overall" || state.board === "p2w") {
            const rows = boardData[state.board];
            if (!rows.length) nodes.push(panel("No complete totals yet. All three lifts need video proof."));
            rows.forEach((person) => {
                const score = state.board === "p2w"
                    ? `${round1(person.ratio)}x BW`
                    : showWeight(person.total_kg);
                const meta = `Bodyweight ${showWeight(person.bodyweight_kg)} · ${person.division === "brodette" ? "Brodette" : person.division === "bro" ? "Bro" : "No division"}`;
                const card = rankCard(person.rank, publicName(person), score, meta, liftLine(person), null);
                const actions = document.createElement("div");
                actions.className = "hof-actions";
                LIFTS.forEach((lift) => {
                    if (person[lift.id]) actions.append(proofButton(person[lift.id], `${lift.label} proof`));
                });
                card.querySelector(".hof-rank-body").append(actions);
                nodes.push(card);
            });
            if (state.board === "overall" && boardData.partial.length) {
                const partialHead = document.createElement("h2");
                partialHead.textContent = "Partial totals";
                const partialNote = document.createElement("p");
                partialNote.className = "hof-note";
                partialNote.textContent = "These lifters are missing at least one of the big three, so they stay off the overall and power-to-weight boards.";
                nodes.push(partialHead, partialNote);
                boardData.partial.forEach((person) => {
                    const card = rankCard(
                        person.rank,
                        publicName(person),
                        showWeight(person.total_kg),
                        "Partial total",
                        liftLine(person),
                        null
                    );
                    const actions = document.createElement("div");
                    actions.className = "hof-actions";
                    LIFTS.forEach((lift) => {
                        if (person[lift.id]) actions.append(proofButton(person[lift.id], `${lift.label} proof`));
                    });
                    card.querySelector(".hof-rank-body").append(actions);
                    nodes.push(card);
                });
            }
        } else {
            const rows = boardData[state.board] || [];
            if (!rows.length) nodes.push(panel("No video-proof lifts on this board yet."));
            rows.forEach((row) => {
                nodes.push(rankCard(
                    row.rank,
                    publicName(row),
                    showWeight(row.weight_kg),
                    `${row.lifted_on} · bodyweight ${showWeight(row.bodyweight_kg)}`,
                    row.note || "",
                    row
                ));
            });
        }

        if (me) nodes.push(renderForm());
        else {
            const login = document.createElement("p");
            const a = document.createElement("a");
            a.href = "login.html";
            a.textContent = "Log in to submit a lift, edit your entries, or report one.";
            login.append(a);
            nodes.push(login);
        }

        if (me && profile && !profile.division && !demo) {
            const hint = document.createElement("p");
            hint.className = "fine";
            hint.append("Set Bro or Brodette on your ");
            const a = document.createElement("a");
            a.href = "profile.html";
            a.textContent = "profile";
            hint.append(a, " to appear in those filters.");
            nodes.push(hint);
        }

        if (me) {
            const mineHead = document.createElement("h2");
            mineHead.textContent = "Your lifts";
            nodes.push(mineHead);
            const mine = qualifying(state.entries).filter((row) => row.user_id === me);
            if (!mine.length) nodes.push(panel("You have not submitted a lift yet."));
            const list = document.createElement("div");
            list.className = "hof-mine";
            mine.forEach((row) => {
                const card = document.createElement("article");
                card.className = "card hof-entry";
                const title = document.createElement("h3");
                title.textContent = `${liftLabel(row.lift)} · ${showWeight(row.weight_kg)}`;
                const meta = document.createElement("p");
                meta.className = "hof-meta";
                meta.textContent = `${row.lifted_on} · bodyweight ${showWeight(row.bodyweight_kg)}`;
                card.append(title, meta);
                if (row.note) {
                    const note = document.createElement("p");
                    note.textContent = row.note;
                    card.append(note);
                }
                const thumb = thumbFor(row);
                if (thumb) card.append(thumb);
                card.append(ownerActions(row));
                list.append(card);
            });
            nodes.push(list);
        }

        root.replaceChildren(...nodes);
    }

    try {
        await loadEntries();
    } catch (err) {
        root.replaceChildren(panel(tablesMissing(err) ? COMING_SOON : communityError(err)));
        return;
    }
    paint();
}

init();
