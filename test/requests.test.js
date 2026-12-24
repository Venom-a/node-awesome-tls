"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const net = require("node:net");
const { Readable } = require("node:stream");
const { Session, initTLS, destroyTLS, fetch } = require("..");

let server, base, active = 0, peak = 0;

before(async () => {
    await initTLS();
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
        if (url.pathname === "/set") return res.writeHead(200, { "set-cookie": url.searchParams.getAll("c") }).end();
        if (url.pathname === "/hop") return res.writeHead(302, { location: "/a/b/echo", "set-cookie": "deep=1; Path=/a; HttpOnly" }).end();
        if (url.pathname === "/cookies") res.setHeader("set-cookie", ["a=1; Path=/", "b=2; Path=/"]);
        res.setHeader("X-Test", "yes");
        res.end(JSON.stringify({
            method: req.method, url: req.url, headers: req.headers, port: req.socket.remotePort,
            names: req.rawHeaders.filter((_, i) => i % 2 === 0).map((n) => n.toLowerCase()),
            body: Buffer.concat(chunks).toString("hex"),
        }));
    });
    // Lets the server act as a proxy, so that tests can use any host name.
    server.on("connect", (req, socket) => {
        const target = net.connect(server.address().port, "127.0.0.1", () => socket.write("HTTP/1.1 200 OK\r\n\r\n"));
        target.on("error", () => socket.destroy());
        socket.on("error", () => target.destroy());
        socket.pipe(target).pipe(socket);
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${server.address().port}`;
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

test("sends FormData bodies as multipart forms", async () => {
    const session = new Session();
    const form = new FormData();
    form.append("name", "héllo");
    form.append("tag", "a");
    form.append("tag", "b\nc");
    form.append('we"ird', "x");
    form.append("file", new Blob([Buffer.from([0, 255, 128, 13, 10])], { type: "image/png" }), "é.png");
    for (const headers of [undefined, { "content-type": "multipart/form-data" }]) {
        const echo = await (await session.post(`${base}/echo`, { body: form, headers })).json();
        const type = echo.headers["content-type"];
        assert.match(type, /^multipart\/form-data; boundary=----WebKitFormBoundary[A-Za-z0-9]{16}$/);
        assert.equal(echo.names.filter((n) => n === "content-type").length, 1);
        // Node's own parser has to read back what was sent.
        const parsed = await new globalThis.Response(Buffer.from(echo.body, "hex"), { headers: { "content-type": type } }).formData();
        assert.equal(parsed.get("name"), "héllo");
        assert.deepEqual(parsed.getAll("tag"), ["a", "b\r\nc"]);
        assert.equal(parsed.get('we"ird'), "x");
        const file = parsed.get("file");
        assert.deepEqual([file.name, file.type], ["é.png", "image/png"]);
        assert.deepEqual(Buffer.from(await file.arrayBuffer()), Buffer.from([0, 255, 128, 13, 10]));
    }
    await session.close();
});

test("sends URLSearchParams bodies as urlencoded forms", async () => {
    const session = new Session();
    const body = new URLSearchParams({ name: "héllo wörld", b: "1&2" });
    const echo = await (await session.post(`${base}/echo`, { body })).json();
    assert.equal(echo.headers["content-type"], "application/x-www-form-urlencoded;charset=UTF-8");
    assert.equal(Buffer.from(echo.body, "hex").toString(), body.toString());
    const own = await (await session.post(`${base}/echo`, { body, headers: { "content-type": "text/custom" } })).json();
    assert.equal(own.headers["content-type"], "text/custom");
    await session.close();
});

test("sends Blob and ArrayBuffer bodies as raw bytes", async () => {
    const session = new Session();
    const send = async (body, headers) => (await (await session.post(`${base}/echo`, { body, headers })).json());
    const bytes = Uint8Array.from([0, 255, 128, 13, 10]);
    const buffer = await send(bytes.buffer);
    assert.equal(buffer.body, "00ff800d0a");
    assert.equal(buffer.headers["content-type"], undefined);
    assert.equal((await send(new DataView(bytes.buffer, 1, 2))).body, "ff80", "only the viewed part is sent");
    assert.equal((await send(new ArrayBuffer(0))).body, "");
    const blob = await send(new Blob([bytes], { type: "image/png" }));
    assert.equal(blob.body, "00ff800d0a");
    assert.equal(blob.headers["content-type"], "image/png");
    assert.equal((await send(new Blob([bytes]))).headers["content-type"], undefined);
    const own = await send(new Blob([bytes], { type: "image/png" }), { "Content-Type": "image/webp" });
    assert.equal(own.headers["content-type"], "image/webp");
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

const setCookies = (...cookies) => `/set?${cookies.map((c) => `c=${encodeURIComponent(c)}`).join("&")}`;
const listCookies = async (session) => (await session.cookies()).map((c) => `${c.key}=${c.value} ${c.domain}${c.path}`).sort();

test("cookies() matches what the server set, deleted and expired", async () => {
    const session = new Session();
    await session.get(base + setCookies("a=1; Path=/", "b=1; Path=/", "admin=1; Path=/admin; HttpOnly", "short=1; Path=/; Max-Age=1"));
    assert.deepEqual(await listCookies(session), ["a=1 127.0.0.1/", "admin=1 127.0.0.1/admin", "b=1 127.0.0.1/", "short=1 127.0.0.1/"]);
    assert.equal((await session.cookies()).find((c) => c.key === "admin").httpOnly, true);
    await session.get(base + setCookies("a=; Path=/; Max-Age=0", "b=2; Path=/"));
    await session.get(`${base}/hop`, { followRedirects: true });
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const expected = ["admin=1 127.0.0.1/admin", "b=2 127.0.0.1/", "deep=1 127.0.0.1/a"];
    assert.deepEqual(await listCookies(session), expected);
    await session.close();
    assert.deepEqual(await listCookies(session), expected, "still available after closing");
});

test("cookies() keeps domains apart", async () => {
    const session = new Session({ proxy: base });
    await session.get(`http://www.shop.test${setCookies("all=1; Domain=shop.test; Path=/", "own=1; Path=/", "bad=1; Domain=other.test")}`);
    await session.get(`http://api.shop.test${setCookies("own=2; Path=/")}`);
    const echo = await (await session.get("http://api.shop.test/echo")).json();
    assert.deepEqual(echo.headers.cookie.split("; ").sort(), ["all=1", "own=2"]);
    assert.deepEqual(await listCookies(session), ["all=1 shop.test/", "own=1 www.shop.test/", "own=2 api.shop.test/"]);
    await session.close();
});

test("rejects cookies that can't be sent and skips empty ones", async () => {
    const session = new Session();
    for (const cookies of [{ a: "x;y" }, { a: "é" }, { a: "x\\y" }, { a: "x\ny" }, { "": "x" }, { "a=b": "x" }]) {
        await assert.rejects(session.get(`${base}/echo`, { cookies }), { name: "TlsClientError", message: /can't be sent in a cookie/ });
    }
    const echo = await (await session.get(`${base}/echo`, { cookies: { n: 5, b64: "aGk==", json: '{"k":1}', u: undefined, z: null } })).json();
    assert.deepEqual(echo.headers.cookie.split("; ").sort(), ["b64=aGk==", 'json={"k":1}', "n=5"]);
    assert.deepEqual(await listCookies(session), ["b64=aGk== 127.0.0.1/", 'json={"k":1} 127.0.0.1/', "n=5 127.0.0.1/"]);
    await session.close();
});

test("accepts Headers, Map and lists as headers", async () => {
    const pairs = [["authorization", "Bearer T"], ["x-a", "1"]];
    for (const headers of [new Headers(pairs), new Map(pairs), pairs]) {
        const session = new Session({ headers });
        for (const options of [{}, { headers }]) {
            const echo = await (await session.get(`${base}/echo`, options)).json();
            assert.equal(echo.headers.authorization, "Bearer T");
            assert.equal(echo.headers["x-a"], "1");
            assert.match(echo.headers["user-agent"], /Chrome/);
        }
        await session.close();
    }
});

test("sends streams completely", async () => {
    const session = new Session();
    const bytes = Buffer.from([0, 255, 128, 13, 10]);
    for (const body of [new Blob([bytes]).stream(), Readable.from([bytes.subarray(0, 2), bytes.subarray(2)])]) {
        const echo = await (await session.post(`${base}/echo`, { body })).json();
        assert.equal(echo.body, "00ff800d0a");
    }
    const failing = Readable.from((async function* () { yield "a"; throw new Error("read failed"); })());
    await assert.rejects(session.post(`${base}/echo`, { body: failing }), /read failed/);
    await session.close();
});

// These used to crash the process when the session was closed.
test("rejects options the native library can't use", async () => {
    for (const proxy of ["127.0.0.1:8080", "user:secret@host:80", "ftp://host:80", "http://bad host:80", "http://u:se%zzcret@host:80", "http://", " http://host:80", "http://[:]:80", "http://{ip}:80", 5]) {
        assert.throws(() => new Session({ proxy }), (err) => err.name === "TlsClientError" && /Invalid proxy/.test(err.message) && !/secret/.test(err.message));
        await assert.rejects(fetch(`${base}/echo`, { options: { proxy } }), /Invalid proxy/);
    }
    for (const proxy of ["http://host", "https://u:p%40x@host:80/", "socks5://u:p@1.2.3.4:80", "socks5h://host:80", "socks4://host:80", "http://[::1]:80"]) {
        new Session({ proxy });
    }
    assert.throws(() => new Session({ disableIPV4: true, disableIPV6: true }), /can't both be set/);
});

test("never ignores an invalid proxy on an open session", async () => {
    const session = new Session();
    await session.get(`${base}/echo`);
    await assert.rejects(session.get(`${base}/echo`, { proxy: "127.0.0.1:8080" }), /Invalid proxy/);
    assert.equal((await session.get(`${base}/echo`)).status, 200);
    await session.close();
});

test("survives sessions the native library fails to create", async () => {
    const session = new Session({ localAddress: "invalid" });
    await assert.rejects(session.get(`${base}/echo`), /failed to build client/);
    await assert.rejects(session.get(`${base}/echo`), /could not be created/);
    assert.deepEqual(await session.cookies(), []);
    await session.close();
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
