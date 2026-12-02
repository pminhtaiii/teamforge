import { describe, it, expect, vi, beforeEach } from "vitest";
import { requireWorkspacePermission } from "../../../src/modules/workspaces/workspace.authorization.js";
import type { WorkspaceRepository } from "../../../src/modules/workspaces/workspace.repository.interface.js";
import type { WorkspaceMember } from "../../../src/modules/workspaces/workspace.types.js";

describe("requireWorkspacePermission", () => {
    let repo: WorkspaceRepository
    const userId = "user-1"
    const workspaceId = "workspace-1"
    beforeEach(() => {
        repo = {
            findById: vi.fn(),
            findAllByUserId: vi.fn(),
            findMembership: vi.fn(),
            createWithOwner: vi.fn(),
            update: vi.fn(),
            findMembers: vi.fn(),
            addMember: vi.fn()
        }
    })

    it("should throw 403 when membership does not exist", async () => {
        vi.mocked(repo.findMembership).mockResolvedValue(undefined)
        await expect(requireWorkspacePermission(repo, userId, workspaceId, "workspace:read")).rejects.toMatchObject({
            message: "Access denied",
            statusCode: 403
        })
        expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(repo.findMembership).toHaveBeenCalledOnce()
    })

    it("should throw 403 when member has insufficient permissions", async () => {
        const mockMembership: WorkspaceMember = {
            userId,
            workspaceId,
            role: "member",
            createdAt: new Date()
        }
        vi.mocked(repo.findMembership).mockResolvedValue(mockMembership)
        await expect(requireWorkspacePermission(repo, userId, workspaceId, "workspace:delete")).rejects.toMatchObject({
            message: "Insufficient permissions",
            statusCode: 403
        })
        expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(repo.findMembership).toHaveBeenCalledOnce()
    })

    it.each([
        ["owner", "workspace:delete"],
        ["admin", "workspace:update"],
        ["member", "workspace:read"]
    ] as const)(
        "should allow %s to perform %s",
        async (role, permission) => {
            const mockMembership: WorkspaceMember = {
                userId,
                workspaceId,
                role,
                createdAt: new Date()
            }
            vi.mocked(repo.findMembership).mockResolvedValue(mockMembership)
            const result = await requireWorkspacePermission(repo, userId, workspaceId, permission)
            expect(result).toEqual(mockMembership)
            expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
            expect(repo.findMembership).toHaveBeenCalledOnce()
        }
    )

    it("should propagate repository error", async () => {
        const error = new Error("Database error")
        vi.mocked(repo.findMembership).mockRejectedValue(error)
        await expect(requireWorkspacePermission(repo, userId, workspaceId, "workspace:read")).rejects.toBe(error)
        expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(repo.findMembership).toHaveBeenCalledOnce()
    })
})