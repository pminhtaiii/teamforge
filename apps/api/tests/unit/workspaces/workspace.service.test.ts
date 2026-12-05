import { describe, it, expect, beforeEach, type Mocked } from "vitest";
import { createWorkspaceService } from "../../../src/modules/workspaces/workspace.service.factory.js";
import type { WorkspaceRepository } from "../../../src/modules/workspaces/workspace.repository.interface.js";
import type { UserRepository } from "../../../src/modules/users/user.repository.interface.js";
import type {
    UpdateWorkspaceInput,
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
import {
    mockActor,
    mockAddMemberRequest,
    mockRemoveMemberRequest
} from "../../helpers/workspace.mocks.js";
import {
    expectWorkspaceLookup,
    expectActorLookup,
    expectTargetUserLookup,
    expectAddMemberLookups,
    expectAddMemberCall,
    expectFindAllByUserIdCall,
    expectActorAndTargetLookups,
    expectRemoveMemberCall,
    expectRemoveMemberLookups
} from "../../helpers/workspace.assertions.js";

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

    describe("createWorkspace", () => {
        it("should create workspace with owner successfully", async () => {
            const input = { name: "Backend" }
            const mockWorkspace = makeWorkspaceWithRole("owner", input.name)
            repo.createWithOwner.mockResolvedValue(mockWorkspace)

            const result = await service.createWorkspace(input, userId)

            expect(result).toEqual(mockWorkspace)
            expect(repo.createWithOwner).toHaveBeenCalledWith(input, userId)
            expect(repo.createWithOwner).toHaveBeenCalledOnce()
        })

        it("should propagate repository error when creating workspace", async () => {
            const input = { name: "Backend" }
            const error = new Error("Database error")
            repo.createWithOwner.mockRejectedValue(error)

            await expect(service.createWorkspace(input, userId)).rejects.toBe(error)

            expect(repo.createWithOwner).toHaveBeenCalledWith(input, userId)
            expect(repo.createWithOwner).toHaveBeenCalledOnce()
        })
    })

    describe("listWorkspaces", () => {
        it("should return workspaces for a user", async () => {
            const mockWorkspaces = [
                makeWorkspaceWithRole("owner", "Backend", workspaceId),
                makeWorkspaceWithRole("member", "Frontend", secondWorkspaceId)
            ]
            repo.findAllByUserId.mockResolvedValue(mockWorkspaces)

            const result = await service.listWorkspaces(userId)

            expect(result).toEqual(mockWorkspaces)
            expectFindAllByUserIdCall(repo, userId)
        })

        it("should return an empty array when user has no workspaces", async () => {
            repo.findAllByUserId.mockResolvedValue([])

            const result = await service.listWorkspaces(userId)

            expect(result).toEqual([])
            expectFindAllByUserIdCall(repo, userId)
        })
    })

    describe("getWorkspace", () => {
        it.each(["owner", "admin", "member"] as const)(
            "should allow %s to access workspace",
            async (role) => {
                const mockWorkspace = makeWorkspace()
                mockActor(repo, role, mockWorkspace)

                const result = await service.getWorkspace(workspaceId, userId)

                expect(result).toEqual({ ...mockWorkspace, role })
                expectActorLookup(repo)
            }
        )

        it("should throw 404 when workspace does not exist", async () => {
            repo.findById.mockResolvedValue(undefined)

            await expect(service.getWorkspace(workspaceId, userId)).rejects.toMatchObject({
                message: "Workspace not found",
                statusCode: 404
            })

            expectWorkspaceLookup(repo)
            expect(repo.findMembership).not.toHaveBeenCalled()
        })

        it("should throw 403 when user is not a workspace member", async () => {
            mockActor(repo, undefined)

            await expect(service.getWorkspace(workspaceId, userId)).rejects.toMatchObject({
                message: "Access denied",
                statusCode: 403
            })

            expectActorLookup(repo)
        })
    })

    describe("updateWorkspace", () => {
        const input: UpdateWorkspaceInput = { name: "New Workspace" }

        it.each(["owner", "admin"] as const)(
            "should allow %s to update workspace",
            async (role) => {
                const mockWorkspace = makeWorkspace()
                const updatedWorkspace = { ...mockWorkspace, name: input.name }
                mockActor(repo, role, mockWorkspace)
                repo.update.mockResolvedValue(updatedWorkspace)

                const result = await service.updateWorkspace(workspaceId, userId, input)

                expect(result).toEqual({ ...updatedWorkspace, role })
                expectActorLookup(repo)
                expect(repo.update).toHaveBeenCalledWith(workspaceId, input)
                expect(repo.update).toHaveBeenCalledOnce()
            }
        )

        it("should deny member from updating workspace", async () => {
            mockActor(repo, "member")

            await expect(service.updateWorkspace(workspaceId, userId, input)).rejects.toMatchObject({
                message: "Insufficient permissions",
                statusCode: 403
            })

            expectActorLookup(repo)
            expect(repo.update).not.toHaveBeenCalled()
        })

        it("should deny non-member from updating workspace", async () => {
            mockActor(repo, undefined)

            await expect(service.updateWorkspace(workspaceId, userId, input)).rejects.toMatchObject({
                message: "Access denied",
                statusCode: 403
            })

            expectActorLookup(repo)
            expect(repo.update).not.toHaveBeenCalled()
        })

        it("should throw 404 when updating a non-existent workspace", async () => {
            repo.findById.mockResolvedValue(undefined)

            await expect(service.updateWorkspace(workspaceId, userId, input)).rejects.toMatchObject({
                message: "Workspace not found",
                statusCode: 404
            })

            expectWorkspaceLookup(repo)
            expect(repo.findMembership).not.toHaveBeenCalled()
            expect(repo.update).not.toHaveBeenCalled()
        })

        it("should throw 404 when workspace disappears before update", async () => {
            mockActor(repo, "owner")
            repo.update.mockResolvedValue(undefined)

            await expect(service.updateWorkspace(workspaceId, userId, input)).rejects.toMatchObject({
                message: "Workspace not found",
                statusCode: 404
            })

            expectActorLookup(repo)
            expect(repo.update).toHaveBeenCalledWith(workspaceId, input)
            expect(repo.update).toHaveBeenCalledOnce()
        })

        it("should propagate repository error when updating workspace", async () => {
            const error = new Error("Database error")
            mockActor(repo, "owner")
            repo.update.mockRejectedValue(error)

            await expect(service.updateWorkspace(workspaceId, userId, input)).rejects.toBe(error)

            expectActorLookup(repo)
            expect(repo.update).toHaveBeenCalledWith(workspaceId, input)
            expect(repo.update).toHaveBeenCalledOnce()
        })
    })

    describe("listMembers", () => {
        it.each(["owner", "admin", "member"] as const)(
            "should allow %s to list workspace members",
            async (role) => {
                const mockMembers = [makeMemberDetail(role)]
                mockActor(repo, role)
                repo.findMembers.mockResolvedValue(mockMembers)

                const result = await service.listMembers(workspaceId, userId)

                expect(result).toEqual(mockMembers)
                expectActorLookup(repo)
                expect(repo.findMembers).toHaveBeenCalledWith(workspaceId)
                expect(repo.findMembers).toHaveBeenCalledOnce()
            }
        )

        it("should deny non-member from listing workspace", async () => {
            mockActor(repo, undefined)

            await expect(service.listMembers(workspaceId, userId)).rejects.toMatchObject({
                message: "Access denied",
                statusCode: 403
            })

            expectActorLookup(repo)
            expect(repo.findMembers).not.toHaveBeenCalled()
        })

        it("should throw 404 when listing members of a non-existent workspace", async () => {
            repo.findById.mockResolvedValue(undefined)

            await expect(service.listMembers(workspaceId, userId)).rejects.toMatchObject({
                message: "Workspace not found",
                statusCode: 404
            })

            expectWorkspaceLookup(repo)
            expect(repo.findMembership).not.toHaveBeenCalled()
            expect(repo.findMembers).not.toHaveBeenCalled()
        })

        it("should return an empty array when repository returns no members", async () => {
            mockActor(repo, "owner")
            repo.findMembers.mockResolvedValue([])

            const result = await service.listMembers(workspaceId, userId)

            expect(result).toEqual([])
            expectActorLookup(repo)
            expect(repo.findMembers).toHaveBeenCalledWith(workspaceId)
            expect(repo.findMembers).toHaveBeenCalledOnce()
        })

        it("should propagate repository error when listing workspace members", async () => {
            const error = new Error("Database error")
            mockActor(repo, "owner")
            repo.findMembers.mockRejectedValue(error)

            await expect(service.listMembers(workspaceId, userId)).rejects.toBe(error)

            expectActorLookup(repo)
            expect(repo.findMembers).toHaveBeenCalledWith(workspaceId)
            expect(repo.findMembers).toHaveBeenCalledOnce()
        })
    })

    describe("addMember", () => {
        const input: AddWorkspaceMemberInput = {
            userId: targetUserId,
            role: "member"
        }

        it.each([
            ["owner", "member"],
            ["owner", "admin"],
            ["admin", "member"]
        ] as const)(
            "should allow %s to add %s to workspace",
            async (actorRole, targetRole) => {
                const addInput: AddWorkspaceMemberInput = {
                    userId: targetUserId,
                    role: targetRole
                }
                const mockAddedMember = makeMembership(targetRole, targetUserId)
                mockAddMemberRequest(repo, userRepo, actorRole)
                repo.addMember.mockResolvedValue(mockAddedMember)

                const result = await service.addMember(workspaceId, userId, addInput)

                expect(result).toEqual(mockAddedMember)
                expectAddMemberLookups(repo, userRepo)
                expect(repo.addMember).toHaveBeenCalledWith(workspaceId, addInput)
                expect(repo.addMember).toHaveBeenCalledOnce()
            }
        )

        it("should deny admin from adding another admin", async () => {
            const adminInput: AddWorkspaceMemberInput = { ...input, role: "admin" }
            mockActor(repo, "admin")

            await expect(service.addMember(workspaceId, userId, adminInput)).rejects.toMatchObject({
                message: "Insufficient permissions",
                statusCode: 403
            })

            expectActorLookup(repo)
            expect(repo.addMember).not.toHaveBeenCalled()
            expect(userRepo.findById).not.toHaveBeenCalled()
        })

        it("should deny member from adding workspace members", async () => {
            mockActor(repo, "member")

            await expect(service.addMember(workspaceId, userId, input)).rejects.toMatchObject({
                message: "Insufficient permissions",
                statusCode: 403
            })

            expectActorLookup(repo)
            expect(repo.addMember).not.toHaveBeenCalled()
            expect(userRepo.findById).not.toHaveBeenCalled()
        })

        it("should deny non-member from adding workspace members", async () => {
            mockActor(repo, undefined)

            await expect(service.addMember(workspaceId, userId, input)).rejects.toMatchObject({
                message: "Access denied",
                statusCode: 403
            })

            expectActorLookup(repo)
            expect(repo.addMember).not.toHaveBeenCalled()
            expect(userRepo.findById).not.toHaveBeenCalled()
        })

        it("should reject adding member to a non-existent workspace", async () => {
            repo.findById.mockResolvedValue(undefined)

            await expect(service.addMember(workspaceId, userId, input)).rejects.toMatchObject({
                message: "Workspace not found",
                statusCode: 404
            })

            expectWorkspaceLookup(repo)
            expect(repo.findMembership).not.toHaveBeenCalled()
            expect(repo.addMember).not.toHaveBeenCalled()
            expect(userRepo.findById).not.toHaveBeenCalled()
        })

        it("should reject adding a non-existent user to workspace", async () => {
            mockActor(repo, "owner")
            userRepo.findById.mockResolvedValue(undefined)

            await expect(service.addMember(workspaceId, userId, input)).rejects.toMatchObject({
                message: "User not found",
                statusCode: 404
            })

            expectActorLookup(repo)
            expectTargetUserLookup(userRepo)
            expect(repo.addMember).not.toHaveBeenCalled()
        })

        it("should reject adding an existing workspace member", async () => {
            const existingMembership = makeMembership("member", targetUserId)
            mockAddMemberRequest(repo, userRepo, "owner", existingMembership)

            await expect(service.addMember(workspaceId, userId, input)).rejects.toMatchObject({
                message: "User is already a workspace member",
                statusCode: 409
            })

            expectAddMemberLookups(repo, userRepo)
            expect(repo.addMember).not.toHaveBeenCalled()
        })

        it("should propagate repository error when adding workspace member", async () => {
            const error = new Error("Database error")
            mockAddMemberRequest(repo, userRepo)
            repo.addMember.mockRejectedValue(error)

            await expect(service.addMember(workspaceId, userId, input)).rejects.toBe(error)

            expectAddMemberLookups(repo, userRepo)
            expect(repo.addMember).toHaveBeenCalledWith(workspaceId, input)
            expect(repo.addMember).toHaveBeenCalledOnce()
        })

        it("should handle duplicate workspace membership race condition", async () => {
            mockAddMemberRequest(repo, userRepo)
            const error = {
                cause: {
                    code: "23505",
                    constraint_name: "workspace_members_user_id_workspace_id_pk"
                }
            }
            repo.addMember.mockRejectedValue(error)
            await expect(service.addMember(workspaceId, userId, input)).rejects.toMatchObject({
                message: "User is already a workspace member",
                statusCode: 409
            })
            expectAddMemberLookups(repo, userRepo)
            expectAddMemberCall(repo, input)
        })

        it("should propagate unrelated unique constraint violation", async () => {
            mockAddMemberRequest(repo, userRepo)
            const error = {
                cause: {
                    code: "23505",
                    constraint_name: "users_email_unique"
                }
            }
            repo.addMember.mockRejectedValue(error)
            await expect(service.addMember(workspaceId, userId, input)).rejects.toBe(error)
            expectAddMemberLookups(repo, userRepo)
            expectAddMemberCall(repo, input)
        })
    })

    describe("removeMember", () => {
        it.each([
            ["owner", "member"],
            ["owner", "admin"],
            ["admin", "member"]
        ] as const)(
            "should allow %s to remove %s",
            async (actorRole, targetRole) => {
                mockRemoveMemberRequest(repo, actorRole, targetRole)
                repo.removeMember.mockResolvedValue(true)
                await expect(service.removeMember(workspaceId, userId, targetUserId)).resolves.toBeUndefined()
                expectRemoveMemberLookups(repo)
                expectRemoveMemberCall(repo)
            }
        )

        it.each([
            ["admin", "admin"],
            ["owner", "owner"],
            ["admin", "owner"]
        ] as const)(
            "should reject %s removing %s",
            async (actorRole, targetRole) => {
                mockRemoveMemberRequest(repo, actorRole, targetRole)
                await expect(service.removeMember(workspaceId, userId, targetUserId)).rejects.toMatchObject({
                    message: "Insufficient permissions",
                    statusCode: 403
                })
                expectRemoveMemberLookups(repo)
                expect(repo.removeMember).not.toHaveBeenCalled()
            }
        )

        it.each([
            ["member", "Insufficient permissions"],
            [undefined, "Access denied"]
        ] as const)(
            "should reject removal when actor role is %s",
            async (actorRole, message) => {
                mockActor(repo, actorRole)
                await expect(service.removeMember(workspaceId, userId, targetUserId)).rejects.toMatchObject({
                    message,
                    statusCode: 403
                })
                expectActorLookup(repo)
                expect(repo.removeMember).not.toHaveBeenCalled()
            }
        )

        it("should reject removing yourself from workspace", async () => {
            mockActor(repo, "owner")
            await expect(service.removeMember(workspaceId, userId, userId)).rejects.toMatchObject({
                message: "Cannot remove yourself",
                statusCode: 403
            })
            expectActorLookup(repo)
            expect(repo.removeMember).not.toHaveBeenCalled()
        })

        it("should reject removal when workspace does not exist", async () => {
            repo.findById.mockResolvedValue(undefined)
            await expect(service.removeMember(workspaceId, userId, targetUserId)).rejects.toMatchObject({
                message: "Workspace not found",
                statusCode: 404
            })
            expectWorkspaceLookup(repo)
            expect(repo.findMembership).not.toHaveBeenCalled()
            expect(repo.removeMember).not.toHaveBeenCalled()
        })

        it("should reject removal when target membership does not exist", async () => {
            mockActor(repo, "owner")
            repo.findMembership.mockResolvedValueOnce(undefined)
            await expect(service.removeMember(workspaceId, userId, targetUserId)).rejects.toMatchObject({
                message: "Workspace member not found",
                statusCode: 404
            })
            expectRemoveMemberLookups(repo)
            expect(repo.removeMember).not.toHaveBeenCalled()
        })

        it("should reject removal when membership was concurrently removed", async () => {
            mockRemoveMemberRequest(repo)
            repo.removeMember.mockResolvedValue(false)
            await expect(service.removeMember(workspaceId, userId, targetUserId)).rejects.toMatchObject({
                message: "Workspace member not found",
                statusCode: 404
            })
            expectRemoveMemberLookups(repo)
            expectRemoveMemberCall(repo)
        })

        it("should propagate repository error when removing a workspace member", async () => {
            mockRemoveMemberRequest(repo)
            const error = new Error("Database error")
            repo.removeMember.mockRejectedValue(error)
            await expect(service.removeMember(workspaceId, userId, targetUserId)).rejects.toBe(error)
            expectRemoveMemberLookups(repo)
            expectRemoveMemberCall(repo)
        })
    })
})
