import { CustomTlsClient } from "../interface/payload";
/** Converts a raw ClientHello record (hex) to the native library's custom client description. */
export declare function parseClientHello(hex: string): CustomTlsClient;
