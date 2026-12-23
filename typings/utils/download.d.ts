/** Downloads `url` to `dest`, but only if its SHA-256 matches. */
export declare function downloadFile(url: string, dest: string, sha256: string): Promise<void>;
