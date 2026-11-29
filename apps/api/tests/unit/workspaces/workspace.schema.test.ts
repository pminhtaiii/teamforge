import { describe, it, expect } from "vitest";
import {
    createWorkspaceSchema,
    workspaceParamsSchema
} from "../../../src/modules/workspaces/workspace.schema.js";

describe("createWorkspaceSchema", () => {
    it("should accept a valid workspace name", () => {
        const input = { name: "Backend" }
        const result = createWorkspaceSchema.safeParse(input)
        expect(result.success).toBe(true)
        expect(result.data?.name).toBe("Backend")
    })

    it("should trim whitespace from workspace name", () => {
        const input = { name: "  Backend  " }
        const result = createWorkspaceSchema.safeParse(input)
        expect(result.success).toBe(true)
        expect(result.data?.name).toBe("Backend")
    })

    it.each([
        { name: "" },
        { name: "   " },
        { name: "a".repeat(101) },
        {},
        { name: 123 }
    ])("should reject invalid workspace input %j", (input) => {
        expect(createWorkspaceSchema.safeParse(input).success).toBe(false)
    })
    
    it.each([1, 100])(
        "should accept workspace name with %i characters", (length) => {
            const input = { name: "a".repeat(length) }
            const result = createWorkspaceSchema.safeParse(input)
            expect(result.success).toBe(true)
            expect(result.data?.name).toHaveLength(length)
        }
    )
})