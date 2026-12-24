import { TlsResponse } from "./session";
export interface NativeCookie {
    name: string;
    value: string;
    domain: string;
    path: string;
    /** Unix time in seconds. */
    expires: number;
    secure: boolean;
    httpOnly: boolean;
}
export interface TlsNativeLibrary {
    request(payload: string): TlsResponse;
    destroySession(payload: string): {
        id: string;
        success: boolean;
    };
    getCookiesFromSession(payload: string): {
        id: string;
        status?: number;
        cookies: NativeCookie[] | null;
    };
    destroyAll(): {
        id: string;
        success: boolean;
    };
}
