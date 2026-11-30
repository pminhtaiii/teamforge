import { describe, it, expect } from "vitest";
import {
    createWorkspaceSchema,
    workspaceParamsSchema,
    updateWorkspaceSchema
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

describe("workspaceParamsSchema", () => {
    it("should accept a valid workspace UUID", () => {
        const input = {
            id: "550e8400-e29b-41d4-a716-446655440000"
        }
        const result = workspaceParamsSchema.safeParse(input)
        expect(result.success).toBe(true)
        expect(result.data?.id).toBe(input.id)
    })
    
    it.each([
        { id: "invalid-id" },
        {}
    ])("should reject invalid workspace params %j", (input) => {
        expect(workspaceParamsSchema.safeParse(input).success).toBe(false)
    })
}) 

describe("updateWorkspaceSchema", () => {
    it("should accept valid update workspace input", () => {
        const input = {
            name: "New Workspace"
        }
        const result = updateWorkspaceSchema.safeParse(input)
        expect(result.success).toBe(true)
        expect(result.data?.name).toBe("New Workspace")
    })

    it("should trim workspace name", () => {
        const input = {
            name: "  Backend  "
        }
        const result = updateWorkspaceSchema.safeParse(input)
        expect(result.success).toBe(true)
        expect(result.data?.name).toBe("Backend")
    })

    it.each([
        { name: "" },
        { name: "   " },
        { name: "a".repeat(101) },
        {},
        { name: 123 }
    ])("should reject invalid input %j", (input) => {
        const result = updateWorkspaceSchema.safeParse(input)
        expect(result.success).toBe(false)
    })

    it.each([1, 100])(
        "should accept workspace name with length %i", 
        (length) => {
            const input = {
                name: "a".repeat(length)
            }
            const result = updateWorkspaceSchema.safeParse(input)
            expect(result.success).toBe(true)
            expect(result.data?.name).toHaveLength(length)   
        }
    )
})