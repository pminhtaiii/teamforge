import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";
import { generateAccessToken } from "../../src/utils/jwt.js";
import { postgresWorkspaceRepository } from "../../src/modules/workspaces/workspace.postgres.repository.js";
import { postgresUserRepository } from "../../src/modules/users/user.postgres.repository.js";
import type { User } from "../../src/modules/users/user.types.js";
import type {
    Workspace,
    WorkspaceMember,
    WorkspaceWithRole,
    WorkspaceMemberDetail,
    WorkspaceRole
} from "../../src/modules/workspaces/workspace.types.js";

vi.mock(
    "../../src/modules/workspaces/workspace.postgres.repository.js",
    () => ({
        postgresWorkspaceRepository: {
            findById: vi.fn(),
            findAllByUserId: vi.fn(),
            findMembership: vi.fn(),
            createWithOwner: vi.fn(),
            update: vi.fn(),
            findMembers: vi.fn(),
            addMember: vi.fn()
        }
    })
)

vi.mock("../../src/modules/users/user.postgres.repository.js", () => ({
    postgresUserRepository: {
        findById: vi.fn(),
        findByEmail: vi.fn(),
        insert: vi.fn()
    }
}))

describe("Workspace HTTP API", () => {
    const userId = "550e8400-e29b-41d4-a716-446655440000"
    const workspaceId = "550e8400-e29b-41d4-a716-446655440001"
    const targetUserId = "550e8400-e29b-41d4-a716-446655440002"
    const createdAt = new Date("2026-01-01T00:00:00.000Z")
    let token: string

    const workspacesPath = "/workspaces"
    const workspacePath = `${workspacesPath}/${workspaceId}`
    const membersPath = `${workspacePath}/members`

    function makeWorkspace(
        name: string = "Backend",
        id: string = workspaceId
    ): Workspace {
        return {
            id,
            name,
            createdAt
        }
    }

    function makeMembership(
        role: WorkspaceRole,
        memberId: string = userId,
        id: string = workspaceId
    ): WorkspaceMember {
        return {
            userId: memberId,
            workspaceId: id,
            role,
            createdAt
        }
    }

    function makeTargetUser(
        id: string = targetUserId,
        name: string = "Bob",
        email: string = "bob@test.com"
    ): User {
        return {
            id,
            name,
            email,
            passwordHash: "fake-hash",
            createdAt
        }
    }

    type HttpMethod = "get" | "post" | "patch" | "delete"

    function authedRequest(method: HttpMethod, path: string) {
        return request(app)[method](path).set("Authorization", `Bearer ${token}`)
    }

    function mockActor(
        role: WorkspaceRole | undefined, 
        workspace: Workspace = makeWorkspace()
    ): void {
        vi.mocked(postgresWorkspaceRepository.findById).mockResolvedValue(workspace)
        vi.mocked(postgresWorkspaceRepository.findMembership).mockResolvedValueOnce(
            role === undefined ? undefined : makeMembership(role, userId, workspace.id)
        )
    }

    function mockAddMemberRequest(
        role: "owner" | "admin" = "owner",
        existingMembership?: WorkspaceMember
    ): void {
        mockActor(role)
        vi.mocked(postgresUserRepository.findById).mockResolvedValue(makeTargetUser())
        vi.mocked(postgresWorkspaceRepository.findMembership).mockResolvedValueOnce(existingMembership)
    }

    function expectActorLookup(): void {
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledWith(workspaceId)
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledOnce()
        expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledOnce()
    }

    function expectAddMemberLookups(): void {
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledWith(workspaceId)
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledOnce()
        expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledTimes(2)
        expect(postgresWorkspaceRepository.findMembership).toHaveBeenNthCalledWith(1, userId, workspaceId)
        expect(postgresWorkspaceRepository.findMembership).toHaveBeenNthCalledWith(2, targetUserId, workspaceId)
        expect(postgresUserRepository.findById).toHaveBeenCalledWith(targetUserId)
        expect(postgresUserRepository.findById).toHaveBeenCalledOnce()
    }

    beforeEach(() => {
        vi.resetAllMocks()
        vi.stubEnv("JWT_SECRET", "test-secret-key-for-unit-testing-only")
        token = generateAccessToken(userId)
    })
    afterEach(() => {
        vi.unstubAllEnvs()
    })

    it("should create a workspace successfully", async () => {
        const input = {
            name: "Backend"
        }
        const mockWorkspace: WorkspaceWithRole = {
            ...makeWorkspace(input.name),
            role: "owner"
        }
        vi.mocked(postgresWorkspaceRepository.createWithOwner).mockResolvedValue(mockWorkspace)
        const response = await authedRequest("post", workspacesPath).send(input)
        expect(response.status).toBe(201)
        expect(response.body).toEqual({
            ...mockWorkspace,
            createdAt: mockWorkspace.createdAt.toISOString()
        })
        expect(postgresWorkspaceRepository.createWithOwner).toHaveBeenCalledWith(input, userId)
        expect(postgresWorkspaceRepository.createWithOwner).toHaveBeenCalledOnce()
    })

    it("should return 400 when workspace name is invalid", async () => {
        const input = { name: "   " }
        const response = await authedRequest("post", workspacesPath).send(input)
        expect(response.status).toBe(400)
        expect(response.body.message).toBe("Validation failed")
        expect(postgresWorkspaceRepository.createWithOwner).not.toHaveBeenCalled()
    })

    it("should return 401 when creating workspace without token", async () => {
        const input = { name: "Backend" }
        const response = await request(app).post(workspacesPath).send(input)
        expect(response.status).toBe(401)
        expect(response.body.message).toBe("Authorization header is missing")
        expect(postgresWorkspaceRepository.createWithOwner).not.toHaveBeenCalled()
    })

    it("should return workspaces for authenticated users", async () => {
        const mockWorkspaces: WorkspaceWithRole[] = [
            {
                id: "550e8400-e29b-41d4-a716-446655440001",
                name: "Backend",
                role: "owner",
                createdAt: new Date()
            },
            {
                id: "550e8400-e29b-41d4-a716-446655440002",
                name: "Frontend",
                role: "member",
                createdAt: new Date()
            }
        ]
        vi.mocked(postgresWorkspaceRepository.findAllByUserId).mockResolvedValue(mockWorkspaces)
        const response = await request(app).get("/workspaces").set("Authorization", `Bearer ${token}`)
        expect(response.status).toBe(200)
        expect(response.body).toEqual(
            mockWorkspaces.map(workspace => ({
                ...workspace,
                createdAt: workspace.createdAt.toISOString()
            }))
        )
        expect(postgresWorkspaceRepository.findAllByUserId).toHaveBeenCalledWith(userId)
        expect(postgresWorkspaceRepository.findAllByUserId).toHaveBeenCalledOnce()
    })

    it("should return an empty array when user has no workspaces", async () => {
        vi.mocked(postgresWorkspaceRepository.findAllByUserId).mockResolvedValue([])
        const response = await request(app).get("/workspaces").set("Authorization", `Bearer ${token}`)
        expect(response.status).toBe(200)
        expect(response.body).toEqual([])
        expect(postgresWorkspaceRepository.findAllByUserId).toHaveBeenCalledWith(userId)
        expect(postgresWorkspaceRepository.findAllByUserId).toHaveBeenCalledOnce()
    })

    it("should return 401 when listing workspaces without token", async () => {
        const response = await request(app).get("/workspaces")
        expect(response.status).toBe(401)
        expect(response.body.message).toBe("Authorization header is missing")
        expect(postgresWorkspaceRepository.findAllByUserId).not.toHaveBeenCalled()
    })

    it("should return workspace details for a member", async () => {
        const workspaceId = "550e8400-e29b-41d4-a716-446655440001"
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
        vi.mocked(postgresWorkspaceRepository.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(postgresWorkspaceRepository.findMembership).mockResolvedValue(mockMembership)
        const response = await request(app).get(`/workspaces/${workspaceId}`).set("Authorization", `Bearer ${token}`)
        expect(response.status).toBe(200)
        expect(response.body).toEqual({
            ...mockWorkspace,
            role: mockMembership.role,
            createdAt: mockWorkspace.createdAt.toISOString()
        })
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledWith(workspaceId)
        expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledOnce()
        expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledOnce()
    })

    it("should return 400 when workspace ID is invalid", async () => {
        const workspaceId = "invalid-id"
        const response = await request(app).get(`/workspaces/${workspaceId}`).set("Authorization", `Bearer ${token}`)
        expect(response.status).toBe(400)
        expect(response.body.message).toBe("Validation failed")
        expect(postgresWorkspaceRepository.findById).not.toHaveBeenCalled()
        expect(postgresWorkspaceRepository.findMembership).not.toHaveBeenCalled()
    })

    it("should return 401 when accessing workspace without token", async () => {
        const workspaceId = "550e8400-e29b-41d4-a716-446655440001"
        const response = await request(app).get(`/workspaces/${workspaceId}`)
        expect(response.status).toBe(401)
        expect(response.body.message).toBe("Authorization header is missing")
        expect(postgresWorkspaceRepository.findById).not.toHaveBeenCalled()
        expect(postgresWorkspaceRepository.findMembership).not.toHaveBeenCalled()
    })

    it("should return 403 when user is not a workspace member", async () => {
        const workspaceId = "550e8400-e29b-41d4-a716-446655440001"
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Backend",
            createdAt: new Date()
        }
        vi.mocked(postgresWorkspaceRepository.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(postgresWorkspaceRepository.findMembership).mockResolvedValue(undefined)
        const response = await request(app).get(`/workspaces/${workspaceId}`).set("Authorization", `Bearer ${token}`)
        expect(response.status).toBe(403)
        expect(response.body.message).toBe("Access denied")
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledWith(workspaceId)
        expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledOnce()
        expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledOnce()
    })

    it("should return 404 when workspace does not exist", async () => {
        const workspaceId = "550e8400-e29b-41d4-a716-446655440001"
        vi.mocked(postgresWorkspaceRepository.findById).mockResolvedValue(undefined)
        const response = await request(app).get(`/workspaces/${workspaceId}`).set("Authorization", `Bearer ${token}`)
        expect(response.status).toBe(404)
        expect(response.body.message).toBe("Workspace not found")
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledWith(workspaceId)
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledOnce()
        expect(postgresWorkspaceRepository.findMembership).not.toHaveBeenCalled()
    })

    it.each(["owner", "admin"] as const)(
        "should return 200 when %s updates workspace",
        async (role) => {
            const workspaceId = "550e8400-e29b-41d4-a716-446655440001"
            const mockWorkspace: Workspace = {
                id: workspaceId,
                name: "Old Workspace",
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
            vi.mocked(postgresWorkspaceRepository.findById).mockResolvedValue(mockWorkspace)
            vi.mocked(postgresWorkspaceRepository.findMembership).mockResolvedValue(mockMembership)
            vi.mocked(postgresWorkspaceRepository.update).mockResolvedValue(updatedWorkspace)
            const response = await request(app).patch(`/workspaces/${workspaceId}`).set("Authorization", `Bearer ${token}`).send({ name: "New Workspace" })
            expect(response.status).toBe(200)
            expect(response.body).toEqual({
                ...updatedWorkspace,
                role,
                createdAt: updatedWorkspace.createdAt.toISOString()
            })
            expect(postgresWorkspaceRepository.findById).toHaveBeenCalledWith(workspaceId)
            expect(postgresWorkspaceRepository.findById).toHaveBeenCalledOnce()
            expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledWith(userId, workspaceId)
            expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledOnce()
            expect(postgresWorkspaceRepository.update).toHaveBeenCalledWith(workspaceId, {
                name: "New Workspace"
            })
            expect(postgresWorkspaceRepository.update).toHaveBeenCalledOnce()
        }
    )

    it("should return 403 when member updates workspace", async () => {
        const workspaceId = "550e8400-e29b-41d4-a716-446655440001"
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Old Workspace",
            createdAt: new Date()
        }
        const mockMembership: WorkspaceMember = {
            userId,
            workspaceId,
            role: "member",
            createdAt: new Date()
        }
        vi.mocked(postgresWorkspaceRepository.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(postgresWorkspaceRepository.findMembership).mockResolvedValue(mockMembership)
        const response = await request(app).patch(`/workspaces/${workspaceId}`).set("Authorization", `Bearer ${token}`).send({ name: "New Workspace" })
        expect(response.status).toBe(403)
        expect(response.body.message).toBe("Insufficient permissions")
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledWith(workspaceId)
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledOnce()
        expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledOnce()
        expect(postgresWorkspaceRepository.update).not.toHaveBeenCalled()
    })

    it("should return 403 when non-member updates workspace", async () => {
        const workspaceId = "550e8400-e29b-41d4-a716-446655440001"
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Old Workspace",
            createdAt: new Date()
        }
        vi.mocked(postgresWorkspaceRepository.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(postgresWorkspaceRepository.findMembership).mockResolvedValue(undefined)
        const response = await request(app).patch(`/workspaces/${workspaceId}`).set("Authorization", `Bearer ${token}`).send({ name: "New Workspace" })
        expect(response.status).toBe(403)
        expect(response.body.message).toBe("Access denied")
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledWith(workspaceId)
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledOnce()
        expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledOnce()
        expect(postgresWorkspaceRepository.update).not.toHaveBeenCalled()
    })

    it("should return 404 when updating a non-existent workspace", async () => {
        const workspaceId = "550e8400-e29b-41d4-a716-446655440001"
        vi.mocked(postgresWorkspaceRepository.findById).mockResolvedValue(undefined)
        const response = await request(app).patch(`/workspaces/${workspaceId}`).set("Authorization", `Bearer ${token}`).send({ name: "New Workspace" })
        expect(response.status).toBe(404)
        expect(response.body.message).toBe("Workspace not found")
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledWith(workspaceId)
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledOnce()
        expect(postgresWorkspaceRepository.findMembership).not.toHaveBeenCalled()
        expect(postgresWorkspaceRepository.update).not.toHaveBeenCalled()
    })

    it("should return 400 when workspace id is invalid", async () => {
        const workspaceId = "invalid-id"
        const response = await request(app).patch(`/workspaces/${workspaceId}`).set("Authorization", `Bearer ${token}`).send({ name: "New Workspace" })
        expect(response.status).toBe(400)
        expect(response.body.message).toBe("Validation failed")
        expect(postgresWorkspaceRepository.findById).not.toHaveBeenCalled()
        expect(postgresWorkspaceRepository.findMembership).not.toHaveBeenCalled()
        expect(postgresWorkspaceRepository.update).not.toHaveBeenCalled()
    })

    it("should return 400 when update workspace body is invalid", async () => {
        const workspaceId = "550e8400-e29b-41d4-a716-446655440001"
        const response = await request(app).patch(`/workspaces/${workspaceId}`).set("Authorization", `Bearer ${token}`).send({ name: " " })
        expect(response.status).toBe(400)
        expect(response.body.message).toBe("Validation failed")
        expect(postgresWorkspaceRepository.findById).not.toHaveBeenCalled()
        expect(postgresWorkspaceRepository.findMembership).not.toHaveBeenCalled()
        expect(postgresWorkspaceRepository.update).not.toHaveBeenCalled()
    })

    it("should return 401 when updating workspace without access token", async () => {
        const workspaceId = "550e8400-e29b-41d4-a716-446655440001"
        const response = await request(app).patch(`/workspaces/${workspaceId}`).send({ name: "New Workspace" })
        expect(response.status).toBe(401)
        expect(response.body.message).toBe("Authorization header is missing")
        expect(postgresWorkspaceRepository.findById).not.toHaveBeenCalled()
        expect(postgresWorkspaceRepository.findMembership).not.toHaveBeenCalled()
        expect(postgresWorkspaceRepository.update).not.toHaveBeenCalled()
    })

    it("should return 500 when repository fails to update workspace", async () => {
        const workspaceId = "550e8400-e29b-41d4-a716-446655440001"
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Old Workspace",
            createdAt: new Date()
        }
        const mockMembership: WorkspaceMember = {
            userId,
            workspaceId,
            role: "owner",
            createdAt: new Date()
        }
        const error = new Error("Database error")
        vi.mocked(postgresWorkspaceRepository.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(postgresWorkspaceRepository.findMembership).mockResolvedValue(mockMembership)
        vi.mocked(postgresWorkspaceRepository.update).mockRejectedValue(error)
        const response = await request(app).patch(`/workspaces/${workspaceId}`).set("Authorization", `Bearer ${token}`).send({ name: "New Workspace" })
        expect(response.status).toBe(500)
        expect(response.body.message).toBe("Internal Server Error")
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledWith(workspaceId)
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledOnce()
        expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledOnce()
        expect(postgresWorkspaceRepository.update).toHaveBeenCalledWith(workspaceId, {
            name: "New Workspace"
        })
        expect(postgresWorkspaceRepository.update).toHaveBeenCalledOnce()
    })

    it.each(["owner", "admin", "member"] as const)(
        "should return 200 when %s lists workspace members",
        async (role) => {
            const workspaceId = "550e8400-e29b-41d4-a716-446655440001"
            const mockWorkspace: Workspace = {
                id: workspaceId,
                name: "Old Workspace",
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
            vi.mocked(postgresWorkspaceRepository.findById).mockResolvedValue(mockWorkspace)
            vi.mocked(postgresWorkspaceRepository.findMembership).mockResolvedValue(mockMembership)
            vi.mocked(postgresWorkspaceRepository.findMembers).mockResolvedValue(mockMembers)
            const response = await request(app).get(`/workspaces/${workspaceId}/members`).set("Authorization", `Bearer ${token}`)
            expect(response.status).toBe(200)
            expect(response.body).toEqual(
                mockMembers.map(member => ({
                    ...member,
                    createdAt: member.createdAt.toISOString()
                }))
            )
            expect(postgresWorkspaceRepository.findById).toHaveBeenCalledWith(workspaceId)
            expect(postgresWorkspaceRepository.findById).toHaveBeenCalledOnce()
            expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledWith(userId, workspaceId)
            expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledOnce()
            expect(postgresWorkspaceRepository.findMembers).toHaveBeenCalledWith(workspaceId)
            expect(postgresWorkspaceRepository.findMembers).toHaveBeenCalledOnce()
        }
    )

    it("should return 403 when non-member lists workspace members", async () => {
        const workspaceId = "550e8400-e29b-41d4-a716-446655440001"
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Old Workspace",
            createdAt: new Date()
        }
        vi.mocked(postgresWorkspaceRepository.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(postgresWorkspaceRepository.findMembership).mockResolvedValue(undefined)
        const response = await request(app).get(`/workspaces/${workspaceId}/members`).set("Authorization", `Bearer ${token}`)
        expect(response.status).toBe(403)
        expect(response.body.message).toBe("Access denied")
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledWith(workspaceId)
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledOnce()
        expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledOnce()
        expect(postgresWorkspaceRepository.findMembers).not.toHaveBeenCalled()
    })

    it("should return 404 when listing members of a non-existent workspace", async () => {
        const workspaceId = "550e8400-e29b-41d4-a716-446655440001"
        vi.mocked(postgresWorkspaceRepository.findById).mockResolvedValue(undefined)
        const response = await request(app).get(`/workspaces/${workspaceId}/members`).set("Authorization", `Bearer ${token}`)
        expect(response.status).toBe(404)
        expect(response.body.message).toBe("Workspace not found")
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledWith(workspaceId)
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledOnce()
        expect(postgresWorkspaceRepository.findMembership).not.toHaveBeenCalled()
        expect(postgresWorkspaceRepository.findMembers).not.toHaveBeenCalled()
    })

    it("should return 400 when listing members with invalid workspace id", async () => {
        const workspaceId = "invalid-id"
        const response = await request(app).get(`/workspaces/${workspaceId}/members`).set("Authorization", `Bearer ${token}`)
        expect(response.status).toBe(400)
        expect(response.body.message).toBe("Validation failed")
        expect(postgresWorkspaceRepository.findById).not.toHaveBeenCalled()
        expect(postgresWorkspaceRepository.findMembership).not.toHaveBeenCalled()
        expect(postgresWorkspaceRepository.findMembers).not.toHaveBeenCalled()
    })

    it("should return 401 when listing workspace members without access token", async () => {
        const workspaceId = "550e8400-e29b-41d4-a716-446655440001"
        const response = await request(app).get(`/workspaces/${workspaceId}/members`)
        expect(response.status).toBe(401)
        expect(response.body.message).toBe("Authorization header is missing")
        expect(postgresWorkspaceRepository.findById).not.toHaveBeenCalled()
        expect(postgresWorkspaceRepository.findMembership).not.toHaveBeenCalled()
        expect(postgresWorkspaceRepository.findMembers).not.toHaveBeenCalled()
    })

    it("should return 500 when repository fails to list workspace members", async () => {
        const workspaceId = "550e8400-e29b-41d4-a716-446655440001"
        const mockWorkspace: Workspace = {
            id: workspaceId,
            name: "Old Workspace",
            createdAt: new Date()
        }
        const mockMembership: WorkspaceMember = {
            userId,
            workspaceId,
            role: "owner",
            createdAt: new Date()
        }
        const error = new Error("Database error")
        vi.mocked(postgresWorkspaceRepository.findById).mockResolvedValue(mockWorkspace)
        vi.mocked(postgresWorkspaceRepository.findMembership).mockResolvedValue(mockMembership)
        vi.mocked(postgresWorkspaceRepository.findMembers).mockRejectedValue(error)
        const response = await request(app).get(`/workspaces/${workspaceId}/members`).set("Authorization", `Bearer ${token}`)
        expect(response.status).toBe(500)
        expect(response.body.message).toBe("Internal Server Error")
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledWith(workspaceId)
        expect(postgresWorkspaceRepository.findById).toHaveBeenCalledOnce()
        expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledWith(userId, workspaceId)
        expect(postgresWorkspaceRepository.findMembership).toHaveBeenCalledOnce()
        expect(postgresWorkspaceRepository.findMembers).toHaveBeenCalledWith(workspaceId)
        expect(postgresWorkspaceRepository.findMembers).toHaveBeenCalledOnce()
    })
})