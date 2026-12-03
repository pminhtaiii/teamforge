import { describe, it, expect, vi, beforeEach, type Mocked } from "vitest";
import { requireWorkspacePermission } from "../../../src/modules/workspaces/workspace.authorization.js";
import type { WorkspaceRepository } from "../../../src/modules/workspaces/workspace.repository.interface.js";
import type { WorkspaceMember } from "../../../src/modules/workspaces/workspace.types.js";
import { createMockWorkspaceRepository } from "../../helpers/repository.mocks.js";
import { makeMembership } from "../../helpers/workspace.fixtures.js";
import {
    TEST_USER_ID,
    TEST_WORKSPACE_ID
} from "../../helpers/test.constants.js";
import { expectMembershipLookup } from "../../helpers/workspace.assertions.js";

describe("requireWorkspacePermission", () => {
    let repo: Mocked<WorkspaceRepository>
    const userId = TEST_USER_ID
    const workspaceId = TEST_WORKSPACE_ID
    beforeEach(() => {
        repo = createMockWorkspaceRepository()
    })

    it("should throw 403 when membership does not exist", async () => {
        repo.findMembership.mockResolvedValue(undefined)
        await expect(requireWorkspacePermission(repo, userId, workspaceId, "workspace:read")).rejects.toMatchObject({
            message: "Access denied",
            statusCode: 403
        })
        expectMembershipLookup(repo)
    })

    it("should throw 403 when member has insufficient permissions", async () => {
        repo.findMembership.mockResolvedValue(makeMembership("member"))
        await expect(requireWorkspacePermission(repo, userId, workspaceId, "workspace:delete")).rejects.toMatchObject({
            message: "Insufficient permissions",
            statusCode: 403
        })
        expectMembershipLookup(repo)
    })

    it.each([
        ["owner", "workspace:delete"],
        ["admin", "workspace:update"],
        ["member", "workspace:read"]
    ] as const)(
        "should allow %s to perform %s",
        async (role, permission) => {
            const mockMembership = makeMembership(role)
            repo.findMembership.mockResolvedValue(mockMembership)
            const result = await requireWorkspacePermission(repo, userId, workspaceId, permission)
            expect(result).toEqual(mockMembership)
            expectMembershipLookup(repo)
        }
    )

    it("should propagate repository error", async () => {
        const error = new Error("Database error")
        repo.findMembership.mockRejectedValue(error)
        await expect(requireWorkspacePermission(repo, userId, workspaceId, "workspace:read")).rejects.toBe(error)
        expectMembershipLookup(repo)
    })
})