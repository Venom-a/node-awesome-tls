<div align="center">
  <h1>node-awesome-tls</h1>
  <p>Advanced TLS fingerprinting library powered by <a href="https://github.com/bogdanfinn/tls-client">tls-client</a>.<br/>Spoof any browser's exact TLS handshake using <b>Hex Client Hello</b> from Wireshark or named browser profiles.</p>
  <p>
    <a href="https://www.npmjs.com/package/node-awesome-tls"><img src="https://img.shields.io/npm/v/node-awesome-tls" alt="NPM version" /></a>
    <a href="https://www.npmjs.com/package/node-awesome-tls"><img src="https://img.shields.io/npm/dt/node-awesome-tls" alt="NPM downloads" /></a>
    <img src="https://img.shields.io/badge/node-%3E%3D20.0.0-brightgreen" alt="Node version" />
    <img src="https://img.shields.io/badge/license-MIT-blue" alt="License" />
  </p>
</div>

---

## What is TLS Fingerprinting?

Changing the `User-Agent` header alone is not enough to fool modern bot detection. Servers use **TLS Fingerprinting** (JA3, JA4) to identify the real client behind a request — regardless of what headers say.

`node-awesome-tls` defeats this by spoofing the exact TLS handshake of any browser or device, including replays of real captures from Wireshark. It bypasses WAFs like Cloudflare, PerimeterX, Akamai, and DataDome.

---

## How it works

```
Your Node.js code
      │
      ▼
node-awesome-tls  ──→  tls-client shared library (loaded into the Node process)
                               │
                               │  Real HTTPS with spoofed TLS fingerprint
                               ▼
                         Target website
```

There is no server, port or extra process. The shared library from [bogdanfinn/tls-client](https://github.com/bogdanfinn/tls-client) is **downloaded automatically** on the first `initTLS()` call, checked against a pinned SHA-256, and called through [koffi](https://koffi.dev). Requests run in worker threads, so they never block your code.

---

## Installation

```bash
npm install node-awesome-tls
```

---

## Quick Start

```javascript
const { Session, ClientIdentifier, initTLS, destroyTLS } = require("node-awesome-tls");

(async () => {
  await initTLS(); // downloads the native library if needed, then loads it

  const session = new Session({
    clientIdentifier: ClientIdentifier.chrome_159,
  });

  try {
    const response = await session.get("https://example.com/");
    console.log(response.status);
    console.log(await response.text());
  } finally {
    await session.close();
    await destroyTLS();
  }
})();
```

---

## Examples

### Hex Client Hello (Wireshark capture)

The most powerful mode — rebuilds a real browser's TLS handshake from a capture: same ciphers, extensions, order and values.

Random values, key shares and the server name are generated for each connection, and ECH is sent as GREASE. If the capture contains something the native library can't reproduce, `new Session()` throws instead of sending a different fingerprint. A ClientHello contains no HTTP/2 settings, so Firefox's are used for Firefox captures and Chrome's for everything else.

```javascript
const { Session, initTLS, destroyTLS } = require("node-awesome-tls");

(async () => {
  await initTLS();

  const session = new Session({
    hexClientHello: "160301080e...", // hex stream from Wireshark
  });

  const response = await session.get("https://cloudflare.manfredi.io/test/", {
    headers: {
      "user-agent": "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0",
      "accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "accept-language": "en-US,en;q=0.5",
      "accept-encoding": "gzip, deflate, br",
    },
  });

  console.log(response.status);
  console.log(response.body);

  await session.close();
  await destroyTLS();
})();
```

#### How to capture a Hex Client Hello from Wireshark

1. Start a Wireshark capture on your network interface
2. Make any HTTPS request from the browser/app you want to spoof
3. Filter: `ssl.handshake.type == 1`
4. Right-click **TLSv1.3 Record Layer: Handshake Protocol: Client Hello**
5. Select **Copy → "...as a Hex Stream"**
6. Paste as `hexClientHello` in your Session

---

### Named browser fingerprint

```javascript
const { Session, ClientIdentifier, initTLS, destroyTLS } = require("node-awesome-tls");

(async () => {
  await initTLS();

  const session = new Session({
    clientIdentifier: ClientIdentifier.chrome_159,
    timeout: 30000,
  });

  const response = await session.get("https://example.com", {
    headers: { "accept-language": "en-US,en;q=0.9" },
    proxy: "http://user:pass@ip:port",
    followRedirects: true,
    cookies: { session_id: "abc123" },
  });

  console.log(response.status);
  console.log(await response.json());

  await session.close();
  await destroyTLS();
})();
```

---

### Binary response (images, files)

```javascript
const response = await session.get("https://example.com/image.png", {
  byteResponse: true,
});

// response.body is a plain base64 string
const buffer = Buffer.from(response.body, "base64");
require("fs").writeFileSync("image.png", buffer);
```

---

### POST request

```javascript
const response = await session.post("https://api.example.com/login", {
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ username: "user", password: "pass" }),
});

const data = await response.json();
```

---

## API

### `initTLS(options?)`

Downloads the native library if not present, then loads it. Must be called before any request.

```javascript
await initTLS();
await initTLS({ maxConcurrency: 100 });
```

| Property | Type | Description |
|---|---|---|
| `maxConcurrency` | `number` | Maximum requests in flight at once; more are queued (default: `32`). Each one uses a thread and about 14 MB of memory. Threads start on demand and stop after 30 seconds idle. |

---

### `destroyTLS()`

Closes all sessions and worker threads. Requests that are already running are waited for (up to their `timeout`); `process.exit()` waits for them too.

```javascript
await destroyTLS();
```

---

### `new Session(options)`

#### Session Options

| Property | Type | Description |
|---|---|---|
| `hexClientHello` | `string` | Raw TLS Client Hello hex stream from Wireshark. **Highest priority.** |
| `clientIdentifier` | `ClientIdentifier` | Named browser fingerprint e.g. `ClientIdentifier.chrome_159` (default). |
| `randomTlsExtensionOrder` | `boolean` | Shuffle the TLS extensions on every connection, as real Chromium browsers do. On by default for the `_159` profiles, off for all others. |
| `sessionId` | `string` | Custom session ID. Sessions with the same ID share connections and cookies. Auto-generated if not provided. |
| `headers` | `object` \| `Headers` | Default headers for all requests in this session. If not set, they match the browser profile (see [Default headers](#default-headers)). |
| `headerOrder` | `string[]` | Default header order for all requests. |
| `connectHeaders` | `object` | Headers for CONNECT requests (proxy tunneling). |
| `proxy` | `string` | Proxy for all requests. Format: `http://user:pass@ip:port`. Also `https`, `socks4`, `socks4a`, `socks5` and `socks5h`. Percent-encode special characters in the username and password. Invalid proxies throw a `TlsClientError`. |
| `isRotatingProxy` | `boolean` | Set `true` for rotating proxies. |
| `timeout` | `number` | Request timeout in milliseconds (default: `30000`). |
| `insecureSkipVerify` | `boolean` | Skip SSL certificate verification (default: `false`). |
| `serverNameOverwrite` | `string` | Override the SNI hostname. |
| `localAddress` | `string` | Bind requests to a specific local IP address. |
| `disableIPV4` | `boolean` | Disable IPv4. |
| `disableIPV6` | `boolean` | Disable IPv6. |
| `debug` | `boolean` | Enable debug logging. |

---

### Session Methods

| Method | Description |
|---|---|
| `get(url, options?)` | GET request |
| `post(url, options?)` | POST request |
| `put(url, options?)` | PUT request |
| `patch(url, options?)` | PATCH request |
| `delete(url, options?)` | DELETE request |
| `head(url, options?)` | HEAD request |
| `options(url, options?)` | OPTIONS request |
| `close()` | Destroy this session |
| `cookies()` | Get all session cookies |

---

### Request Options

| Parameter | Type | Description |
|---|---|---|
| `headers` | `object` \| `Headers` | Request headers (overrides session headers). A `Headers` object sorts its names, so use a plain object if the order matters. |
| `body` | `any` | Request body for POST/PUT/PATCH. Strings, `Buffer`s, `ArrayBuffer`s and `Blob`s are sent as is (a `Blob`'s type becomes the `Content-Type` if you set none), `FormData` and `URLSearchParams` as forms with the matching `Content-Type`, other values as JSON. Streams are read completely before the request is sent. |
| `proxy` | `string` | Per-request proxy. Format: `http://user:pass@ip:port` |
| `isRotatingProxy` | `boolean` | Set `true` for rotating proxies. |
| `cookies` | `object` | Cookies to send. They are kept for the rest of the session. `null` and `undefined` are skipped. Values with `;`, `\` or non-ASCII characters are rejected, so encode those first. |
| `followRedirects` | `boolean` | Follow redirects (default: `false`). |
| `byteResponse` | `boolean` | Return body as plain base64 (for binary responses). |
| `hostOverride` | `string` | Override the Host header. |
| `headerOrder` | `string[]` | Custom header order for this request. |
| `connectHeaders` | `object` | Headers for CONNECT requests (proxy tunneling). |

---

### Response

Failed requests (DNS, TLS, proxy, timeout) reject with a `TlsClientError`.

| Property | Type | Description |
|---|---|---|
| `ok` | `boolean` | `true` if status 200–299. |
| `status` | `number` | HTTP status code. |
| `headers` | `object` | Response headers. |
| `body` | `string` | Body as text, or base64 if `byteResponse: true`. |
| `cookies` | `object` | All session cookies that apply to the final URL. |
| `url` | `string` | Final URL after redirects. |

| Method | Description |
|---|---|
| `text()` | Body as string. |
| `json()` | Body parsed as JSON. |

---

### `ClientIdentifier` enum

**Chrome**
```
chrome_103  chrome_104  chrome_105  chrome_106  chrome_107  chrome_108
chrome_109  chrome_110  chrome_111  chrome_112  chrome_116_PSK
chrome_116_PSK_PQ  chrome_117  chrome_120  chrome_124  chrome_130_PSK
chrome_131  chrome_131_psk  chrome_133  chrome_133_PSK  chrome_144  chrome_144_PSK
chrome_146  chrome_146_PSK  chrome_150  chrome_150_PSK  chrome_152  chrome_152_PSK
chrome_154  chrome_154_PSK  chrome_159  chrome_159_PSK
```

**Firefox**
```
firefox_102  firefox_104  firefox_105  firefox_106  firefox_108  firefox_110
firefox_117  firefox_120  firefox_123  firefox_132  firefox_133  firefox_135
firefox_146_PSK  firefox_147  firefox_147_PSK  firefox_148
```

**Safari**
```
safari_15_6_1  safari_16_0  safari_27_2  safari_ipad_15_6
safari_ios_15_5  safari_ios_15_6  safari_ios_16_0  safari_ios_17_0  safari_ios_18_0
safari_ios_18_5  safari_ios_26_0
```

**Edge**
```
edge_159  edge_159_PSK
```

**Brave**
```
brave_146  brave_146_PSK  brave_159  brave_159_PSK
```

**Opera**
```
opera_89  opera_90  opera_91
```

**Mobile / Other**
```
okhttp4_android_7   okhttp4_android_8   okhttp4_android_9   okhttp4_android_10
okhttp4_android_11  okhttp4_android_12  okhttp4_android_13
zalando_android_mobile  zalando_ios_mobile
nike_ios_mobile  nike_android_mobile
mms_ios  mms_ios_1  mms_ios_2  mms_ios_3
mesh_ios  mesh_ios_1  mesh_ios_2
mesh_android  mesh_android_1  mesh_android_2
confirmed_ios  confirmed_android  cloudscraper
```

---

## Default headers

A browser fingerprint only works together with that browser's headers, so each browser profile brings its own:

- **No `headers` set:** the request is sent with the browser's own headers in the browser's order, including `User-Agent`, `sec-ch-ua` and `Accept-Language`.
- **`headers` set without a `User-Agent`:** your headers are used, and the matching `User-Agent` and `sec-ch-ua` headers are added.
- **`headers` set with a `User-Agent`:** your headers are sent unchanged. Make sure they match the profile.

Set `"user-agent": null` to send no `User-Agent` at all.

With `hexClientHello`, the browser version isn't known. Chrome captures get the headers of `chrome_159` and Firefox captures those of `firefox_148`, so set your own if the capture is from another version. Set your own headers for other captures and for app profiles (Zalando, Nike, MMS, Mesh, Confirmed, cloudscraper) too: their real `User-Agent` isn't known, so `node-awesome-tls` is sent.

---

## Fingerprint Priority

```
1. hexClientHello    ← Wireshark capture
2. clientIdentifier  ← named browser profile
3. chrome_159        ← default
```

---

## Supported Platforms

| Platform | Architectures |
|---|---|
| Windows | x64, ia32 |
| Linux (glibc) | x64, arm64, armv7 |
| macOS | x64, arm64 |

Alpine and other musl-based Linux systems are not supported, because they can't load Go libraries into a running process. In Docker, use a Debian-based image such as `node:22-slim`.

---

## References

- **[Sahil1337/node-tls-client](https://github.com/Sahil1337/node-tls-client)** — Original Node.js TLS client this library is API-compatible with.
- **[bogdanfinn/tls-client](https://github.com/bogdanfinn/tls-client)** — The native library that makes the requests and provides all named browser profiles.
- **[bogdanfinn/utls](https://github.com/bogdanfinn/utls)** — uTLS fork enabling raw ClientHello fingerprinting.
- **[refraction-networking/utls](https://github.com/refraction-networking/utls)** — Original uTLS library for TLS fingerprint impersonation.

### Useful Tools

- **[tls.peet.ws](https://tls.peet.ws/)** — Inspect your TLS fingerprint (JA3, JA4, HTTP/2)
- **[tlsfingerprint.io](https://tlsfingerprint.io/)** — JA3/JA4 fingerprint database
- **[cloudflare.manfredi.io](https://cloudflare.manfredi.io/en/tools/connection)** — Check your Cloudflare bot score
- **[scrapfly.io/web-scraping-tools/http2-fingerprint](https://scrapfly.io/web-scraping-tools/http2-fingerprint)** — HTTP/2 fingerprint checker

---

## License

[MIT](./LICENSE)
