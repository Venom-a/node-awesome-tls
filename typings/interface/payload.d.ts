import { Methods } from "./session";
export interface Payload {
    customTlsClient?: CustomTlsClient;
    tlsClientIdentifier?: string;
    withRandomTLSExtensionOrder?: boolean;
    followRedirects: boolean;
    headerOrder: string[];
    headers: Record<string, string>;
    connectHeaders: Record<string, string[]>;
    insecureSkipVerify: boolean;
    isByteRequest: boolean;
    isByteResponse: boolean;
    isRotatingProxy: boolean;
    proxyUrl: string;
    requestBody: string | null;
    requestCookies: {
        name: string;
        value: string;
        path?: string;
    }[];
    requestHostOverride: string | null;
    requestMethod: Methods;
    requestUrl: string;
    disableIPV6: boolean;
    disableIPV4: boolean;
    localAddress: string | null;
    sessionId: string;
    serverNameOverwrite: string;
    timeoutMilliseconds: number;
    withDebug: boolean;
}
export interface CustomTlsClient {
    ja3String: string;
    supportedSignatureAlgorithms: string[];
    supportedDelegatedCredentialsAlgorithms: string[];
    supportedVersions: string[];
    keyShareCurves: string[];
    alpnProtocols: string[];
    alpsProtocols: string[];
    certCompressionAlgos: string[];
    recordSizeLimit: number;
    trustAnchorsPayload: string;
    ECHCandidateCipherSuites?: {
        kdfId: string;
        aeadId: string;
    }[];
    ECHCandidatePayloads?: number[];
    h2Settings: Record<string, number>;
    h2SettingsOrder: string[];
    pseudoHeaderOrder: string[];
    connectionFlow: number;
    headerPriority?: {
        streamDep: number;
        exclusive: boolean;
        weight: number;
    };
}
