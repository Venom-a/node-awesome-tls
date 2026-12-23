"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { Session, ClientIdentifier, initTLS, destroyTLS } = require("..");
const { getBrowserHeaders } = require("../dist/utils/headers");

let server, url;
before(async () => {
    server = http.createServer((req, res) => res.end(JSON.stringify(req.rawHeaders)));
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    url = `http://127.0.0.1:${server.address().port}/`;
    await initTLS();
});
after(async () => {
    await destroyTLS();
    server.close();
    server.closeAllConnections();
});

async function sent(sessionOptions, requestOptions, method = "get") {
    const session = new Session(sessionOptions);
    const raw = await (await session[method](url, requestOptions)).json();
    await session.close();
    return raw.filter((_, i) => i % 2 === 0).map((name, i) => [name.toLowerCase(), raw[i * 2 + 1]]);
}

test("sec-ch-ua matches real browsers", () => {
    const brands = (id) => getBrowserHeaders(id).identity["sec-ch-ua"];
    // Captured from the real browsers.
    assert.equal(brands("chrome_159"), '"Google Chrome";v="159", "Not/A)Brand";v="8", "Chromium";v="159"');
    assert.equal(brands("edge_159"), '"Microsoft Edge";v="159", "Not/A)Brand";v="8", "Chromium";v="159"');
    assert.equal(brands("brave_159_PSK"), '"Brave";v="159", "Not/A)Brand";v="8", "Chromium";v="159"');
    // Well-known published values.
    assert.equal(brands("chrome_131"), '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"');
    assert.equal(brands("chrome_120"), '"Not_A Brand";v="8", "Chromium";v="120", "Google Chrome";v="120"');
});

test("every browser profile has a matching User-Agent", () => {
    const appProfiles = /^(zalando|nike|mms|mesh|confirmed|cloudscraper)/;
    for (const id of Object.values(ClientIdentifier)) {
        const headers = getBrowserHeaders(id);
        if (appProfiles.test(id)) {
            assert.equal(headers, null, id);
            continue;
        }
        const userAgent = headers.identity["User-Agent"];
        const [name, ...rest] = id.replace(/_PSK(_PQ)?$/, "").split("_");
        const version = rest.filter((part) => /^\d+$/.test(part)).join(".");
        const token = { chrome: "Chrome/", brave: "Chrome/", edge: "Edg/", opera: "OPR/", firefox: "Firefox/", safari: "Version/", okhttp4: "okhttp/4" }[name];
        assert.ok(userAgent.includes(name === "okhttp4" ? token : token + version), `${id}: ${userAgent}`);
        assert.doesNotMatch(JSON.stringify(headers), /NaN|undefined/, id);
    }
});

test("sends the profile's headers when none are given", async () => {
    const headers = await sent({});
    const names = headers.map(([name]) => name).filter((name) => name !== "host");
    assert.deepEqual(names, ["connection", "sec-ch-ua", "sec-ch-ua-mobile", "sec-ch-ua-platform", "upgrade-insecure-requests",
        "user-agent", "accept", "sec-fetch-site", "sec-fetch-mode", "sec-fetch-user", "sec-fetch-dest", "accept-encoding",
        "accept-language", "priority"]);
    assert.match(Object.fromEntries(headers)["user-agent"], /Chrome\/159\.0\.0\.0 Safari\/537\.36$/);
    assert.match(Object.fromEntries(await sent({ clientIdentifier: "firefox_148" }))["user-agent"], /Firefox\/148\.0$/);
});

test("other methods don't claim to be page visits", async () => {
    const headers = Object.fromEntries(await sent({}, { body: "x" }, "post"));
    assert.match(headers["user-agent"], /Chrome\/159/);
    assert.equal(headers["sec-fetch-mode"], undefined);
    assert.equal(headers.accept, "*/*");
});

test("adds a missing User-Agent and leaves a given one alone", async () => {
    const added = Object.fromEntries(await sent({ clientIdentifier: "edge_159" }, { headers: { "X-Test": "1" } }));
    assert.match(added["user-agent"], /Edg\/159/);
    assert.match(added["sec-ch-ua"], /Microsoft Edge/);
    assert.equal(added["x-test"], "1");
    assert.equal(added["sec-fetch-mode"], undefined);
    const own = Object.fromEntries(await sent({ headers: { "User-Agent": "mine" } }));
    assert.equal(own["user-agent"], "mine");
    assert.equal(own["sec-ch-ua"], undefined);
    const none = Object.fromEntries(await sent({ headers: { "user-agent": null } }));
    assert.equal(none["user-agent"], undefined);
});
