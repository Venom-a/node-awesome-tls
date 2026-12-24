import { CookieJar } from "tough-cookie";
import { NativeCookie } from "../interface/native";
import { TlsResponse } from "../interface";
/** Returns the native library's cookies for a URL, or null if the session isn't open. */
export type CookieLookup = (url: string) => NativeCookie[] | null;
/** Describes the cookies of a session. The native library has the real cookie jar and decides what is sent. */
export declare class Cookies extends CookieJar {
    constructor();
    /** Returns all cookies, without those that expired or were deleted by the server. */
    fetchAllCookies(lookup: CookieLookup): Promise<import("tough-cookie").Cookie.Serialized[]>;
    /** Updates the cookies to what the native library has now. */
    refresh(lookup: CookieLookup): Promise<void>;
    /** Adds the cookies of a response. */
    addResponse(response: TlsResponse, url: string, lookup: CookieLookup): Promise<void>;
    /** Adds the cookies given for a request and returns them as the native library wants them. */
    addRequest(cookies: Record<string, any>, url: string): Promise<{
        name: string;
        value: string;
        path: string;
    }[]>;
}
