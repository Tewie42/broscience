const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER = "abcdefghijkmnopqrstuvwxyz";
const DIGITS = "23456789";
const SYMBOLS = "!@#$%*+-?";
const ALL = UPPER + LOWER + DIGITS + SYMBOLS;
const AMBIGUOUS = /[0O1lI]/;

function randomBelow(limit) {
    const max = 256 - (256 % limit);
    const bytes = new Uint8Array(1);
    let value = max;
    while (value >= max) {
        crypto.getRandomValues(bytes);
        value = bytes[0];
    }
    return value % limit;
}

function pick(set) {
    return set[randomBelow(set.length)];
}

export function generateStrongPassword(length = 16) {
    const chars = [UPPER, LOWER, DIGITS, SYMBOLS].map(pick);
    while (chars.length < length) chars.push(pick(ALL));
    for (let index = chars.length - 1; index > 0; index -= 1) {
        const swap = randomBelow(index + 1);
        const current = chars[index];
        chars[index] = chars[swap];
        chars[swap] = current;
    }
    return chars.join("");
}

export function isUsableGeneratedPassword(value) {
    if (typeof value !== "string" || value.length < 8 || AMBIGUOUS.test(value)) return false;
    const has = (set) => [...value].some((char) => set.includes(char));
    return has(UPPER) && has(LOWER) && has(DIGITS) && has(SYMBOLS);
}
