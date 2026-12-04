import { describe, it, expect } from "vitest";
import {
    isUniqueConstraintViolation
} from "../../../src/utils/db-error.js";

describe("isUniqueConstraintViolation", () => {
    const constraintName = "users_email_unique"

    it("should return true for a direct unique constraint violation", () => {
        const error = {
            code: "23505",
            constraint_name: constraintName
        }
        expect(isUniqueConstraintViolation(error, constraintName)).toBe(true)
    })
})