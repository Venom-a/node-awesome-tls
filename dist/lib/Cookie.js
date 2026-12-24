"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Cookies = void 0;
const tough_cookie_1 = require("tough-cookie");
const utils_1 = require("../utils");

const NAME = /^[\x21-\x3a\x3c\x3e-\x7e]+$/;
const VALUE = /^[\x20-\x3a\x3c-\x5b\x5d-\x7e]*$/;
// How the native library marks cookies that don't expire.
const NEVER = 253402300799;

/**
 * Describes the cookies of a session. The native library has the real cookie jar and decides what
 * is sent; `lookup(url)` returns its cookies for a URL, or null if the session isn't open.
 */
class Cookies extends tough_cookie_1.CookieJar {
    constructor() {
        super();
    }
    /** Returns all cookies, without those that expired or were deleted by the server. */
    async fetchAllCookies(lookup) {
        await this.refresh(lookup);
        return (await this.serialize()).cookies;
    }
    /** Updates the cookies to what the native library has now. */
    async refresh(lookup) {
        const known = new Map();
        for (const cookie of await this.store.getAllCookies()) {
            const host = cookie.domain.includes(":") ? `[${cookie.domain}]` : cookie.domain;
            const url = `https://${host}${cookie.path}`;
            if (!known.has(url)) known.set(url, lookup(url));
            const current = known.get(url);
            if (!current) continue;
            const match = current.find((c) => c.name === cookie.key && c.path === cookie.path && bareDomain(c) === cookie.domain);
            if (!match) await this.store.removeCookie(cookie.domain, cookie.path, cookie.key);
            else {
                cookie.value = match.value;
                cookie.expires = expiry(match);
                cookie.maxAge = null;
            }
        }
    }
    /** Adds the cookies of a response. */
    async addResponse(response, url, lookup) {
        for (const header of response.headers["set-cookie"] || []) {
            await this.setCookie(header, url, { ignoreError: true });
        }
        // Cookies set by a redirect are not in the headers of the final response.
        const names = new Set((await this.getCookies(url)).map((c) => c.key));
        if (Object.keys(response.cookies).every((name) => names.has(name))) return;
        for (const c of lookup(url) || []) {
            if (names.has(c.name)) continue;
            await this.store.putCookie(new tough_cookie_1.Cookie({
                key: c.name, value: c.value, domain: bareDomain(c), path: c.path, expires: expiry(c),
                secure: c.secure, httpOnly: c.httpOnly, hostOnly: !c.domain.startsWith("."),
            }));
        }
    }
    /** Adds the cookies given for a request and returns them as the native library wants them. */
    async addRequest(cookies, url) {
        const result = [];
        for (const [name, input] of Object.entries(cookies)) {
            if (input === undefined || input === null) continue;
            const value = String(input);
            // The native library would remove these characters and send the rest.
            if (!NAME.test(name) || !VALUE.test(value)) {
                throw new utils_1.TlsClientError(`Cookie ${JSON.stringify(name)} has characters that can't be sent in a cookie. `
                    + "Encode the value first, for example with encodeURIComponent()");
            }
            result.push({ name, value, path: "/" });
        }
        for (const { name, value, path } of result) {
            await this.setCookie(new tough_cookie_1.Cookie({ key: name, value, path }), url, { ignoreError: true });
        }
        return result;
    }
}
exports.Cookies = Cookies;
function bareDomain(cookie) {
    return cookie.domain.replace(/^\./, "").replace(/^\[|\]$/g, "").toLowerCase();
}
function expiry(cookie) {
    return cookie.expires > 0 && cookie.expires < NEVER ? new Date(cookie.expires * 1000) : "Infinity";
}
