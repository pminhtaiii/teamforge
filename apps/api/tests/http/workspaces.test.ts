import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";
import { generateAccessToken } from "../../src/utils/jwt.js";
import { postgresWorkspaceRepository } from "../../src/modules/workspaces/workspace.postgres.repository.js";
import { postgresUserRepository } from "../../src/modules/users/user.postgres.repository.js";
import type {
    Workspace, WorkspaceMember, WorkspaceWithRole, WorkspaceMemberDetail,
    WorkspaceRole, AddWorkspaceMemberInput
} from "../../src/modules/workspaces/workspace.types.js";
import type { User } from "../../src/modules/users/user.types.js";

vi.mock("../../src/modules/workspaces/workspace.postgres.repository.js", () => ({
    postgresWorkspaceRepository: {
        findById: vi.fn(),
        findAllByUserId: vi.fn(),
        findMembership: vi.fn(),
        createWithOwner: vi.fn(),
        update: vi.fn(),
        findMembers: vi.fn(),
        addMember: vi.fn()
    }
}));
vi.mock("../../src/modules/users/user.postgres.repository.js", () => ({
    postgresUserRepository: {
        findById: vi.fn(),
        findByEmail: vi.fn(),
        insert: vi.fn()
    }
}));

describe("Workspace HTTP API", () => {
    const userId = "550e8400-e29b-41d4-a716-446655440000";
    const workspaceId = "550e8400-e29b-41d4-a716-446655440001";
    const targetUserId = "550e8400-e29b-41d4-a716-446655440002";
    const secondWorkspaceId = "550e8400-e29b-41d4-a716-446655440003";
    const createdAt = new Date("2026-01-01T00:00:00.000Z");
    const workspacesPath = "/workspaces";
    const workspacePath = `${workspacesPath}/${workspaceId}`;
    const membersPath = `${workspacePath}/members`;
    const repo = vi.mocked(postgresWorkspaceRepository);
    const userRepo = vi.mocked(postgresUserRepository);
    const updateInput = { name: "New Workspace" };
    const addInput: AddWorkspaceMemberInput = { userId: targetUserId, role: "member" };
    let token: string;

    beforeEach(() => {
        vi.resetAllMocks();
        vi.stubEnv("JWT_SECRET", "test-secret-key-for-unit-testing-only");
        token = generateAccessToken(userId);
    });
    afterEach(() => vi.unstubAllEnvs());

    // Fixture factories
    function makeWorkspace(
        name: string = "Backend",
        id: string = workspaceId
    ): Workspace {
        return { id, name, createdAt };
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
        };
    }

    function makeTargetUser(
        id: string = targetUserId,
        name: string = "Bob",
        email: string = "bob@test.com"
    ): User {
        return { id, name, email, passwordHash: "fake-hash", createdAt };
    }

    // HTTP request helper
    type HttpMethod = "get" | "post" | "patch" | "delete";

    function authedRequest(method: HttpMethod, path: string) {
        return request(app)[method](path)
            .set("Authorization", `Bearer ${token}`);
    }

    // Mock helpers
    function mockActor(
        role: WorkspaceRole | undefined,
        workspace: Workspace = makeWorkspace()
    ): void {
        repo.findById.mockResolvedValue(workspace);
        repo.findMembership.mockResolvedValueOnce(
            role === undefined
                ? undefined
                : makeMembership(role, userId, workspace.id)
        );
    }

    function mockAddMemberRequest(
        role: "owner" | "admin" = "owner",
        existingMembership?: WorkspaceMember
    ): void {
        mockActor(role);
        userRepo.findById.mockResolvedValue(makeTargetUser());
        repo.findMembership.mockResolvedValueOnce(existingMembership);
    }

    // Assertion helpers: keep scenario-specific assertions inside each test.
    function expectWorkspaceLookup(): void {
        expect(repo.findById).toHaveBeenCalledWith(workspaceId);
        expect(repo.findById).toHaveBeenCalledOnce();
    }
    function expectActorLookup(): void {
        expectWorkspaceLookup();
        expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId);
        expect(repo.findMembership).toHaveBeenCalledOnce();
    }
    function expectNoWorkspaceLookup(): void {
        expect(repo.findById).not.toHaveBeenCalled();
        expect(repo.findMembership).not.toHaveBeenCalled();
    }
    function expectTargetUserLookup(): void {
        expect(userRepo.findById).toHaveBeenCalledWith(targetUserId);
        expect(userRepo.findById).toHaveBeenCalledOnce();
    }
    function expectAddMemberLookups(): void {
        expectWorkspaceLookup();
        expect(repo.findMembership).toHaveBeenCalledTimes(2);
        expect(repo.findMembership).toHaveBeenNthCalledWith(1, userId, workspaceId);
        expect(repo.findMembership).toHaveBeenNthCalledWith(2, targetUserId, workspaceId);
        expectTargetUserLookup();
    }

    describe("POST /workspaces", () => {
        it("should create a workspace successfully", async () => {
            const input = { name: "Backend" };
            const workspace: WorkspaceWithRole = { ...makeWorkspace(input.name), role: "owner" };
            repo.createWithOwner.mockResolvedValue(workspace);
            const response = await authedRequest("post", workspacesPath).send(input);
            expect(response.status).toBe(201);
            expect(response.body).toEqual({
                ...workspace,
                createdAt: workspace.createdAt.toISOString()
            });
            expect(repo.createWithOwner).toHaveBeenCalledWith(input, userId);
            expect(repo.createWithOwner).toHaveBeenCalledOnce();
        });

        it("should return 400 when workspace name is invalid", async () => {
            const response = await authedRequest("post", workspacesPath).send({ name: "   " });
            expect(response.status).toBe(400);
            expect(response.body.message).toBe("Validation failed");
            expect(repo.createWithOwner).not.toHaveBeenCalled();
        });

        it("should return 401 when creating workspace without token", async () => {
            const response = await request(app).post(workspacesPath).send({ name: "Backend" });
            expect(response.status).toBe(401);
            expect(response.body.message).toBe("Authorization header is missing");
            expect(repo.createWithOwner).not.toHaveBeenCalled();
        });
    });

    describe("GET /workspaces", () => {
        it("should return workspaces for authenticated users", async () => {
            const workspaces: WorkspaceWithRole[] = [
                { ...makeWorkspace(), role: "owner" },
                { ...makeWorkspace("Frontend", secondWorkspaceId), role: "member" }
            ];
            repo.findAllByUserId.mockResolvedValue(workspaces);
            const response = await authedRequest("get", workspacesPath);
            expect(response.status).toBe(200);
            expect(response.body).toEqual(
                workspaces.map(workspace => ({
                    ...workspace,
                    createdAt: workspace.createdAt.toISOString()
                }))
            );
            expect(repo.findAllByUserId).toHaveBeenCalledWith(userId);
            expect(repo.findAllByUserId).toHaveBeenCalledOnce();
        });

        it("should return an empty array when user has no workspaces", async () => {
            repo.findAllByUserId.mockResolvedValue([]);
            const response = await authedRequest("get", workspacesPath);
            expect(response.status).toBe(200);
            expect(response.body).toEqual([]);
            expect(repo.findAllByUserId).toHaveBeenCalledWith(userId);
            expect(repo.findAllByUserId).toHaveBeenCalledOnce();
        });

        it("should return 401 when listing workspaces without token", async () => {
            const response = await request(app).get(workspacesPath);
            expect(response.status).toBe(401);
            expect(response.body.message).toBe("Authorization header is missing");
            expect(repo.findAllByUserId).not.toHaveBeenCalled();
        });
    });

    describe("GET /workspaces/:id", () => {
        it("should return workspace details for a member", async () => {
            const workspace = makeWorkspace();
            mockActor("member", workspace);
            const response = await authedRequest("get", workspacePath);
            expect(response.status).toBe(200);
            expect(response.body).toEqual({
                ...workspace,
                role: "member",
                createdAt: workspace.createdAt.toISOString()
            });
            expectActorLookup();
        });

        it("should return 400 when workspace ID is invalid", async () => {
            const response = await authedRequest("get", `${workspacesPath}/invalid-id`);
            expect(response.status).toBe(400);
            expect(response.body.message).toBe("Validation failed");
            expectNoWorkspaceLookup();
        });

        it("should return 401 when accessing workspace without token", async () => {
            const response = await request(app).get(workspacePath);
            expect(response.status).toBe(401);
            expect(response.body.message).toBe("Authorization header is missing");
            expectNoWorkspaceLookup();
        });

        it("should return 403 when user is not a workspace member", async () => {
            mockActor(undefined);
            const response = await authedRequest("get", workspacePath);
            expect(response.status).toBe(403);
            expect(response.body.message).toBe("Access denied");
            expectActorLookup();
        });

        it("should return 404 when workspace does not exist", async () => {
            repo.findById.mockResolvedValue(undefined);
            const response = await authedRequest("get", workspacePath);
            expect(response.status).toBe(404);
            expect(response.body.message).toBe("Workspace not found");
            expectWorkspaceLookup();
            expect(repo.findMembership).not.toHaveBeenCalled();
        });
    });

    describe("PATCH /workspaces/:id", () => {
        it.each(["owner", "admin"] as const)("should return 200 when %s updates workspace", async (role) => {
            const workspace = makeWorkspace("Old Workspace");
            mockActor(role, workspace);
            const updatedWorkspace = { ...workspace, ...updateInput };
            repo.update.mockResolvedValue(updatedWorkspace);
            const response = await authedRequest("patch", workspacePath).send(updateInput);
            expect(response.status).toBe(200);
            expect(response.body).toEqual({
                ...updatedWorkspace,
                role,
                createdAt: updatedWorkspace.createdAt.toISOString()
            });
            expectActorLookup();
            expect(repo.update).toHaveBeenCalledWith(workspaceId, updateInput);
            expect(repo.update).toHaveBeenCalledOnce();
        });

        it("should return 403 when member updates workspace", async () => {
            mockActor("member", makeWorkspace("Old Workspace"));
            const response = await authedRequest("patch", workspacePath).send(updateInput);
            expect(response.status).toBe(403);
            expect(response.body.message).toBe("Insufficient permissions");
            expectActorLookup();
            expect(repo.update).not.toHaveBeenCalled();
        });

        it("should return 403 when non-member updates workspace", async () => {
            mockActor(undefined, makeWorkspace("Old Workspace"));
            const response = await authedRequest("patch", workspacePath).send(updateInput);
            expect(response.status).toBe(403);
            expect(response.body.message).toBe("Access denied");
            expectActorLookup();
            expect(repo.update).not.toHaveBeenCalled();
        });

        it("should return 404 when updating a non-existent workspace", async () => {
            repo.findById.mockResolvedValue(undefined);
            const response = await authedRequest("patch", workspacePath).send(updateInput);
            expect(response.status).toBe(404);
            expect(response.body.message).toBe("Workspace not found");
            expectWorkspaceLookup();
            expect(repo.findMembership).not.toHaveBeenCalled();
            expect(repo.update).not.toHaveBeenCalled();
        });

        it("should return 400 when workspace id is invalid", async () => {
            const response = await authedRequest("patch", `${workspacesPath}/invalid-id`).send(updateInput);
            expect(response.status).toBe(400);
            expect(response.body.message).toBe("Validation failed");
            expectNoWorkspaceLookup();
            expect(repo.update).not.toHaveBeenCalled();
        });

        it("should return 400 when update workspace body is invalid", async () => {
            const response = await authedRequest("patch", workspacePath).send({ name: "   " });
            expect(response.status).toBe(400);
            expect(response.body.message).toBe("Validation failed");
            expectNoWorkspaceLookup();
            expect(repo.update).not.toHaveBeenCalled();
        });

        it("should return 401 when updating workspace without access token", async () => {
            const response = await request(app).patch(workspacePath).send(updateInput);
            expect(response.status).toBe(401);
            expect(response.body.message).toBe("Authorization header is missing");
            expectNoWorkspaceLookup();
            expect(repo.update).not.toHaveBeenCalled();
        });

        it("should return 500 when repository fails to update workspace", async () => {
            mockActor("owner", makeWorkspace("Old Workspace"));
            repo.update.mockRejectedValue(new Error("Database error"));
            const response = await authedRequest("patch", workspacePath).send(updateInput);
            expect(response.status).toBe(500);
            expect(response.body.message).toBe("Internal Server Error");
            expectActorLookup();
            expect(repo.update).toHaveBeenCalledWith(workspaceId, updateInput);
            expect(repo.update).toHaveBeenCalledOnce();
        });
    });

    describe("GET /workspaces/:id/members", () => {
        it.each(["owner", "admin", "member"] as const)("should return 200 when %s lists workspace members", async (role) => {
            mockActor(role);
            const members: WorkspaceMemberDetail[] = [
                { userId, name: "Alice", email: "alice@test.com", role, createdAt }
            ];
            repo.findMembers.mockResolvedValue(members);
            const response = await authedRequest("get", membersPath);
            expect(response.status).toBe(200);
            expect(response.body).toEqual(
                members.map(member => ({
                    ...member,
                    createdAt: member.createdAt.toISOString()
                }))
            );
            expectActorLookup();
            expect(repo.findMembers).toHaveBeenCalledWith(workspaceId);
            expect(repo.findMembers).toHaveBeenCalledOnce();
        });

        it("should return 403 when non-member lists workspace members", async () => {
            mockActor(undefined);
            const response = await authedRequest("get", membersPath);
            expect(response.status).toBe(403);
            expect(response.body.message).toBe("Access denied");
            expectActorLookup();
            expect(repo.findMembers).not.toHaveBeenCalled();
        });

        it("should return 404 when listing members of a non-existent workspace", async () => {
            repo.findById.mockResolvedValue(undefined);
            const response = await authedRequest("get", membersPath);
            expect(response.status).toBe(404);
            expect(response.body.message).toBe("Workspace not found");
            expectWorkspaceLookup();
            expect(repo.findMembership).not.toHaveBeenCalled();
            expect(repo.findMembers).not.toHaveBeenCalled();
        });

        it("should return 400 when listing members with invalid workspace id", async () => {
            const response = await authedRequest("get", `${workspacesPath}/invalid-id/members`);
            expect(response.status).toBe(400);
            expect(response.body.message).toBe("Validation failed");
            expectNoWorkspaceLookup();
            expect(repo.findMembers).not.toHaveBeenCalled();
        });

        it("should return 401 when listing workspace members without access token", async () => {
            const response = await request(app).get(membersPath);
            expect(response.status).toBe(401);
            expect(response.body.message).toBe("Authorization header is missing");
            expectNoWorkspaceLookup();
            expect(repo.findMembers).not.toHaveBeenCalled();
        });

        it("should return 500 when repository fails to list workspace members", async () => {
            mockActor("owner");
            repo.findMembers.mockRejectedValue(new Error("Database error"));
            const response = await authedRequest("get", membersPath);
            expect(response.status).toBe(500);
            expect(response.body.message).toBe("Internal Server Error");
            expectActorLookup();
            expect(repo.findMembers).toHaveBeenCalledWith(workspaceId);
            expect(repo.findMembers).toHaveBeenCalledOnce();
        });
    });

    describe("POST /workspaces/:id/members", () => {
        it.each([["owner", "member"], ["owner", "admin"], ["admin", "member"]] as const)(
            "should allow %s to add %s", async (actorRole, targetRole) => {
                mockAddMemberRequest(actorRole);
                const input: AddWorkspaceMemberInput = { userId: targetUserId, role: targetRole };
                const added = makeMembership(targetRole, targetUserId);
                repo.addMember.mockResolvedValue(added);
                const response = await authedRequest("post", membersPath).send(input);
                expect(response.status).toBe(201);
                expect(response.body).toEqual({
                    ...added,
                    createdAt: added.createdAt.toISOString()
                });
                expectAddMemberLookups();
                expect(repo.addMember).toHaveBeenCalledWith(workspaceId, input);
                expect(repo.addMember).toHaveBeenCalledOnce();
            }
        );

        it.each([["admin", "admin"], ["member", "member"]] as const)(
            "should deny %s from adding %s", async (actorRole, targetRole) => {
                mockActor(actorRole);
                const response = await authedRequest("post", membersPath).send({ userId: targetUserId, role: targetRole });
                expect(response.status).toBe(403);
                expect(response.body.message).toBe("Insufficient permissions");
                expectActorLookup();
                expect(userRepo.findById).not.toHaveBeenCalled();
                expect(repo.addMember).not.toHaveBeenCalled();
            }
        );

        it("should deny non-member from adding members", async () => {
            mockActor(undefined);
            const response = await authedRequest("post", membersPath).send(addInput);
            expect(response.status).toBe(403);
            expect(response.body.message).toBe("Access denied");
            expectActorLookup();
            expect(userRepo.findById).not.toHaveBeenCalled();
            expect(repo.addMember).not.toHaveBeenCalled();
        });

        it("should return 404 when workspace does not exist", async () => {
            repo.findById.mockResolvedValue(undefined);
            const response = await authedRequest("post", membersPath).send(addInput);
            expect(response.status).toBe(404);
            expect(response.body.message).toBe("Workspace not found");
            expectWorkspaceLookup();
            expect(repo.findMembership).not.toHaveBeenCalled();
            expect(userRepo.findById).not.toHaveBeenCalled();
            expect(repo.addMember).not.toHaveBeenCalled();
        });

        it("should return 404 when target user does not exist", async () => {
            mockActor("owner");
            userRepo.findById.mockResolvedValue(undefined);
            const response = await authedRequest("post", membersPath).send(addInput);
            expect(response.status).toBe(404);
            expect(response.body.message).toBe("User not found");
            expectActorLookup();
            expectTargetUserLookup();
            expect(repo.addMember).not.toHaveBeenCalled();
        });

        it("should return 409 when user is already a member", async () => {
            mockAddMemberRequest("owner", makeMembership("member", targetUserId));
            const response = await authedRequest("post", membersPath).send(addInput);
            expect(response.status).toBe(409);
            expect(response.body.message).toBe("User is already a workspace member");
            expectAddMemberLookups();
            expect(repo.addMember).not.toHaveBeenCalled();
        });

        it("should reject invalid workspace ID", async () => {
            const response = await authedRequest("post", `${workspacesPath}/invalid-id/members`).send(addInput);
            expect(response.status).toBe(400);
            expect(response.body.message).toBe("Validation failed");
            expectNoWorkspaceLookup();
            expect(userRepo.findById).not.toHaveBeenCalled();
            expect(repo.addMember).not.toHaveBeenCalled();
        });

        it.each([
            { userId: "invalid-id", role: "member" },
            { userId: targetUserId, role: "owner" },
            { userId: targetUserId }
        ])("should reject invalid body %j", async (body) => {
            const response = await authedRequest("post", membersPath).send(body);
            expect(response.status).toBe(400);
            expect(response.body.message).toBe("Validation failed");
            expectNoWorkspaceLookup();
            expect(userRepo.findById).not.toHaveBeenCalled();
            expect(repo.addMember).not.toHaveBeenCalled();
        });

        it("should return 401 without access token", async () => {
            const response = await request(app).post(membersPath).send(addInput);
            expect(response.status).toBe(401);
            expect(response.body.message).toBe("Authorization header is missing");
            expectNoWorkspaceLookup();
            expect(userRepo.findById).not.toHaveBeenCalled();
            expect(repo.addMember).not.toHaveBeenCalled();
        });

        it("should return 500 when repository fails", async () => {
            mockAddMemberRequest();
            repo.addMember.mockRejectedValue(new Error("Database error"));
            const response = await authedRequest("post", membersPath).send(addInput);
            expect(response.status).toBe(500);
            expect(response.body.message).toBe("Internal Server Error");
            expectAddMemberLookups();
            expect(repo.addMember).toHaveBeenCalledWith(workspaceId, addInput);
            expect(repo.addMember).toHaveBeenCalledOnce();
        });
    });
});
