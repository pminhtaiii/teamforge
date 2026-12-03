import request from "supertest";
import { app } from "../../src/app.js";

export type HttpMethod = "get" | "post" | "patch" | "delete"

export function authedRequest(
    method: HttpMethod,
    path: string,
    token: string
) {
    return request(app)[method](path).set("Authorization", `Bearer ${token}`)
}