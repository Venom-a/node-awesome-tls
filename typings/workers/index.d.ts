import { TlsResponse } from "../interface";
declare function request(task: {
    payload: string;
    isByteResponse: boolean;
}): TlsResponse;
export = request;
