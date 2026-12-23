/** Default headers of a browser profile, or null for app profiles whose real User-Agent is unknown. */
export declare function getBrowserHeaders(identifier: string): {
    /** Sent with every request: User-Agent and client hints. */
    identity: Record<string, string>;
    /** Sent when opening a page, identity included. */
    navigation: Record<string, string | null>;
} | null;
