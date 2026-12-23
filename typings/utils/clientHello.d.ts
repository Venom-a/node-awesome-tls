import { CustomTlsClient } from "../interface/payload";
/** Converts a raw ClientHello record (hex) to the native library's custom client description. */
export declare function parseClientHello(hex: string): CustomTlsClient;
/** Returns the newest profile of the browser a parsed ClientHello belongs to, or null if unsure. */
export declare function guessSimilarProfile(client: CustomTlsClient): string | null;
