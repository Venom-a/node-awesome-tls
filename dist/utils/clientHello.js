"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HTTP2_CHROME = void 0;
exports.parseClientHello = parseClientHello;
exports.guessSimilarProfile = guessSimilarProfile;
const tlsError_1 = require("./tlsError");

const GREASE = 0x0a0a;
const EXT = {
    supportedGroups: 10,
    pointFormats: 11,
    signatureAlgorithms: 13,
    alpn: 16,
    compressCertificate: 27,
    recordSizeLimit: 28,
    delegatedCredentials: 34,
    supportedVersions: 43,
    keyShare: 51,
    alpsOld: 17513,
    alps: 17613,
    trustAnchors: 51764,
    ech: 65037,
};
// Every extension the native library can put in a custom ClientHello.
const SUPPORTED_EXTENSIONS = new Set([
    GREASE, 0, 5, 18, 21, 23, 35, 41, 42, 44, 45, 13172, 65281, ...Object.values(EXT),
]);
const VERSIONS = { 0x0304: "1.3", 0x0303: "1.2", 0x0302: "1.1", 0x0301: "1.0", [GREASE]: "GREASE" };
const KEY_SHARES = {
    [GREASE]: "GREASE", 23: "P256", 24: "P384", 25: "P521", 29: "X25519",
    4588: "X25519MLKEM768", 25497: "X25519Kyber768",
};
const CERT_COMPRESSION = { 1: "zlib", 2: "brotli", 3: "zstd" };
const AEAD_TAG_LENGTH = 16;

// A ClientHello says nothing about HTTP/2, so use the settings of the browser it looks like.
const HTTP2_CHROME = {
    h2Settings: { HEADER_TABLE_SIZE: 65536, ENABLE_PUSH: 0, INITIAL_WINDOW_SIZE: 6291456, MAX_HEADER_LIST_SIZE: 262144 },
    h2SettingsOrder: ["HEADER_TABLE_SIZE", "ENABLE_PUSH", "INITIAL_WINDOW_SIZE", "MAX_HEADER_LIST_SIZE"],
    pseudoHeaderOrder: [":method", ":authority", ":scheme", ":path"],
    connectionFlow: 15663105,
};
exports.HTTP2_CHROME = HTTP2_CHROME;
const HTTP2_FIREFOX = {
    h2Settings: { HEADER_TABLE_SIZE: 65536, ENABLE_PUSH: 0, INITIAL_WINDOW_SIZE: 131072, MAX_FRAME_SIZE: 16384 },
    h2SettingsOrder: ["HEADER_TABLE_SIZE", "ENABLE_PUSH", "INITIAL_WINDOW_SIZE", "MAX_FRAME_SIZE"],
    pseudoHeaderOrder: [":method", ":path", ":authority", ":scheme"],
    connectionFlow: 12517377,
    headerPriority: { streamDep: 0, exclusive: false, weight: 41 },
};

class Reader {
    constructor(buffer) {
        this.buffer = buffer;
        this.offset = 0;
    }
    get done() { return this.offset >= this.buffer.length; }
    bytes(length) {
        if (this.offset + length > this.buffer.length) throw new tlsError_1.TlsClientError("Invalid hexClientHello: data is truncated");
        this.offset += length;
        return this.buffer.subarray(this.offset - length, this.offset);
    }
    uint(size) { return this.bytes(size).readUIntBE(0, size); }
    /** Reads a block that is prefixed with its own length. */
    block(lengthSize) { return new Reader(this.bytes(this.uint(lengthSize))); }
    /** Reads fixed-size integers until the end, replacing random GREASE values by the placeholder. */
    uints(size) {
        const values = [];
        while (!this.done) values.push(size === 2 ? normalizeGrease(this.uint(2)) : this.uint(size));
        return values;
    }
    strings() {
        const values = [];
        while (!this.done) values.push(this.block(1).buffer.toString("latin1"));
        return values;
    }
}

function normalizeGrease(value) {
    return (value & 0x0f0f) === 0x0a0a && value >> 8 === (value & 0xff) ? GREASE : value;
}

function lookup(table, value, what) {
    if (!(value in table)) throw new tlsError_1.TlsClientError(`hexClientHello uses an unsupported ${what}: ${value}`);
    return table[value];
}

const hex16 = (value) => value.toString(16).padStart(4, "0");
const signatureName = (value) => (value === GREASE ? "GREASE" : hex16(value));

/**
 * Converts a raw TLS record holding a ClientHello (hex) to the `customTlsClient` description the
 * native library understands. Random values, key shares, the SNI and ECH contents are always
 * generated per connection. Anything that can't be reproduced throws instead of being dropped,
 * because a silently different fingerprint is worse than an error.
 */
function parseClientHello(hex) {
    const clean = String(hex).replace(/\s+/g, "");
    if (!clean || clean.length % 2 || /[^0-9a-f]/i.test(clean)) {
        throw new tlsError_1.TlsClientError("Invalid hexClientHello: not a hex string");
    }
    const record = new Reader(Buffer.from(clean, "hex"));
    if (record.uint(1) !== 0x16) {
        throw new tlsError_1.TlsClientError("Invalid hexClientHello: expected a TLS handshake record (starting with 16)");
    }
    record.bytes(2);
    const handshake = record.block(2);
    if (handshake.uint(1) !== 0x01) throw new tlsError_1.TlsClientError("Invalid hexClientHello: not a ClientHello");
    const hello = handshake.block(3);
    const version = hello.uint(2);
    hello.bytes(32);
    hello.block(1);
    const ciphers = hello.block(2).uints(2);
    hello.block(1);

    const ids = [];
    const data = {};
    const extensions = hello.done ? new Reader(Buffer.alloc(0)) : hello.block(2);
    while (!extensions.done) {
        const id = normalizeGrease(extensions.uint(2));
        const body = extensions.block(2);
        if (!SUPPORTED_EXTENSIONS.has(id)) throw new tlsError_1.TlsClientError(`hexClientHello uses an unsupported extension: ${id}`);
        ids.push(id);
        data[id] = body;
    }

    const read = (id, fn, fallback = []) => (data[id] ? fn(data[id]) : fallback);
    const groups = read(EXT.supportedGroups, (r) => r.block(2).uints(2));
    const points = read(EXT.pointFormats, (r) => r.block(1).uints(1));
    const client = {
        ja3String: [version, ciphers.join("-"), ids.join("-"), groups.join("-"), points.join("-")].join(","),
        supportedSignatureAlgorithms: read(EXT.signatureAlgorithms, (r) => r.block(2).uints(2).map(signatureName)),
        supportedDelegatedCredentialsAlgorithms: read(EXT.delegatedCredentials, (r) => r.block(2).uints(2).map(hex16)),
        supportedVersions: read(EXT.supportedVersions, (r) => r.block(1).uints(2).map((v) => lookup(VERSIONS, v, "TLS version"))),
        keyShareCurves: read(EXT.keyShare, (r) => {
            const shares = r.block(2);
            const names = [];
            while (!shares.done) {
                names.push(lookup(KEY_SHARES, normalizeGrease(shares.uint(2)), "key share group"));
                shares.block(2);
            }
            return names;
        }),
        alpnProtocols: read(EXT.alpn, (r) => r.block(2).strings()),
        alpsProtocols: read(data[EXT.alps] ? EXT.alps : EXT.alpsOld, (r) => r.block(2).strings()),
        certCompressionAlgos: read(EXT.compressCertificate, (r) => r.block(1).uints(2).map((v) => lookup(CERT_COMPRESSION, v, "certificate compression"))),
        recordSizeLimit: read(EXT.recordSizeLimit, (r) => r.uint(2), 0),
        trustAnchorsPayload: read(EXT.trustAnchors, (r) => r.buffer.toString("hex"), ""),
    };
    if (data[EXT.ech]) {
        const ech = data[EXT.ech];
        ech.bytes(1);
        client.ECHCandidateCipherSuites = [{ kdfId: hex16(ech.uint(2)), aeadId: hex16(ech.uint(2)) }];
        ech.bytes(1);
        ech.block(2);
        // The library adds the AEAD tag itself.
        client.ECHCandidatePayloads = [ech.uint(2) - AEAD_TAG_LENGTH];
    }
    const isFirefox = !ciphers.includes(GREASE) && EXT.recordSizeLimit in data && EXT.delegatedCredentials in data;
    return { ...client, ...(isFirefox ? HTTP2_FIREFOX : HTTP2_CHROME) };
}

/** Returns the newest profile of the browser a parsed ClientHello belongs to, or null if unsure. */
function guessSimilarProfile(client) {
    if (client.pseudoHeaderOrder === HTTP2_FIREFOX.pseudoHeaderOrder) return "firefox_148";
    // Only Chromium sends application settings (ALPS).
    if (client.alpsProtocols.length) return "chrome_159";
    return null;
}
