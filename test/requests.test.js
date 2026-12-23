"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { Session, initTLS, destroyTLS, fetch } = require("..");

let server, base, active = 0, peak = 0;

before(async () => {
    server = http.createServer(async (req, res) => {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const url = new URL(req.url, base);
        if (url.pathname === "/slow") {
            peak = Math.max(peak, ++active);
            await new Promise((resolve) => setTimeout(resolve, 400));
            active--;
            return res.end("slow");
        }
        if (url.pathname === "/redirect") return res.writeHead(302, { location: "/echo", "set-cookie": "hop=1; Path=/" }).end();
        if (url.pathname === "/binary") return res.end(Buffer.from([0, 255, 128, 10]));
        if (url.pathname === "/cookies") res.setHeader("set-cookie", ["a=1; Path=/", "b=2; Path=/"]);
        res.setHeader("X-Test", "yes");
        res.end(JSON.stringify({
            method: req.method, url: req.url, headers: req.headers, port: req.socket.remotePort,
            names: req.rawHeaders.filter((_, i) => i % 2 === 0).map((n) => n.toLowerCase()),
            body: Buffer.concat(chunks).toString("hex"),
        }));
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${server.address().port}`;
    await initTLS();
});

after(async () => {
    await destroyTLS();
    server.close();
    server.closeAllConnections();
});

test("sends headers in order and returns Node-style headers", async () => {
    const session = new Session({ headers: { "x-b": "1", "x-a": "2", "user-agent": "ua" } });
    const res = await session.get(`${base}/echo?q=1`);
    const echo = await res.json();
    assert.equal(res.status, 200);
    assert.equal(res.ok, true);
    assert.equal(res.headers["x-test"], "yes");
    assert.equal(res.url, `${base}/echo?q=1`);
    assert.deepEqual(echo.names.filter((n) => /^x-|^user/.test(n)), ["x-b", "x-a", "user-agent"]);
    const ordered = await (await session.get(`${base}/echo`, { headerOrder: ["User-Agent", "X-A", "X-B"] })).json();
    assert.deepEqual(ordered.names.filter((n) => /^x-|^user/.test(n)), ["user-agent", "x-a", "x-b"]);
    assert.equal(ordered.port, echo.port, "the connection is reused");
    await session.close();
});

test("sends string, object and binary bodies", async () => {
    const session = new Session();
    const send = async (body, headers) => (await (await session.post(`${base}/echo`, { body, headers })).json());
    assert.equal(Buffer.from((await send("héllo", { "content-length": "99" })).body, "hex").toString(), "héllo");
    assert.equal(Buffer.from((await send({ a: 1 })).body, "hex").toString(), '{"a":1}');
    assert.equal((await send(Buffer.from([0, 255, 1]))).body, "00ff01");
    assert.equal(Buffer.from((await send("text", { "content-type": "image/png" })).body, "hex").toString(), "text");
    await session.close();
});

test("byteResponse returns plain base64", async () => {
    const res = await fetch(`${base}/binary`, { byteResponse: true });
    assert.deepEqual(Buffer.from(res.body, "base64"), Buffer.from([0, 255, 128, 10]));
});

test("keeps cookies per session", async () => {
    const session = new Session();
    const other = new Session();
    const res = await session.get(`${base}/cookies`);
    assert.deepEqual(res.cookies, { a: "1", b: "2" });
    assert.deepEqual(res.headers["set-cookie"], ["a=1; Path=/", "b=2; Path=/"]);
    const echo = await (await session.get(`${base}/deep/path`, { cookies: { a: "9", c: "3" } })).json();
    assert.deepEqual(echo.headers.cookie.split("; ").sort(), ["a=9", "b=2", "c=3"]);
    assert.equal((await (await other.get(`${base}/echo`)).json()).headers.cookie, undefined);
    assert.deepEqual((await session.cookies()).map((c) => c.key).sort(), ["a", "b", "c"]);
    await Promise.all([session.close(), other.close()]);
});

test("follows redirects only when asked", async () => {
    const session = new Session();
    assert.equal((await session.get(`${base}/redirect`)).status, 302);
    const res = await session.get(`${base}/redirect`, { followRedirects: true });
    assert.equal(res.status, 200);
    assert.equal(res.url, `${base}/echo`);
    await session.close();
});

test("applies hostOverride and localAddress", async () => {
    const session = new Session({ localAddress: "127.0.0.1" });
    const echo = await (await session.get(`${base}/echo`, { hostOverride: "example.test" })).json();
    assert.equal(echo.headers.host, "example.test");
    await session.close();
});

test("runs many requests at the same time", async () => {
    const session = new Session();
    const results = await Promise.all(Array.from({ length: 24 }, () => session.get(`${base}/slow`)));
    assert.ok(results.every((r) => r.body === "slow"));
    assert.ok(peak > 8, `peak concurrency was ${peak}`);
    await session.close();
});

test("rejects on failures instead of returning a response", async () => {
    const session = new Session({ timeout: 200 });
    await assert.rejects(session.get(`${base}/slow`), { name: "TlsClientError" });
    await assert.rejects(session.get("http://127.0.0.1:1/"), { name: "TlsClientError" });
    assert.throws(() => new Session({ clientIdentifier: "chrome_1" }), /Unknown clientIdentifier/);
    await session.close();
});
