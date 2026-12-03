import type { User } from "../../src/modules/users/user.types.js";
import {
    TEST_USER_ID,
    TEST_TARGET_USER_ID,
    TEST_CREATED_AT
} from "./test.constants.js";

export function makeUser(
    id: string = TEST_USER_ID,
    name: string = "Alice",
    email: string = "alice@test.com",
    passwordHash: string = "fake-hash"
): User {
    return {
        id,
        name,
        email,
        passwordHash,
        createdAt: new Date(TEST_CREATED_AT)
    }
}

export function makeTargetUser(): User {
    return makeUser(TEST_TARGET_USER_ID, "Bob", "bob@test.com")
}