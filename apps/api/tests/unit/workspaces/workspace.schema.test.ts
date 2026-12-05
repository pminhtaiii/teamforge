import { describe, it, expect } from "vitest";
import {
    createWorkspaceSchema,
    workspaceParamsSchema,
    updateWorkspaceSchema,
    addWorkspaceMemberSchema,
    removeWorkspaceMemberSchema
} from "../../../src/modules/workspaces/workspace.schema.js";
import { TEST_TARGET_USER_ID, TEST_WORKSPACE_ID } from "../../helpers/test.constants.js";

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

describe("addWorkspaceMemberSchema", () => {
    const userId = "550e8400-e29b-41d4-a716-446655440002"
    it.each(["admin", "member"] as const)(
        "should accept role %s",
        (role) => {
            const result = addWorkspaceMemberSchema.safeParse({
                userId,
                role
            })
            expect(result.success).toBe(true)
        }
    )

    it.each([
        { userId: "invalid-uuid", role: "member" },
        { userId: "", role: "member" },
        { userId: 123, role: "member" },
        { role: "member" },
        { userId, role: "owner" },
        { userId, role: "unknown" },
        { userId, role: "" },
        { userId, role: null },
        { userId }
    ])("should reject invalid input %j", (input) => {
        const result = addWorkspaceMemberSchema.safeParse(input)
        expect(result.success).toBe(false)
    })

    it("should trim whitespace from userId", () => {
        const result = addWorkspaceMemberSchema.parse({
            userId: `  ${userId}  `,
            role: "member"
        })
        expect(result.userId).toBe(userId)
    })
})

describe("removeWorkspaceMemberSchema", () => {
    const validParams = {
        id: TEST_WORKSPACE_ID,
        targetUserId: TEST_TARGET_USER_ID
    }

    it("should accept valid workspace and target user ID", () => {
        const result = removeWorkspaceMemberSchema.safeParse(validParams)
        expect(result.success).toBe(true)
        if (result.success) {
            expect(result.data).toEqual(validParams)
        }
    })

    it.each([
        { ...validParams, id: "invalid-id" },
        { ...validParams, targetUserId: "invalid-id" },
        { targetUserId: TEST_TARGET_USER_ID },
        { id: TEST_WORKSPACE_ID }
    ])("should reject invalid params: %j", (params) => {
        const result = removeWorkspaceMemberSchema.safeParse(params)
        expect(result.success).toBe(false)
    })
})