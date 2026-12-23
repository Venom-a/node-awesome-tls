import { TlsNativeLibrary } from "../interface/native";
/** Downloads the shared library for this platform if needed and returns its path. */
export declare function ensureLibrary(): Promise<string>;
/** Loads the shared library. Its functions block the calling thread. */
export declare function loadLibrary(libPath: string): TlsNativeLibrary;
