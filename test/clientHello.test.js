"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const net = require("node:net");
const { Session, ClientIdentifier, initTLS, destroyTLS } = require("..");
const { parseClientHello } = require("../dist/utils/clientHello");

/** Accepts one connection, records the first TLS record and hangs up. */
async function captureClientHello(options) {
    let server;
    const captured = new Promise((resolve) => {
        server = net.createServer((socket) => {
            let data = Buffer.alloc(0);
            socket.on("error", () => {});
            socket.on("data", (chunk) => {
                data = Buffer.concat([data, chunk]);
                if (data.length >= 5 && data.length >= 5 + data.readUInt16BE(3)) {
                    resolve(data.subarray(0, 5 + data.readUInt16BE(3)).toString("hex"));
                    socket.destroy();
                }
            });
        });
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const session = new Session({ timeout: 5000, serverNameOverwrite: "example.com", ...options });
    const request = session.get(`https://127.0.0.1:${server.address().port}/`).then(() => null, (err) => err);
    const hello = await Promise.race([captured, request.then((err) => { throw err; })]);
    await request;
    await session.close();
    server.close();
    return hello;
}

// The ECH payload length is random in some profiles, but fixed once captured.
before(() => initTLS());
after(() => destroyTLS());

for (const id of ["chrome_131", "chrome_150", "firefox_148", "safari_ios_18_5", "okhttp4_android_13"]) {
    test(`replays a captured ${id} ClientHello`, async () => {
        const original = await captureClientHello({ clientIdentifier: ClientIdentifier[id] });
        const replayed = await captureClientHello({ hexClientHello: original });
        assert.notEqual(replayed, original, "random fields must differ");
        const { trustAnchorsPayload: a, ...expected } = parseClientHello(original);
        const { trustAnchorsPayload: b, ...actual } = parseClientHello(replayed);
        assert.deepEqual(actual, expected);
        // Unsorted trust anchors are shuffled by the library, like Chrome does.
        assert.equal(b.length, a.length);
        assert.equal(replayed.length, original.length);
    });
}

test("chrome_159 shuffles its extensions, chrome_154 only when asked", async () => {
    const orders = async (options) => {
        const seen = new Set();
        for (let i = 0; i < 6; i++) seen.add(parseClientHello(await captureClientHello(options)).ja3String);
        return seen;
    };
    assert.ok((await orders({ clientIdentifier: "chrome_159" })).size > 1);
    assert.equal((await orders({ clientIdentifier: "chrome_154" })).size, 1);
    assert.ok((await orders({ clientIdentifier: "chrome_154", randomTlsExtensionOrder: true })).size > 1);
    for (const ja3 of await orders({ clientIdentifier: "edge_159" })) {
        const ids = ja3.split(",")[2].split("-");
        assert.deepEqual([ids[0], ids.at(-1), ids.includes("51764")], ["2570", "2570", false]);
    }
});

test("rejects invalid input", () => {
    for (const hex of ["zz", "160", "1603010010", "1703010001" + "00", "160301000401000000"]) {
        assert.throws(() => parseClientHello(hex), /hexClientHello/, hex);
    }
});
