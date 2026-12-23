import { InitOptions } from "./tlsClient";
import { Payload } from "../interface/payload";
import { TlsResponse } from "../interface";
export declare class Client {
    private static instance;
    private static readyPromise;
    private library;
    private pool;
    private constructor();
    static init(options?: InitOptions): Promise<void>;
    static destroy(): Promise<void>;
    static getInstance(): Client;
    static isReady(): boolean;
    request(payload: Partial<Payload>): Promise<TlsResponse>;
    destroySession(sessionId: string): {
        id: string;
        success: boolean;
    };
}
