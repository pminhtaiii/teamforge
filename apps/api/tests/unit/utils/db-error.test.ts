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

    it("should return true for a wrapped unique constraint violation", () => {
        const error = {
            cause: {
                code: "23505",
                constraint_name: constraintName
            }
        }
        expect(isUniqueConstraintViolation(error, constraintName)).toBe(true)
    })

    it("should return false when constraint name does not match", () => {
        const error = {
            code: "23505",
            constraint_name: "something-ehehe"
        }
        expect(isUniqueConstraintViolation(error, constraintName)).toBe(false)
    })

    it("should return false when error code does not match", () => {
        const error = {
            code: "23503",
            constraint_name: constraintName
        }
        expect(isUniqueConstraintViolation(error, constraintName)).toBe(false)
    })

    it.each([
        null,
        undefined,
        "Database error",
        23505,
        true
    ])("should return false for non-object error: %s", (error) => {
        expect(isUniqueConstraintViolation(error, constraintName)).toBe(false)
    })

    it.each([
        new Error("Database error"),
        {},
        { cause: {} },
        { cause: "Database error" },
        { code: "23505" },
        { constraint_name: constraintName }
    ])("should return false for unexpected error: %j", (error) => {
        expect(isUniqueConstraintViolation(error, constraintName)).toBe(false)
    })
})