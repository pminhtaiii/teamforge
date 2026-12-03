import { describe, it, expect, vi, beforeEach, type Mocked } from "vitest";
import { createWorkspaceService } from "../../../src/modules/workspaces/workspace.service.factory.js";
import type { WorkspaceRepository } from "../../../src/modules/workspaces/workspace.repository.interface.js";
import { makeTargetUser } from "../../helpers/user.fixtures.js";
import type { UserRepository } from "../../../src/modules/users/user.repository.interface.js";
import type { User } from "../../../src/modules/users/user.types.js";
import type {
    Workspace,
    WorkspaceMember,
    WorkspaceWithRole, 
    UpdateWorkspaceInput,
    WorkspaceMemberDetail,
    AddWorkspaceMemberInput
} from "../../../src/modules/workspaces/workspace.types.js";
import {
    TEST_USER_ID,
    TEST_WORKSPACE_ID,
    TEST_TARGET_USER_ID,
    TEST_SECOND_WORKSPACE_ID
} from "../../helpers/test.constants.js";
import {
    makeWorkspace,
    makeWorkspaceWithRole,
    makeMembership,
    makeMemberDetail
} from "../../helpers/workspace.fixtures.js";
import {
    createMockWorkspaceRepository,
    createMockUserRepository
} from "../../helpers/repository.mocks.js";

describe("Workspace Service", () => {
    let repo: Mocked<WorkspaceRepository>
    let userRepo: Mocked<UserRepository>
    let service: ReturnType<typeof createWorkspaceService>

    const userId = TEST_USER_ID
    const workspaceId = TEST_WORKSPACE_ID
    const targetUserId = TEST_TARGET_USER_ID
    const secondWorkspaceId = TEST_SECOND_WORKSPACE_ID

    beforeEach(() => {
        repo = createMockWorkspaceRepository()
        userRepo = createMockUserRepository()
        service = createWorkspaceService(repo, userRepo)
    })

    it("should create workspace with owner successfully", async () => {
        const userId = "user-1"
        const input = {
            name: "Backend"
        }
        const mockWorkspace: WorkspaceWithRole = {
            id: "workspace-1",
            name: "Backend",
            role: "owner",
            createdAt: new Date()
        }
        vi.mocked(repo.createWithOwner).mockResolvedValue(mockWorkspace)
        const workspace = await service.createWorkspace(input, userId)
        expect(workspace).toEqual(mockWorkspace)
        expect(repo.createWithOwner).toHaveBeenCalledWith(input, userId)
        expect(repo.createWithOwner).toHaveBeenCalledOnce()
    })

    it("should propagate repository error when creating workspace", async () => {
        const userId = "user-1"
        const input = {
            name: "Backend"
        }
        const error = new Error("Database error")
        vi.mocked(repo.createWithOwner).mockRejectedValue(error)
        await expect(service.createWorkspace(input, userId)).rejects.toThrow(error)
        expect(repo.createWithOwner).toHaveBeenCalledWith(input, userId)
        expect(repo.createWithOwner).toHaveBeenCalledOnce()
    })

    it("should return workspaces for a user", async () => {
        const userId = "user-1"
        const mockWorkspaces: WorkspaceWithRole[] = [
            {
                id: "workspace-1",
                name: "Backend",
                role: "owner",
                createdAt: new Date()
            },
            {
                id: "workspace-2",
                name: "Frontend",
                role: "member",
                createdAt: new Date()
            }
        ]
        vi.mocked(repo.findAllByUserId).mockResolvedValue(mockWorkspaces)
        const result = await service.listWorkspaces(userId)
        expect(result).toEqual(mockWorkspaces)
        expect(repo.findAllByUserId).toHaveBeenCalledWith(userId)
        expect(repo.findAllByUserId).toHaveBeenCalledOnce()
    })

    it("should return an empty array when user has no workspaces", async () => {
        const userId = "user-1"
        vi.mocked(repo.findAllByUserId).mockResolvedValue([])
        const result = await service.listWorkspaces(userId)
        expect(result).toEqual([])
        expect(repo.findAllByUserId).toHaveBeenCalledWith(userId)
        expect(repo.findAllByUserId).toHaveBeenCalledOnce()
    })

    it.each(["owner", "admin", "member"] as const)(
        "should allow %s to access workspace",
        async (role) => {
            const userId = "user-1"
            const workspaceId = "workspace-1"
            const mockWorkspace: Workspace = {
                id: workspaceId,
                name: "Backend",
                createdAt: new Date()
            }
            const mockMembership: WorkspaceMember = {
                userId,
                workspaceId,
                role,
                createdAt: new Date()
            }
            vi.mocked(repo.findById).mockResolvedValue(mockWorkspace)
            vi.mocked(repo.findMembership).mockResolvedValue(mockMembership)
            const result = await service.getWorkspace(workspaceId, userId)
            expect(result).toEqual({
                ...mockWorkspace,
                role: role
            })
            expect(repo.findById).toHaveBeenCalledWith(workspaceId)
            expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
            expect(repo.findById).toHaveBeenCalledOnce()
            expect(repo.findMembership).toHaveBeenCalledOnce()
        }
    )

    it("should throw 404 when workspace does not exist", async () => {
        const userId = "user-1"
        const workspaceId = "workspace-1"
        vi.mocked(repo.findById).mockResolvedValue(undefined)
        await expect(service.getWorkspace(workspaceId, userId)).rejects.toMatchObject({
            message: "Workspace not found",
            statusCode: 404
        })
        expect(repo.findById).toHaveBeenCalledWith(workspaceId)
        expect(repo.findById).toHaveBeenCalledOnce()
        expect(repo.findMembership).not.toHaveBeenCalled()
    })

    it("should throw 403 when user is not a workspace member", async () => {
        const userId = "user-1"
        const workspaceId = "workspace-1"
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Backend",
            createdAt: new Date()
        }
        vi.mocked(repo.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(repo.findMembership).mockResolvedValue(undefined)
        await expect(service.getWorkspace(workspaceId, userId)).rejects.toMatchObject({
            message: "Access denied",
            statusCode: 403
        })
        expect(repo.findById).toHaveBeenCalledWith(workspaceId)
        expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(repo.findById).toHaveBeenCalledOnce()
        expect(repo.findMembership).toHaveBeenCalledOnce()
    })

    it.each(["owner", "admin"] as const)(
        "should allow %s to update workspace",
        async (role) => {
            const userId = "user-1"
            const workspaceId = "workspace-1"
            const mockWorkspace: Workspace = {
                id: workspaceId,
                name: "Backend",
                createdAt: new Date()
            }
            const mockMembership: WorkspaceMember = {
                userId,
                workspaceId,
                role,
                createdAt: new Date()
            }
            const updatedWorkspace: Workspace = {
                ...mockWorkspace,
                name: "New Workspace"
            }
            const input: UpdateWorkspaceInput = {
                name: "New Workspace"
            }
            vi.mocked(repo.findById).mockResolvedValue(mockWorkspace)
            vi.mocked(repo.findMembership).mockResolvedValue(mockMembership)
            vi.mocked(repo.update).mockResolvedValue(updatedWorkspace)
            const result = await service.updateWorkspace(workspaceId, userId, input)
            expect(result).toEqual({
                ...updatedWorkspace,
                role
            })
            expect(repo.findById).toHaveBeenCalledOnce()
            expect(repo.findMembership).toHaveBeenCalledOnce()
            expect(repo.update).toHaveBeenCalledOnce()
            expect(repo.findById).toHaveBeenCalledWith(workspaceId)
            expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
            expect(repo.update).toHaveBeenCalledWith(workspaceId, input)
        }
    )

    it("should deny member from updating workspace", async () => {
        const userId = "user-1"
        const workspaceId = "workspace-1"
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Backend",
            createdAt: new Date()
        }
        const mockMembership: WorkspaceMember = {
            userId,
            workspaceId,
            role: "member",
            createdAt: new Date()
        }
        const input: UpdateWorkspaceInput = {
            name: "New Workspace"
        }
        vi.mocked(repo.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(repo.findMembership).mockResolvedValue(mockMembership)
        await expect(service.updateWorkspace(workspaceId, userId, input)).rejects.toMatchObject({
            message: "Insufficient permissions",
            statusCode: 403
        })
        expect(repo.findById).toHaveBeenCalledWith(workspaceId)
        expect(repo.findById).toHaveBeenCalledOnce()
        expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(repo.findMembership).toHaveBeenCalledOnce()
        expect(repo.update).not.toHaveBeenCalled()
    })

    it("should deny non-member from updating workspace", async () => {
        const userId = "user-1"
        const workspaceId = "workspace-1"
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Backend",
            createdAt: new Date()
        }
        const input: UpdateWorkspaceInput = {
            name: "New Workspace"
        }
        vi.mocked(repo.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(repo.findMembership).mockResolvedValue(undefined)
        await expect(service.updateWorkspace(workspaceId, userId, input)).rejects.toMatchObject({
            message: "Access denied",
            statusCode: 403
        })
        expect(repo.findById).toHaveBeenCalledWith(workspaceId)
        expect(repo.findById).toHaveBeenCalledOnce()
        expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(repo.findMembership).toHaveBeenCalledOnce()
        expect(repo.update).not.toHaveBeenCalled()
    })

    it("should throw 404 when updating a non-existent workspace", async () => {
        const userId = "user-1"
        const workspaceId = "workspace-1"
        const input: UpdateWorkspaceInput = {
            name: "New Workspace"
        }
        vi.mocked(repo.findById).mockResolvedValue(undefined)
        await expect(service.updateWorkspace(workspaceId, userId, input)).rejects.toMatchObject({
            message: "Workspace not found",
            statusCode: 404
        })
        expect(repo.findById).toHaveBeenCalledWith(workspaceId)
        expect(repo.findById).toHaveBeenCalledOnce()
        expect(repo.findMembership).not.toHaveBeenCalled()
        expect(repo.update).not.toHaveBeenCalled()
    })

    it("should throw 404 when workspace disappears before update", async () => {
        const userId = "user-1"
        const workspaceId = "workspace-1"
        const input: UpdateWorkspaceInput = {
            name: "New Workspace"
        }
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Backend",
            createdAt: new Date()
        }
        const mockMembership: WorkspaceMember = {
            userId,
            workspaceId,
            role: "owner",
            createdAt: new Date()
        }
        vi.mocked(repo.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(repo.findMembership).mockResolvedValue(mockMembership)
        vi.mocked(repo.update).mockResolvedValue(undefined)
        await expect(service.updateWorkspace(workspaceId, userId, input)).rejects.toMatchObject({
            message: "Workspace not found",
            statusCode: 404
        })
        expect(repo.findById).toHaveBeenCalledWith(workspaceId)
        expect(repo.findById).toHaveBeenCalledOnce()
        expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(repo.findMembership).toHaveBeenCalledOnce()
        expect(repo.update).toHaveBeenCalledWith(workspaceId, input)
        expect(repo.update).toHaveBeenCalledOnce()
    })

    it("should propagate repository error when updating workspace", async () => {
        const userId = "user-1"
        const workspaceId = "workspace-1"
        const input: UpdateWorkspaceInput = {
            name: "New Workspace"
        }
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Backend",
            createdAt: new Date()
        }
        const mockMembership: WorkspaceMember = {
            userId,
            workspaceId,
            role: "owner",
            createdAt: new Date()
        }
        const error = new Error("Database error")
        vi.mocked(repo.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(repo.findMembership).mockResolvedValue(mockMembership)
        vi.mocked(repo.update).mockRejectedValue(error)
        await expect(service.updateWorkspace(workspaceId, userId, input)).rejects.toBe(error)
        expect(repo.findById).toHaveBeenCalledOnce()
        expect(repo.findById).toHaveBeenCalledWith(workspaceId)
        expect(repo.findMembership).toHaveBeenCalledOnce()
        expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(repo.findMembership).toHaveBeenCalledOnce
    })

    it.each(["owner", "admin", "member"] as const)(
        "should allow %s to list workspace members",
        async (role) => {
            const userId = "user-1"
            const workspaceId = "workspace-1"
            const mockWorkspace: Workspace = {
                id: workspaceId,
                name: "Backend",
                createdAt: new Date()
            }
            const mockMembership: WorkspaceMember = {
                userId,
                workspaceId,
                role,
                createdAt: new Date()
            }
            const mockMembers: WorkspaceMemberDetail[] = [
                {
                    userId,
                    name: "Alice",
                    email: "alice@test.com",
                    role,
                    createdAt: new Date()
                }
            ]
            vi.mocked(repo.findById).mockResolvedValue(mockWorkspace)
            vi.mocked(repo.findMembership).mockResolvedValue(mockMembership)
            vi.mocked(repo.findMembers).mockResolvedValue(mockMembers)
            const result = await service.listMembers(workspaceId, userId)
            expect(result).toEqual(mockMembers)
            expect(repo.findById).toHaveBeenCalledWith(workspaceId)
            expect(repo.findById).toHaveBeenCalledOnce()
            expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
            expect(repo.findMembership).toHaveBeenCalledOnce()
            expect(repo.findMembers).toHaveBeenCalledWith(workspaceId)
            expect(repo.findMembers).toHaveBeenCalledOnce()
        }
    )

    it("should deny non-member from listing workspace", async () => {
        const userId = "user-1"
        const workspaceId = "workspace-1"
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Backend",
            createdAt: new Date()
        }
        vi.mocked(repo.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(repo.findMembership).mockResolvedValue(undefined)
        await expect(service.listMembers(workspaceId, userId)).rejects.toMatchObject({
            message: "Access denied",
            statusCode: 403
        })
        expect(repo.findById).toHaveBeenCalledWith(workspaceId)
        expect(repo.findById).toHaveBeenCalledOnce()
        expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(repo.findMembership).toHaveBeenCalledOnce()
        expect(repo.findMembers).not.toHaveBeenCalled()
    })

    it("should throw 404 when listing members of a non-existent workspace", async () => {
        const userId = "user-1"
        const workspaceId = "workspace-1"
        vi.mocked(repo.findById).mockResolvedValue(undefined)
        await expect(service.listMembers(workspaceId, userId)).rejects.toMatchObject({
            message: "Workspace not found",
            statusCode: 404
        })
        expect(repo.findById).toHaveBeenCalledWith(workspaceId)
        expect(repo.findById).toHaveBeenCalledOnce()
        expect(repo.findMembership).not.toHaveBeenCalled()
        expect(repo.findMembers).not.toHaveBeenCalled()
    })

    it("should return an empty array when repository returns no members", async () => {
        const userId = "user-1"
        const workspaceId = "workspace-1"
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Backend",
            createdAt: new Date()
        }
        const mockMembership: WorkspaceMember = {
            userId,
            workspaceId,
            role: "owner",
            createdAt: new Date()
        }
        vi.mocked(repo.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(repo.findMembership).mockResolvedValue(mockMembership)
        vi.mocked(repo.findMembers).mockResolvedValue([])
        const result = await service.listMembers(workspaceId, userId)
        expect(result).toEqual([])
        expect(repo.findById).toHaveBeenCalledWith(workspaceId)
        expect(repo.findById).toHaveBeenCalledOnce()
        expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(repo.findMembership).toHaveBeenCalledOnce()
        expect(repo.findMembers).toHaveBeenCalledWith(workspaceId)
        expect(repo.findMembers).toHaveBeenCalledOnce()
    })

    it("should propagate repository error when listing workspace members", async () => {
        const userId = "user-1"
        const workspaceId = "workspace-1"
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Backend",
            createdAt: new Date()
        }
        const mockMembership: WorkspaceMember = {
            userId,
            workspaceId,
            role: "owner",
            createdAt: new Date()
        }
        const error = new Error("Database error")
        vi.mocked(repo.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(repo.findMembership).mockResolvedValue(mockMembership)
        vi.mocked(repo.findMembers).mockRejectedValue(error)
        await expect(service.listMembers(workspaceId, userId)).rejects.toBe(error)
        expect(repo.findById).toHaveBeenCalledWith(workspaceId)
        expect(repo.findById).toHaveBeenCalledOnce()
        expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(repo.findMembership).toHaveBeenCalledOnce()
        expect(repo.findMembers).toHaveBeenCalledWith(workspaceId)
        expect(repo.findMembers).toHaveBeenCalledOnce()
    })

    it.each([
        ["owner", "member"],
        ["owner", "admin"],
        ["admin", "member"]
    ] as const)(
        "should allow %s to add %s to workspace",
        async (actorRole, targetRole) => {
            const userId = "user-1"
            const targetUserId = "user-2"
            const workspaceId = "workspace-1"
            const mockWorkspace: Workspace = {
                id: workspaceId,
                name: "Backend",
                createdAt: new Date()
            }
            const mockMembership: WorkspaceMember = {
                userId,
                workspaceId,
                role: actorRole,
                createdAt: new Date()
            }
            const mockTargetUser: User = {
                id: targetUserId,
                name: "Bob",
                email: "bob@test.com",
                passwordHash: "fake-hash",
                createdAt: new Date()
            }
            const input: AddWorkspaceMemberInput = {
                userId: targetUserId,
                role: targetRole
            }
            const mockAddedMember: WorkspaceMember = {
                userId: targetUserId,
                workspaceId,
                role: targetRole,
                createdAt: new Date()
            }
            vi.mocked(repo.findById).mockResolvedValue(mockWorkspace)
            vi.mocked(repo.findMembership).mockResolvedValueOnce(mockMembership).mockResolvedValueOnce(undefined)
            vi.mocked(userRepo.findById).mockResolvedValue(mockTargetUser)
            vi.mocked(repo.addMember).mockResolvedValue(mockAddedMember)
            const result = await service.addMember(workspaceId, userId, input)
            expect(repo.findMembership).toHaveBeenCalledTimes(2)
            expect(repo.findById).toHaveBeenCalledOnce()
            expect(userRepo.findById).toHaveBeenCalledOnce()
            expect(repo.addMember).toHaveBeenCalledOnce()
            expect(repo.findMembership).toHaveBeenNthCalledWith(1, userId, workspaceId)
            expect(repo.findMembership).toHaveBeenNthCalledWith(2, targetUserId, workspaceId)
            expect(result).toEqual(mockAddedMember)
            expect(repo.findById).toHaveBeenCalledWith(workspaceId)
            expect(repo.addMember).toHaveBeenCalledWith(workspaceId, input)
            expect(userRepo.findById).toHaveBeenCalledWith(targetUserId)
        }
    )

    it("should deny admin from adding another admin", async () => {
        const userId = "user-1"
        const targetUserId = "user-2"
        const workspaceId = "workspace-1"
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Backend",
            createdAt: new Date()
        }
        const mockMembership: WorkspaceMember = {
            userId,
            workspaceId,
            role: "admin",
            createdAt: new Date()
        }
        const input: AddWorkspaceMemberInput = {
            userId: targetUserId,
            role: "admin"
        }
        vi.mocked(repo.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(repo.findMembership).mockResolvedValue(mockMembership)
        await expect(service.addMember(workspaceId, userId, input)).rejects.toMatchObject({
            message: "Insufficient permissions",
            statusCode: 403
        })
        expect(repo.findById).toHaveBeenCalledWith(workspaceId)
        expect(repo.findById).toHaveBeenCalledOnce()
        expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(repo.findMembership).toHaveBeenCalledOnce()
        expect(repo.addMember).not.toHaveBeenCalled()
        expect(userRepo.findById).not.toHaveBeenCalled()
    })

    it("should deny member from adding workspace members", async () => {
        const userId = "user-1"
        const targetUserId = "user-2"
        const workspaceId = "workspace-1"
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Backend",
            createdAt: new Date()
        }
        const mockMembership: WorkspaceMember = {
            userId,
            workspaceId,
            role: "member",
            createdAt: new Date()
        }
        const input: AddWorkspaceMemberInput = {
            userId: targetUserId,
            role: "member"
        }
        vi.mocked(repo.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(repo.findMembership).mockResolvedValue(mockMembership)
        await expect(service.addMember(workspaceId, userId, input)).rejects.toMatchObject({
            message: "Insufficient permissions",
            statusCode: 403
        })
        expect(repo.findById).toHaveBeenCalledWith(workspaceId)
        expect(repo.findById).toHaveBeenCalledOnce()
        expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(repo.findMembership).toHaveBeenCalledOnce()
        expect(repo.addMember).not.toHaveBeenCalled()
        expect(userRepo.findById).not.toHaveBeenCalled()
    })

    it("should deny non-member from adding workspace members", async () => {
        const userId = "user-1"
        const targetUserId = "user-2"
        const workspaceId = "workspace-1"
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Backend",
            createdAt: new Date()
        }
        const input: AddWorkspaceMemberInput = {
            userId: targetUserId,
            role: "member"
        }
        vi.mocked(repo.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(repo.findMembership).mockResolvedValue(undefined)
        await expect(service.addMember(workspaceId, userId, input)).rejects.toMatchObject({
            message: "Access denied",
            statusCode: 403
        })
        expect(repo.findById).toHaveBeenCalledWith(workspaceId)
        expect(repo.findById).toHaveBeenCalledOnce()
        expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(repo.findMembership).toHaveBeenCalledOnce()
        expect(repo.addMember).not.toHaveBeenCalled()
        expect(userRepo.findById).not.toHaveBeenCalled()
    })

    it("should reject adding member to a non-existent workspace", async () => {
        const userId = "user-1"
        const targetUserId = "user-2"
        const workspaceId = "workspace-1"
        const input: AddWorkspaceMemberInput = {
            userId: targetUserId,
            role: "member"
        }
        vi.mocked(repo.findById).mockResolvedValue(undefined)
        await expect(service.addMember(workspaceId, userId, input)).rejects.toMatchObject({
            message: "Workspace not found",
            statusCode: 404
        })
        expect(repo.findById).toHaveBeenCalledWith(workspaceId)
        expect(repo.findById).toHaveBeenCalledOnce()
        expect(repo.findMembership).not.toHaveBeenCalled()
        expect(repo.addMember).not.toHaveBeenCalled()
        expect(userRepo.findById).not.toHaveBeenCalled()
    })

    it("should reject adding a non-existent user to workspace", async () => {
        const userId = "user-1"
        const targetUserId = "user-2"
        const workspaceId = "workspace-1"
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Backend",
            createdAt: new Date()
        }
        const mockMembership: WorkspaceMember = {
            userId,
            workspaceId,
            role: "owner",
            createdAt: new Date()
        }
        const input: AddWorkspaceMemberInput = {
            userId: targetUserId,
            role: "member"
        }
        vi.mocked(repo.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(repo.findMembership).mockResolvedValue(mockMembership)
        vi.mocked(userRepo.findById).mockResolvedValue(undefined)
        await expect(service.addMember(workspaceId, userId, input)).rejects.toMatchObject({
            message: "User not found",
            statusCode: 404
        })
        expect(repo.findById).toHaveBeenCalledWith(workspaceId)
        expect(repo.findById).toHaveBeenCalledOnce()
        expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(repo.findMembership).toHaveBeenCalledOnce()
        expect(userRepo.findById).toHaveBeenCalledWith(targetUserId)
        expect(userRepo.findById).toHaveBeenCalledOnce()
        expect(repo.addMember).not.toHaveBeenCalled()
    })

    it("should reject adding an existing workspace member", async () => {
        const userId = "user-1"
        const targetUserId = "user-2"
        const workspaceId = "workspace-1"
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Backend",
            createdAt: new Date()
        }
        const mockMembership: WorkspaceMember = {
            userId,
            workspaceId,
            role: "owner",
            createdAt: new Date()
        }
        const mockTargetUser: User = {
            id: targetUserId,
            name: "Bob",
            email: "bob@test.com",
            passwordHash: "fake-hash",
            createdAt: new Date()
        }
        const mockExistingMembership: WorkspaceMember = {
            userId: targetUserId,
            workspaceId,
            role: "member",
            createdAt: new Date()
        }
        const input: AddWorkspaceMemberInput = {
            userId: targetUserId,
            role: "member"
        }
        vi.mocked(repo.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(repo.findMembership).mockResolvedValueOnce(mockMembership).mockResolvedValueOnce(mockExistingMembership)
        vi.mocked(userRepo.findById).mockResolvedValue(mockTargetUser)
        await expect(service.addMember(workspaceId, userId, input)).rejects.toMatchObject({
            message: "User is already a workspace member",
            statusCode: 409
        })
        expect(repo.findById).toHaveBeenCalledWith(workspaceId)
        expect(repo.findById).toHaveBeenCalledOnce()
        expect(repo.findMembership).toHaveBeenCalledTimes(2)
        expect(repo.findMembership).toHaveBeenNthCalledWith(1, userId, workspaceId)
        expect(repo.findMembership).toHaveBeenNthCalledWith(2, targetUserId, workspaceId)
        expect(userRepo.findById).toHaveBeenCalledWith(targetUserId)
        expect(userRepo.findById).toHaveBeenCalledOnce()
        expect(repo.addMember).not.toHaveBeenCalled()
    })

    it("should propagate repository error when adding workspace member", async () => {
        const userId = "user-1"
        const targetUserId = "user-2"
        const workspaceId = "workspace-1"
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Backend",
            createdAt: new Date()
        }
        const mockMembership: WorkspaceMember = {
            userId,
            workspaceId,
            role: "owner",
            createdAt: new Date()
        }
        const mockTargetUser: User = {
            id: targetUserId,
            name: "Bob",
            email: "bob@test.com",
            passwordHash: "fake-hash",
            createdAt: new Date()
        }
        const input: AddWorkspaceMemberInput = {
            userId: targetUserId,
            role: "member"
        }
        const error = new Error("Database error")
        vi.mocked(repo.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(repo.findMembership).mockResolvedValueOnce(mockMembership).mockResolvedValueOnce(undefined)
        vi.mocked(userRepo.findById).mockResolvedValue(mockTargetUser)
        vi.mocked(repo.addMember).mockRejectedValue(error)
        await expect(service.addMember(workspaceId, userId, input)).rejects.toBe(error)
        expect(repo.findById).toHaveBeenCalledWith(workspaceId)
        expect(repo.findById).toHaveBeenCalledOnce()
        expect(repo.findMembership).toHaveBeenCalledTimes(2)
        expect(repo.findMembership)
            .toHaveBeenNthCalledWith(1, userId, workspaceId)
        expect(repo.findMembership)
            .toHaveBeenNthCalledWith(2, targetUserId, workspaceId)
        expect(userRepo.findById).toHaveBeenCalledWith(targetUserId)
        expect(userRepo.findById).toHaveBeenCalledOnce()
        expect(repo.addMember).toHaveBeenCalledWith(workspaceId, input)
        expect(repo.addMember).toHaveBeenCalledOnce()
    })
})