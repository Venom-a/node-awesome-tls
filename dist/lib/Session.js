"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Session = void 0;
const crypto_1 = require("crypto");
const net_1 = require("net");
const Cookie_1 = require("./Cookie");
const interface_1 = require("../interface");
const utils_1 = require("../utils");
const Client_1 = require("./Client");
const Response_1 = require("./Response");
const clientHello_1 = require("../utils/clientHello");
const profiles_1 = require("../utils/profiles");
const __version__ = require("../../package.json").version;
const KNOWN_IDENTIFIERS = new Set(Object.values(interface_1.ClientIdentifier));
class Session {
    config;
    jar = new Cookie_1.Cookies();
    sessionId;
    tlsProfile;
    constructor(config = {}) {
        this.config = config;
        this.sessionId = config.sessionId || (0, crypto_1.randomUUID)();
        if (config.hexClientHello) {
            this.tlsProfile = { customTlsClient: (0, clientHello_1.parseClientHello)(config.hexClientHello) };
        }
        else {
            const identifier = config.clientIdentifier || interface_1.ClientIdentifier.chrome_131;
            // The native library silently uses its default profile for unknown names.
            if (!KNOWN_IDENTIFIERS.has(identifier)) {
                throw new utils_1.TlsClientError(`Unknown clientIdentifier: ${identifier}`);
            }
            this.tlsProfile = profiles_1.PROFILES[identifier] || { tlsClientIdentifier: identifier };
        }
        if (config.randomTlsExtensionOrder !== undefined) {
            this.tlsProfile = { ...this.tlsProfile, withRandomTLSExtensionOrder: config.randomTlsExtensionOrder };
        }
    }
    async cookies() {
        return this.jar.fetchAllCookies();
    }
    get(url, options = {}) { return this.execute("GET", url, options); }
    delete(url, options = {}) { return this.execute("DELETE", url, options); }
    options(url, options = {}) { return this.execute("OPTIONS", url, options); }
    head(url, options = {}) { return this.execute("HEAD", url, options); }
    post(url, options = {}) { return this.execute("POST", url, options); }
    patch(url, options = {}) { return this.execute("PATCH", url, options); }
    put(url, options = {}) { return this.execute("PUT", url, options); }
    async close() {
        return Client_1.Client.getInstance().destroySession(this.sessionId);
    }
    async execute(method, url, options = {}) {
        const { headers, order, host } = prepareHeaders(options.headers ?? this.config.headers ?? this.getDefaultHeaders());
        const cookies = await this.jar.mergeCookies(options.cookies || {}, url.toString());
        const headerOrder = options.headerOrder || this.config.headerOrder;
        const response = await Client_1.Client.getInstance().request({
            ...this.tlsProfile,
            ...prepareBody(options.body),
            sessionId: this.sessionId,
            requestUrl: url.toString(),
            requestMethod: method,
            requestHostOverride: options.hostOverride || host || null,
            requestCookies: cookies.map((cookie) => ({ ...cookie, path: "/" })),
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
        await this.jar.syncCookies(response.cookies, response.target || url.toString());
        return new Response_1.Response(response);
    }
    getDefaultHeaders() {
        return {
            "User-Agent": `node-awesome-tls/${__version__}`,
            "Accept-Encoding": "gzip, deflate, br",
            Accept: "*/*",
            Connection: "keep-alive",
        };
    }
}
exports.Session = Session;
function prepareHeaders(input) {
    const headers = {};
    const order = [];
    let host;
    for (const [name, value] of Object.entries(input)) {
        if (value === undefined || value === null) continue;
        const key = name.toLowerCase();
        order.push(key);
        if (key === "host") host = String(value);
        // The library calculates content-length itself; sending it twice breaks requests.
        else if (key !== "content-length") headers[name] = Array.isArray(value) ? value.join(", ") : String(value);
    }
    return { headers, order, host };
}
function prepareBody(body) {
    if (body === undefined || body === null) return { requestBody: null, isByteRequest: false };
    if (body instanceof Uint8Array) {
        return { requestBody: Buffer.from(body.buffer, body.byteOffset, body.byteLength).toString("base64"), isByteRequest: true };
    }
    return { requestBody: typeof body === "string" ? body : JSON.stringify(body), isByteRequest: false };
}
function prepareConnectHeaders(headers = {}) {
    return Object.fromEntries(Object.entries(headers).map(([name, value]) => [name, [].concat(value).map(String)]));
}
/** The library wants "ip:port"; port 0 lets the system choose one. */
function prepareLocalAddress(address) {
    if (!address) return null;
    const version = (0, net_1.isIP)(address);
    if (version === 0) return address;
    return version === 6 ? `[${address}]:0` : `${address}:0`;
}
