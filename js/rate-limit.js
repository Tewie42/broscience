export function createRateLimit({ minGapMs = 2000, maxPerMinute = 8 } = {}) {
    const stamps = [];
    return function allow(now = Date.now()) {
        while (stamps.length && now - stamps[0] > 60000) stamps.shift();
        if (stamps.length && now - stamps[stamps.length - 1] < minGapMs) {
            return "Wait a couple of seconds before sending another message.";
        }
        if (stamps.length >= maxPerMinute) return "Slow down for a minute.";
        stamps.push(now);
        return "";
    };
}
