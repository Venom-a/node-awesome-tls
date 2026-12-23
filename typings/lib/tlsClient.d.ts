export interface InitOptions {
    /** Maximum number of requests in flight at once; more are queued. Each uses a thread (about 14 MB). Default: 32. */
    maxConcurrency?: number;
}
/** Downloads the native library if needed and loads it. Call this before using a Session. */
export declare function initTLS(options?: InitOptions): Promise<void>;
/** Waits for running native calls, then closes all sessions and worker threads. Queued requests are rejected. */
export declare function destroyTLS(): Promise<void>;
