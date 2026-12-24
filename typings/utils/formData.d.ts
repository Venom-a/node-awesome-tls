/** Encodes a form as multipart/form-data, like Chromium and Safari do. */
export declare function encodeFormData(form: FormData): Promise<{
    body: Buffer;
    contentType: string;
}>;
