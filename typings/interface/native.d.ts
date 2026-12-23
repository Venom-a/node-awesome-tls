import { TlsResponse } from "./session";
export interface TlsNativeLibrary {
    request(payload: string): TlsResponse;
    destroySession(payload: string): {
        id: string;
        success: boolean;
    };
    destroyAll(): {
        id: string;
        success: boolean;
    };
}
