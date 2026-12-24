import { IncomingHttpHeaders, OutgoingHttpHeaders } from "http";

export type Methods = "GET" | "POST" | "PUT" | "DELETE" | "PATCH" | "OPTIONS" | "HEAD";

export declare enum ClientIdentifier {
    chrome_103 = "chrome_103",
    chrome_104 = "chrome_104",
    chrome_105 = "chrome_105",
    chrome_106 = "chrome_106",
    chrome_107 = "chrome_107",
    chrome_108 = "chrome_108",
    chrome_109 = "chrome_109",
    chrome_110 = "chrome_110",
    chrome_111 = "chrome_111",
    chrome_112 = "chrome_112",
    chrome_116_PSK = "chrome_116_PSK",
    chrome_116_PSK_PQ = "chrome_116_PSK_PQ",
    chrome_117 = "chrome_117",
    chrome_120 = "chrome_120",
    chrome_124 = "chrome_124",
    chrome_131 = "chrome_131",
    chrome_131_psk = "chrome_131_PSK",
    safari_15_6_1 = "safari_15_6_1",
    safari_16_0 = "safari_16_0",
    safari_ipad_15_6 = "safari_ipad_15_6",
    safari_ios_15_5 = "safari_ios_15_5",
    safari_ios_15_6 = "safari_ios_15_6",
    safari_ios_16_0 = "safari_ios_16_0",
    safari_ios_17_0 = "safari_ios_17_0",
    safari_ios_18_0 = "safari_ios_18_0",
    firefox_102 = "firefox_102",
    firefox_104 = "firefox_104",
    firefox_105 = "firefox_105",
    firefox_106 = "firefox_106",
    firefox_108 = "firefox_108",
    firefox_110 = "firefox_110",
    firefox_117 = "firefox_117",
    firefox_120 = "firefox_120",
    firefox_123 = "firefox_123",
    firefox_132 = "firefox_132",
    firefox_133 = "firefox_133",
    opera_89 = "opera_89",
    opera_90 = "opera_90",
    opera_91 = "opera_91",
    zalando_android_mobile = "zalando_android_mobile",
    zalando_ios_mobile = "zalando_ios_mobile",
    nike_ios_mobile = "nike_ios_mobile",
    nike_android_mobile = "nike_android_mobile",
    cloudscraper = "cloudscraper",
    mms_ios = "mms_ios",
    mms_ios_1 = "mms_ios_1",
    mms_ios_2 = "mms_ios_2",
    mms_ios_3 = "mms_ios_3",
    mesh_ios = "mesh_ios",
    mesh_ios_1 = "mesh_ios_1",
    mesh_ios_2 = "mesh_ios_2",
    mesh_android = "mesh_android",
    mesh_android_1 = "mesh_android_1",
    mesh_android_2 = "mesh_android_2",
    confirmed_ios = "confirmed_ios",
    confirmed_android = "confirmed_android",
    okhttp4_android_7 = "okhttp4_android_7",
    okhttp4_android_8 = "okhttp4_android_8",
    okhttp4_android_9 = "okhttp4_android_9",
    okhttp4_android_10 = "okhttp4_android_10",
    okhttp4_android_11 = "okhttp4_android_11",
    okhttp4_android_12 = "okhttp4_android_12",
    okhttp4_android_13 = "okhttp4_android_13",
    chrome_130_PSK = "chrome_130_PSK",
    chrome_133 = "chrome_133",
    chrome_133_PSK = "chrome_133_PSK",
    chrome_144 = "chrome_144",
    chrome_144_PSK = "chrome_144_PSK",
    chrome_146 = "chrome_146",
    chrome_146_PSK = "chrome_146_PSK",
    chrome_150 = "chrome_150",
    chrome_150_PSK = "chrome_150_PSK",
    chrome_152 = "chrome_152",
    chrome_152_PSK = "chrome_152_PSK",
    chrome_154 = "chrome_154",
    chrome_154_PSK = "chrome_154_PSK",
    brave_146 = "brave_146",
    brave_146_PSK = "brave_146_PSK",
    safari_27_2 = "safari_27_2",
    safari_ios_18_5 = "safari_ios_18_5",
    safari_ios_26_0 = "safari_ios_26_0",
    firefox_135 = "firefox_135",
    firefox_146_PSK = "firefox_146_PSK",
    firefox_147 = "firefox_147",
    firefox_147_PSK = "firefox_147_PSK",
    firefox_148 = "firefox_148",
    chrome_159 = "chrome_159",
    chrome_159_PSK = "chrome_159_PSK",
    edge_159 = "edge_159",
    edge_159_PSK = "edge_159_PSK",
    brave_159 = "brave_159",
    brave_159_PSK = "brave_159_PSK"
}

/** An object, or a Headers, Map or list of [name, value] pairs. */
export type HeadersInput = OutgoingHttpHeaders | Iterable<[string, string]>;

export interface SessionOptions {
    sessionId?: string;
    hexClientHello?: string;
    /** Shuffle the TLS extensions on every connection, like Chromium browsers do. */
    randomTlsExtensionOrder?: boolean;
    clientIdentifier?: ClientIdentifier;
    headers?: HeadersInput;
    headerOrder?: string[];
    connectHeaders?: Record<string, string[]>;
    proxy?: string;
    isRotatingProxy?: boolean;
    timeout?: number;
    insecureSkipVerify?: boolean;
    serverNameOverwrite?: string;
    localAddress?: string;
    disableIPV4?: boolean;
    disableIPV6?: boolean;
    debug?: boolean;
}

export interface BaseRequestOptions {
    headers?: HeadersInput;
    headerOrder?: string[];
    connectHeaders?: Record<string, string[]>;
    followRedirects?: boolean;
    proxy?: string;
    isRotatingProxy?: boolean;
    cookies?: Record<string, any>;
    byteResponse?: boolean;
    hostOverride?: string | null;
}

export interface RequestOptions extends BaseRequestOptions {
    body?: any;
}

export interface GetRequestOptions extends BaseRequestOptions {}
export interface PostRequestOptions extends RequestOptions {}
export interface PutRequestOptions extends RequestOptions {}
export interface PatchRequestOptions extends RequestOptions {}
export interface DeleteRequestOptions extends BaseRequestOptions {}
export interface OptionsRequestOptions extends BaseRequestOptions {}
export interface HeadRequestOptions extends BaseRequestOptions {}

export interface fetchOptions {
    method?: Methods;
    headers?: HeadersInput;
    body?: any;
    followRedirects?: boolean;
    proxy?: string;
    isRotatingProxy?: boolean;
    cookies?: Record<string, any>;
    options?: SessionOptions;
}

export interface TlsResponse {
    id: string;
    body: string;
    cookies: Record<string, string>;
    headers: IncomingHttpHeaders;
    sessionId: string;
    status: number;
    target: string;
    usedProtocol: string;
}
