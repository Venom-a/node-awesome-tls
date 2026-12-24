"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Client = void 0;
const path = require("path");
const { Piscina } = require("piscina");
const native_1 = require("../utils/native");
const utils_1 = require("../utils");

const DEFAULT_MAX_CONCURRENCY = 32;
const NOT_INITIALIZED = "Client not initialized. Call initTLS() first.";

class Client {
    static instance = null;
    static readyPromise = null;
    library;
    pool;
    sessions = new Set();
    // Sessions the library failed to create. Using or closing one crashes the process.
    broken = new Set();
    constructor(libPath, maxConcurrency) {
        // Loaded here as well as in the workers, so that the library never gets unloaded
        // when idle workers exit: a Go runtime can't be unloaded safely.
        this.library = (0, native_1.loadLibrary)(libPath);
        // Native calls block their thread, so each request in flight needs its own.
        this.pool = new Piscina({
            filename: path.join(__dirname, "..", "workers", "index.js"),
            workerData: { libPath },
            minThreads: 1,
            maxThreads: maxConcurrency,
            idleTimeout: 30000,
        });
    }
    static async init({ maxConcurrency = DEFAULT_MAX_CONCURRENCY } = {}) {
        if (Client.instance) return;
        if (!Number.isInteger(maxConcurrency) || maxConcurrency < 1) {
            throw new utils_1.TlsClientError("maxConcurrency must be a positive integer");
        }
        if (!Client.readyPromise) {
            Client.readyPromise = (0, native_1.ensureLibrary)()
                .then((libPath) => { Client.instance = new Client(libPath, maxConcurrency); })
                .catch((err) => { throw new utils_1.TlsClientError(err); })
                .finally(() => { Client.readyPromise = null; });
        }
        return Client.readyPromise;
    }
    static async destroy() {
        const client = Client.getInstance();
        Client.instance = null;
        await client.pool.destroy();
        if (client.broken.size === 0) client.library.destroyAll();
        else for (const id of client.sessions) client.destroySession(id);
    }
    static getInstance() {
        if (!Client.instance) throw new utils_1.TlsClientError(NOT_INITIALIZED);
        return Client.instance;
    }
    static isReady() {
        return Client.instance !== null;
    }
    async request(payload) {
        const { sessionId } = payload;
        if (this.broken.has(sessionId)) throw new utils_1.TlsClientError("The session could not be created because of invalid options");
        this.sessions.add(sessionId);
        try {
            return await this.pool.run({ payload: JSON.stringify(payload), isByteResponse: payload.isByteResponse });
        }
        catch (err) {
            if (/^failed to build client/.test(err?.message)) this.broken.add(sessionId);
            throw new utils_1.TlsClientError(err);
        }
    }
    /** Returns the cookies the library would send to a URL, or null if the session isn't open. */
    getCookies(sessionId, url) {
        if (!this.sessions.has(sessionId) || this.broken.has(sessionId)) return null;
        const result = this.library.getCookiesFromSession(JSON.stringify({ sessionId, url }));
        return result.status === 0 ? null : result.cookies || [];
    }
    destroySession(sessionId) {
        this.sessions.delete(sessionId);
        if (this.broken.has(sessionId)) return { id: sessionId, success: true };
        return this.library.destroySession(JSON.stringify({ sessionId }));
    }
}
exports.Client = Client;
