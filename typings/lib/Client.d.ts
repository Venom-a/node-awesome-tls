import { InitOptions } from "./tlsClient";
import { Payload } from "../interface/payload";
import { TlsResponse } from "../interface";
import { NativeCookie } from "../interface/native";
export declare class Client {
    private static instance;
    private static readyPromise;
    private library;
    private pool;
    private sessions;
    private broken;
    private constructor();
    static init(options?: InitOptions): Promise<void>;
    static destroy(): Promise<void>;
    static getInstance(): Client;
    static isReady(): boolean;
    request(payload: Partial<Payload>): Promise<TlsResponse>;
    /** Returns the cookies the library would send to a URL, or null if the session isn't open. */
    getCookies(sessionId: string, url: string): NativeCookie[] | null;
    destroySession(sessionId: string): {
        id: string;
        success: boolean;
    };
}
