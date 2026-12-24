"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Session = void 0;
const crypto_1 = require("crypto");
const net_1 = require("net");
const util_1 = require("util");
const Cookie_1 = require("./Cookie");
const interface_1 = require("../interface");
const utils_1 = require("../utils");
const Client_1 = require("./Client");
const Response_1 = require("./Response");
const clientHello_1 = require("../utils/clientHello");
const profiles_1 = require("../utils/profiles");
const headers_1 = require("../utils/headers");
const formData_1 = require("../utils/formData");
const proxy_1 = require("../utils/proxy");
const __version__ = require("../../package.json").version;
// For app profiles whose real headers are unknown.
const DEFAULT_HEADERS = {
    "User-Agent": `node-awesome-tls/${__version__}`,
    "Accept-Encoding": "gzip, deflate, br",
    Accept: "*/*",
    Connection: "keep-alive",
};
const KNOWN_IDENTIFIERS = new Set(Object.values(interface_1.ClientIdentifier));
class Session {
    config;
    jar = new Cookie_1.Cookies();
    sessionId;
    tlsProfile;
    browserHeaders;
    constructor(config = {}) {
        (0, proxy_1.validateProxy)(config.proxy);
        if (config.disableIPV4 && config.disableIPV6) {
            throw new utils_1.TlsClientError("disableIPV4 and disableIPV6 can't both be set");
        }
        this.config = config;
        this.sessionId = config.sessionId || (0, crypto_1.randomUUID)();
        if (config.hexClientHello) {
            const client = (0, clientHello_1.parseClientHello)(config.hexClientHello);
            this.tlsProfile = { customTlsClient: client };
            // The capture doesn't contain the browser version, so use the newest known one.
            const similar = (0, clientHello_1.guessSimilarProfile)(client);
            this.browserHeaders = similar && (0, headers_1.getBrowserHeaders)(similar);
        }
        else {
            const identifier = config.clientIdentifier || interface_1.ClientIdentifier.chrome_159;
            // The native library silently uses its default profile for unknown names.
            if (!KNOWN_IDENTIFIERS.has(identifier)) {
                throw new utils_1.TlsClientError(`Unknown clientIdentifier: ${identifier}`);
            }
            this.tlsProfile = profiles_1.PROFILES[identifier] || { tlsClientIdentifier: identifier };
            this.browserHeaders = (0, headers_1.getBrowserHeaders)(identifier);
        }
        if (config.randomTlsExtensionOrder !== undefined) {
            this.tlsProfile = { ...this.tlsProfile, withRandomTLSExtensionOrder: config.randomTlsExtensionOrder };
        }
    }
    async cookies() {
        return this.jar.fetchAllCookies(this.lookupCookies);
    }
    get(url, options = {}) { return this.execute("GET", url, options); }
    delete(url, options = {}) { return this.execute("DELETE", url, options); }
    options(url, options = {}) { return this.execute("OPTIONS", url, options); }
    head(url, options = {}) { return this.execute("HEAD", url, options); }
    post(url, options = {}) { return this.execute("POST", url, options); }
    patch(url, options = {}) { return this.execute("PATCH", url, options); }
    put(url, options = {}) { return this.execute("PUT", url, options); }
    /** The cookies the native library has for a URL, or null if the session isn't open. */
    lookupCookies = (url) => (Client_1.Client.isReady() ? Client_1.Client.getInstance().getCookies(this.sessionId, url) : null);
    async close() {
        // cookies() still works after closing, when the native library can't be asked anymore.
        await this.jar.refresh(this.lookupCookies);
        return Client_1.Client.getInstance().destroySession(this.sessionId);
    }
    async execute(method, url, options = {}) {
        (0, proxy_1.validateProxy)(options.proxy);
        const cookies = await this.jar.addRequest(options.cookies || {}, url.toString());
        const encoded = await encodeBody(options.body);
        const resolved = this.resolveHeaders(method, toHeaderObject(options.headers ?? this.config.headers));
        const { headers, order, host } = prepareHeaders(encoded.contentType ? withContentType(resolved, encoded) : resolved);
        const headerOrder = options.headerOrder || this.config.headerOrder;
        const response = await Client_1.Client.getInstance().request({
            ...this.tlsProfile,
            ...prepareBody(encoded.body),
            sessionId: this.sessionId,
            requestUrl: url.toString(),
            requestMethod: method,
            requestHostOverride: options.hostOverride || host || null,
            requestCookies: cookies,
            headers,
            headerOrder: headerOrder ? headerOrder.map((name) => name.toLowerCase()) : order,
            connectHeaders: prepareConnectHeaders(options.connectHeaders || this.config.connectHeaders),
            followRedirects: options.followRedirects ?? false,
            isByteResponse: options.byteResponse ?? false,
            proxyUrl: options.proxy || this.config.proxy || "",
            isRotatingProxy: options.isRotatingProxy ?? this.config.isRotatingProxy ?? false,
            timeoutMilliseconds: this.config.timeout || 0,
            insecureSkipVerify: this.config.insecureSkipVerify ?? false,
            serverNameOverwrite: this.config.serverNameOverwrite || "",
            localAddress: prepareLocalAddress(this.config.localAddress),
            disableIPV4: this.config.disableIPV4 ?? false,
            disableIPV6: this.config.disableIPV6 ?? false,
            withDebug: this.config.debug ?? false,
        });
        await this.jar.addResponse(response, response.target || url.toString(), this.lookupCookies);
        return new Response_1.Response(response);
    }
    /** The headers a request is sent with when none, or no User-Agent, were given. */
    resolveHeaders(method, headers) {
        if (!headers) {
            if (!this.browserHeaders) return DEFAULT_HEADERS;
            if (method === "GET" || method === "HEAD") return this.browserHeaders.navigation;
            // The other methods are not page visits, so leave out the headers that claim so.
            const { "Accept-Encoding": encoding, "Accept-Language": language } = this.browserHeaders.navigation;
            return { ...this.browserHeaders.identity, Accept: "*/*", "Accept-Encoding": encoding, "Accept-Language": language, Cookie: null };
        }
        const names = new Set(Object.keys(headers).map((name) => name.toLowerCase()));
        if (names.has("user-agent")) return headers;
        // Without a User-Agent the native library would announce itself as "Go-http-client".
        const identity = this.browserHeaders?.identity || { "User-Agent": DEFAULT_HEADERS["User-Agent"] };
        const missing = Object.entries(identity).filter(([name]) => !names.has(name.toLowerCase()));
        return { ...Object.fromEntries(missing), ...headers };
    }
}
exports.Session = Session;
/** Converts Headers, Map and [name, value] lists to an object. Object.entries() finds nothing in the first two. */
function toHeaderObject(headers) {
    if (typeof headers?.[Symbol.iterator] !== "function") return headers;
    const result = {};
    for (const [name, value] of headers) result[name] = name in result ? [].concat(result[name], value) : value;
    return result;
}
function prepareHeaders(input) {
    const headers = {};
    const order = [];
    let host;
    for (const [name, value] of Object.entries(input)) {
        const key = name.toLowerCase();
        order.push(key);
        if (value === undefined || value === null) {
            // An empty value is the only way to keep the library from sending its own User-Agent.
            if (key === "user-agent") headers[name] = "";
            continue;
        }
        if (key === "host") host = String(value);
        // The library calculates content-length itself; sending it twice breaks requests.
        else if (key !== "content-length") headers[name] = Array.isArray(value) ? value.join(", ") : String(value);
    }
    return { headers, order, host };
}
/** Encodes forms and binary objects, which JSON would turn into "{}". Other bodies are returned unchanged. */
async function encodeBody(body) {
    if (body instanceof URLSearchParams) {
        return { body: body.toString(), contentType: "application/x-www-form-urlencoded;charset=UTF-8" };
    }
    // Only the encoder knows the boundary, so a Content-Type given by the caller can't be right.
    if (body instanceof FormData) return { ...await (0, formData_1.encodeFormData)(body), override: true };
    if (body instanceof Blob) return { body: Buffer.from(await body.arrayBuffer()), contentType: body.type };
    if (util_1.types.isAnyArrayBuffer(body)) return { body: Buffer.from(body) };
    if (ArrayBuffer.isView(body)) return { body: Buffer.from(body.buffer, body.byteOffset, body.byteLength) };
    // ReadableStream and Node.js streams. The native library needs the whole body at once.
    if (typeof body?.[Symbol.asyncIterator] === "function") {
        const chunks = [];
        for await (const chunk of body) chunks.push(Buffer.from(chunk));
        return { body: Buffer.concat(chunks) };
    }
    return { body };
}
function withContentType(headers, { contentType, override }) {
    const name = Object.keys(headers).find((key) => key.toLowerCase() === "content-type");
    if (name && !override) return headers;
    return { ...headers, [name || "Content-Type"]: contentType };
}
function prepareBody(body) {
    if (body === undefined || body === null) return { requestBody: null, isByteRequest: false };
    if (body instanceof Uint8Array) {
        return { requestBody: Buffer.from(body.buffer, body.byteOffset, body.byteLength).toString("base64"), isByteRequest: true };
    }
    return { requestBody: typeof body === "string" ? body : JSON.stringify(body), isByteRequest: false };
}
function prepareConnectHeaders(headers) {
    return Object.fromEntries(Object.entries(toHeaderObject(headers) || {}).map(([name, value]) => [name, [].concat(value).map(String)]));
}
/** The library wants "ip:port"; port 0 lets the system choose one. */
function prepareLocalAddress(address) {
    if (!address) return null;
    const version = (0, net_1.isIP)(address);
    if (version === 0) return address;
    return version === 6 ? `[${address}]:0` : `${address}:0`;
}
