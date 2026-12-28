import assert from "node:assert/strict";
import {
    cardioFromRemote,
    cardioToRemote,
    mergeCardioRows,
    normalizeCardioStore,
    removeCardioSession,
    sessionsForWeek,
    upsertCardioSession,
    validateCardioInput
} from "./cardio-logs.js";
import {
    localRatingFromEntry,
    mergeProgrammeLogRows,
    programmeLogFromRemote,
    programmeLogToRemote,
    remoteRatingFromRow
} from "./programme-sync.js";

const mapped = programmeLogToRemote("strength|Mon|Barbell bench press", {
    date: "2026-12-27",
    week: 3,
    sets: [{ kg: 80, reps: "8" }],
    difficulty: "good",
    loggedRpe: 8,
    shoulderOff: true
}, "user-1");

assert.equal(mapped.difficulty, "good");
assert.equal(mapped.logged_rpe, 8);
assert.equal(mapped.shoulder_off, true);
assert.deepEqual(mapped.sets, [{ kg: 80, reps: "8" }]);

assert.deepEqual(localRatingFromEntry({ difficulty: "EASY", loggedRpe: "7", shoulderOff: "true" }), {
    difficulty: "easy",
    loggedRpe: 7,
    shoulderOff: true
});
assert.equal(localRatingFromEntry({ difficulty: "medium", loggedRpe: 11, shoulderOff: false }).difficulty, null);
assert.equal(localRatingFromEntry({ loggedRpe: 11 }).loggedRpe, null);

const fromRemote = programmeLogFromRemote({
    exercise_key: "strength|Mon|Barbell bench press",
    session_date: "2026-12-27",
    week: 3,
    sets: [{ kg: 80, reps: "8" }],
    difficulty: "grinder",
    logged_rpe: 9,
    shoulder_off: true
});
assert.equal(fromRemote.difficulty, "grinder");
assert.equal(fromRemote.loggedRpe, 9);
assert.equal(fromRemote.shoulderOff, true);

assert.deepEqual(remoteRatingFromRow({}), {
    difficulty: null,
    loggedRpe: null,
    shoulderOff: false
});

const hydrated = mergeProgrammeLogRows({ exercises: {} }, [{
    exercise_key: "strength|Mon|Barbell bench press",
    session_date: "2026-12-27",
    week: 3,
    sets: [{ kg: 80, reps: "8" }],
    difficulty: "easy",
    logged_rpe: 6,
    shoulder_off: false
}]);
assert.equal(hydrated.changed, true);
assert.equal(hydrated.store.exercises["strength|Mon|Barbell bench press"][0].loggedRpe, 6);
assert.equal(hydrated.store.exercises["strength|Mon|Barbell bench press"][0].difficulty, "easy");

const localWins = mergeProgrammeLogRows({
    exercises: {
        "strength|Mon|Barbell bench press": [{
            date: "2026-12-27",
            week: 3,
            sets: [{ kg: 82.5, reps: "8" }],
            difficulty: "good",
            loggedRpe: 8,
            shoulderOff: true
        }]
    }
}, [{
    exercise_key: "strength|Mon|Barbell bench press",
    session_date: "2026-12-27",
    week: 3,
    sets: [{ kg: 80, reps: "8" }],
    difficulty: "easy",
    logged_rpe: 6,
    shoulder_off: false
}]);
assert.equal(localWins.changed, false);
assert.equal(localWins.store.exercises["strength|Mon|Barbell bench press"][0].sets[0].kg, 82.5);
assert.equal(localWins.store.exercises["strength|Mon|Barbell bench press"][0].loggedRpe, 8);
assert.equal(localWins.store.exercises["strength|Mon|Barbell bench press"][0].shoulderOff, true);

const filledMissing = mergeProgrammeLogRows({
    exercises: {
        "strength|Mon|Barbell bench press": [{
            date: "2026-12-27",
            week: 3,
            sets: [{ kg: 80, reps: "8" }]
        }]
    }
}, [{
    exercise_key: "strength|Mon|Barbell bench press",
    session_date: "2026-12-27",
    week: 3,
    sets: [{ kg: 80, reps: "8" }],
    difficulty: "good",
    logged_rpe: 7,
    shoulder_off: true
}]);
assert.equal(filledMissing.changed, true);
assert.equal(filledMissing.store.exercises["strength|Mon|Barbell bench press"][0].difficulty, "good");
assert.equal(filledMissing.store.exercises["strength|Mon|Barbell bench press"][0].loggedRpe, 7);
assert.equal(filledMissing.store.exercises["strength|Mon|Barbell bench press"][0].shoulderOff, true);
assert.equal(filledMissing.store.exercises["strength|Mon|Barbell bench press"][0].sets[0].kg, 80);

const missingDuration = validateCardioInput({ activityType: "Run", date: "2026-12-27", week: 2 });
assert.equal(missingDuration.ok, false);

const zeroDuration = validateCardioInput({
    activityType: "Run",
    durationMin: 0,
    date: "2026-12-27",
    week: 2
});
assert.equal(zeroDuration.ok, false);

const tooLong = validateCardioInput({
    activityType: "Walk",
    durationMin: 1441,
    date: "2026-12-27"
});
assert.equal(tooLong.ok, false);

const otherBlank = validateCardioInput({
    activityType: "Other",
    customActivity: "  ",
    durationMin: 20,
    date: "2026-12-27"
});
assert.equal(otherBlank.ok, false);

const badDistance = validateCardioInput({
    activityType: "Cycle",
    durationMin: 40,
    distanceKm: 501,
    date: "2026-12-27"
});
assert.equal(badDistance.ok, false);

const badRpe = validateCardioInput({
    activityType: "Row",
    durationMin: 25,
    rpe: 10.5,
    date: "2026-12-27"
});
assert.equal(badRpe.ok, false);

const custom = validateCardioInput({
    id: "11111111-1111-4111-8111-111111111111",
    activityType: "Other",
    customActivity: " Ski erg ",
    durationMin: "18",
    distanceKm: "3.456",
    rpe: "6.5",
    notes: "  smooth  ",
    date: "2026-12-27",
    week: 4
});
assert.equal(custom.ok, true);
assert.equal(custom.session.activityType, "Ski erg");
assert.equal(custom.session.durationMin, 18);
assert.equal(custom.session.distanceKm, 3.46);
assert.equal(custom.session.rpe, 6.5);
assert.equal(custom.session.notes, "smooth");

const remote = cardioToRemote(custom.session, "user-1");
assert.equal(remote.activity_type, "Ski erg");
assert.equal(remote.duration_min, 18);
assert.equal(remote.distance_km, 3.46);
assert.equal(remote.user_id, "user-1");
assert.equal(remote.session_date, "2026-12-27");

const roundTrip = cardioFromRemote({
    id: custom.session.id,
    session_date: "2026-12-27",
    week: 4,
    activity_type: "Ski erg",
    duration_min: 18,
    distance_km: 3.46,
    rpe: 6.5,
    notes: "smooth"
});
assert.equal(roundTrip.activityType, "Ski erg");
assert.equal(roundTrip.durationMin, 18);

let store = normalizeCardioStore({ sessions: [] });
store = upsertCardioSession(store, custom.session);
store = upsertCardioSession(store, validateCardioInput({
    id: "22222222-2222-4222-8222-222222222222",
    activityType: "Run",
    durationMin: 30,
    date: "2026-12-20",
    week: 3
}).session);
const grouped = sessionsForWeek(store, 4);
assert.equal(grouped.thisWeek.length, 1);
assert.equal(grouped.thisWeek[0].activityType, "Ski erg");
assert.equal(grouped.rest.length, 1);

const mergedCardio = mergeCardioRows(store, [{
    id: "33333333-3333-4333-8333-333333333333",
    session_date: "2026-12-26",
    week: 4,
    activity_type: "Walk",
    duration_min: 25,
    distance_km: null,
    rpe: 4,
    notes: null
}]);
assert.equal(mergedCardio.changed, true);
assert.equal(mergedCardio.store.sessions.some((item) => item.activityType === "Walk"), true);

const keepLocal = mergeCardioRows(store, [{
    id: custom.session.id,
    session_date: "2026-12-27",
    week: 4,
    activity_type: "Swim",
    duration_min: 10
}]);
assert.equal(keepLocal.store.sessions.find((item) => item.id === custom.session.id).activityType, "Ski erg");

const deleted = removeCardioSession(mergedCardio.store, "33333333-3333-4333-8333-333333333333");
assert.equal(deleted.sessions.some((item) => item.id === "33333333-3333-4333-8333-333333333333"), false);
const skipDeleted = mergeCardioRows(deleted, [{
    id: "33333333-3333-4333-8333-333333333333",
    session_date: "2026-12-26",
    week: 4,
    activity_type: "Walk",
    duration_min: 25
}]);
assert.equal(skipDeleted.changed, false);

const mommyKey = "custom|muscle-mommy|muscle-mommy-Day 1-1";
const brodetteKey = "custom|builtin-brodette|builtin-brodette-Mon-0";
assert.notEqual(mommyKey, brodetteKey);

const mommyMapped = programmeLogToRemote(mommyKey, {
    date: "2026-12-28",
    week: 1,
    sets: [{ kg: 70, reps: "8" }],
    difficulty: "good",
    loggedRpe: 8,
    shoulderOff: false
}, "user-1");
assert.equal(mommyMapped.exercise_key, mommyKey);
assert.equal(mommyMapped.logged_rpe, 8);
assert.equal(mommyMapped.shoulder_off, false);

const mommyHydrated = mergeProgrammeLogRows({
    exercises: {
        [brodetteKey]: [{
            date: "2026-12-28",
            week: 1,
            sets: [{ kg: 50, reps: "8" }],
            difficulty: "easy",
            loggedRpe: 6,
            shoulderOff: false
        }]
    }
}, [{
    exercise_key: mommyKey,
    session_date: "2026-12-28",
    week: 1,
    sets: [{ kg: 70, reps: "8" }],
    difficulty: "good",
    logged_rpe: 8,
    shoulder_off: false
}]);
assert.equal(mommyHydrated.store.exercises[brodetteKey][0].sets[0].kg, 50);
assert.equal(mommyHydrated.store.exercises[mommyKey][0].loggedRpe, 8);
assert.equal(mommyHydrated.store.exercises[mommyKey][0].difficulty, "good");

console.log("cardio and sync checks passed");
