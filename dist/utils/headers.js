"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getBrowserHeaders = getBrowserHeaders;
// Default headers that match each browser profile. A browser fingerprint combined with another
// client's User-Agent is easy to detect. The order of the keys is the order they are sent in;
// `cookie: null` only marks where the browser puts its cookies.

// Based on GenerateGreasedUserAgentBrandVersionList in Chromium's user_agent_utils.cc.
const GREASE_CHARS = [" ", "(", ":", "-", ".", "/", ")", ";", "=", "?", "_"];
const GREASE_VERSIONS = ["8", "99", "24"];
const BRAND_ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];

function brandList(brand, version, chromium) {
    const own = `"${brand}";v="${version}"`;
    const engine = `"Chromium";v="${chromium}"`;
    // Before 105 the placeholder brand did not follow the formula.
    if (chromium === 103) return `".Not/A)Brand";v="99", ${own}, ${engine}`;
    if (chromium === 104) return `${engine}, " Not A;Brand";v="99", ${own}`;
    const char = (offset) => GREASE_CHARS[(chromium + offset) % GREASE_CHARS.length];
    const grease = `"Not${char(0)}A${char(1)}Brand";v="${GREASE_VERSIONS[chromium % 3]}"`;
    const [greaseIndex, engineIndex, ownIndex] = BRAND_ORDERS[chromium % 6];
    const list = [];
    list[greaseIndex] = grease;
    list[engineIndex] = engine;
    list[ownIndex] = own;
    return list.join(", ");
}

const CHROMIUM_BROWSERS = {
    chrome: { brand: "Google Chrome" },
    edge: { brand: "Microsoft Edge", suffix: (version) => ` Edg/${version}.0.0.0` },
    brave: { brand: "Brave" },
    opera: { brand: "Opera", suffix: (version) => ` OPR/${version}.0.0.0`, chromiumOffset: 14 },
};

function chromium(name, version) {
    const { brand, suffix, chromiumOffset = 0 } = CHROMIUM_BROWSERS[name];
    const engine = version + chromiumOffset;
    const isBrave = name === "brave";
    const jxl = engine >= 159 && name !== "edge" ? "image/jxl," : "";
    const signedExchange = isBrave ? "" : `,application/signed-exchange;v=b3;q=${engine >= 110 ? "0.7" : "0.9"}`;
    const identity = {
        "sec-ch-ua": brandList(brand, version, engine),
        "sec-ch-ua-mobile": "?0",
        "sec-ch-ua-platform": '"Windows"',
        "User-Agent": `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${engine}.0.0.0 Safari/537.36${suffix ? suffix(version) : ""}`,
    };
    const { "User-Agent": userAgent, ...hints } = identity;
    return {
        identity,
        navigation: {
            Connection: "keep-alive",
            ...hints,
            "Upgrade-Insecure-Requests": "1",
            "User-Agent": userAgent,
            Accept: `text/html,application/xhtml+xml,application/xml;q=0.9,${jxl}image/avif,image/webp,image/apng,*/*;q=0.8${signedExchange}`,
            ...(isBrave && { "Sec-GPC": "1" }),
            "Sec-Fetch-Site": "none",
            "Sec-Fetch-Mode": "navigate",
            "Sec-Fetch-User": "?1",
            "Sec-Fetch-Dest": "document",
            "Accept-Encoding": engine >= 123 ? "gzip, deflate, br, zstd" : "gzip, deflate, br",
            "Accept-Language": isBrave ? "en-US,en;q=0.7" : "en-US,en;q=0.9",
            Cookie: null,
            ...(engine >= 124 && { Priority: "u=0, i" }),
        },
    };
}

function firefox(version) {
    // Firefox 110 to 119 reported rv:109.0.
    const revision = version >= 110 && version < 120 ? 109 : version;
    const identity = {
        "User-Agent": `Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:${revision}.0) Gecko/20100101 Firefox/${version}.0`,
    };
    return {
        identity,
        navigation: {
            ...identity,
            Accept: `text/html,application/xhtml+xml,application/xml;q=0.9,${version < 132 ? "image/avif,image/webp," : ""}*/*;q=0.8`,
            "Accept-Language": "en-US,en;q=0.5",
            "Accept-Encoding": version >= 126 ? "gzip, deflate, br, zstd" : "gzip, deflate, br",
            Connection: "keep-alive",
            Cookie: null,
            "Upgrade-Insecure-Requests": "1",
            "Sec-Fetch-Dest": "document",
            "Sec-Fetch-Mode": "navigate",
            "Sec-Fetch-Site": "none",
            "Sec-Fetch-User": "?1",
            ...(version >= 128 && { Priority: "u=0, i" }),
        },
    };
}

function safari(device, version) {
    const major = Number(version.split(".")[0]);
    // iOS 26 and later report a frozen system version.
    const system = (major >= 26 ? "18.6" : version).replace(/\./g, "_");
    const platform = {
        mac: "Macintosh; Intel Mac OS X 10_15_7",
        ios: `iPhone; CPU iPhone OS ${system} like Mac OS X`,
        ipad: `iPad; CPU OS ${system} like Mac OS X`,
    }[device];
    const suffix = device === "mac" ? "Safari/605.1.15" : "Mobile/15E148 Safari/604.1";
    const identity = {
        "User-Agent": `Mozilla/5.0 (${platform}) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${version} ${suffix}`,
    };
    const modern = major >= 17;
    return {
        identity,
        navigation: {
            ...(modern && { "Sec-Fetch-Dest": "document" }),
            ...identity,
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            ...(modern && { "Sec-Fetch-Site": "none", "Sec-Fetch-Mode": "navigate" }),
            "Accept-Language": "en-US,en;q=0.9",
            ...(major >= 18 && { Priority: "u=0, i" }),
            "Accept-Encoding": "gzip, deflate, br",
            Connection: "keep-alive",
            Cookie: null,
        },
    };
}

/**
 * Returns the default headers of a browser profile, or null for profiles of apps whose real
 * User-Agent is unknown.
 * - identity: what the browser sends with every request (User-Agent and client hints)
 * - navigation: everything it sends when opening a page, identity included
 */
function getBrowserHeaders(identifier) {
    const [, name, rest] = /^([a-z]+\d?)_(.+)$/.exec(identifier) || [];
    if (name in CHROMIUM_BROWSERS) return chromium(name, parseInt(rest, 10));
    if (name === "firefox") return firefox(parseInt(rest, 10));
    if (name === "safari") {
        const [, device, version] = /^(ios|ipad)?_?(.+)$/.exec(rest);
        return safari(device || "mac", version.replace(/_/g, "."));
    }
    if (name === "okhttp4") {
        const identity = { "User-Agent": "okhttp/4.12.0" };
        return { identity, navigation: { Connection: "Keep-Alive", "Accept-Encoding": "gzip", Cookie: null, ...identity } };
    }
    return null;
}
