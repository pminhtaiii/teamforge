import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";
import { generateAccessToken } from "../../src/utils/jwt.js";
import { postgresWorkspaceRepository } from "../../src/modules/workspaces/workspace.postgres.repository.js";
import { postgresUserRepository } from "../../src/modules/users/user.postgres.repository.js";
import type { AddWorkspaceMemberInput } from "../../src/modules/workspaces/workspace.types.js";
import {
    TEST_USER_ID,
    TEST_WORKSPACE_ID,
    TEST_TARGET_USER_ID,
    TEST_SECOND_WORKSPACE_ID
} from "../helpers/test.constants.js";
import {
    makeWorkspace,
    makeWorkspaceWithRole,
    makeMembership,
    makeMemberDetail
} from "../helpers/workspace.fixtures.js";
import { mockActor, mockAddMemberRequest, mockRemoveMemberRequest } from "../helpers/workspace.mocks.js";
import {
    expectWorkspaceLookup,
    expectActorLookup,
    expectNoWorkspaceLookup,
    expectTargetUserLookup,
    expectAddMemberLookups,
    expectAddMemberCall,
    expectFindMembersCall,
    expectUpdateWorkspaceCall,
    expectRemoveMemberCall,
    expectRemoveMemberLookups
} from "../helpers/workspace.assertions.js";
import { authedRequest } from "../helpers/http.helpers.js";

vi.mock("../../src/modules/workspaces/workspace.postgres.repository.js", async () => {
    const { createMockWorkspaceRepository } = await import("../helpers/repository.mocks.js");
    return { postgresWorkspaceRepository: createMockWorkspaceRepository() };
});

vi.mock("../../src/modules/users/user.postgres.repository.js", async () => {
    const { createMockUserRepository } = await import("../helpers/repository.mocks.js");
    return { postgresUserRepository: createMockUserRepository() };
});

describe("Workspace HTTP API", () => {
    const userId = TEST_USER_ID;
    const workspaceId = TEST_WORKSPACE_ID;
    const targetUserId = TEST_TARGET_USER_ID;
    const secondWorkspaceId = TEST_SECOND_WORKSPACE_ID;
    const workspacesPath = "/workspaces";
    const workspacePath = `${workspacesPath}/${workspaceId}`;
    const membersPath = `${workspacePath}/members`;
    const removeMemberPath = `${membersPath}/${targetUserId}`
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

    describe("POST /workspaces", () => {
        it("should create a workspace successfully", async () => {
            const input = { name: "Backend" };
            const workspace = makeWorkspaceWithRole("owner", input.name);
            repo.createWithOwner.mockResolvedValue(workspace);
            const response = await authedRequest("post", workspacesPath, token).send(input);
            expect(response.status).toBe(201);
            expect(response.body).toEqual({
                ...workspace,
                createdAt: workspace.createdAt.toISOString()
            });
            expect(repo.createWithOwner).toHaveBeenCalledWith(input, userId);
            expect(repo.createWithOwner).toHaveBeenCalledOnce();
        });

        it("should return 400 when workspace name is invalid", async () => {
            const response = await authedRequest("post", workspacesPath, token).send({ name: "   " });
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
            const workspaces = [
                makeWorkspaceWithRole("owner"),
                makeWorkspaceWithRole("member", "Frontend", secondWorkspaceId)
            ];
            repo.findAllByUserId.mockResolvedValue(workspaces);
            const response = await authedRequest("get", workspacesPath, token);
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
            const response = await authedRequest("get", workspacesPath, token);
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
            mockActor(repo, "member", workspace);
            const response = await authedRequest("get", workspacePath, token);
            expect(response.status).toBe(200);
            expect(response.body).toEqual({
                ...workspace,
                role: "member",
                createdAt: workspace.createdAt.toISOString()
            });
            expectActorLookup(repo);
        });

        it("should return 400 when workspace ID is invalid", async () => {
            const response = await authedRequest("get", `${workspacesPath}/invalid-id`, token);
            expect(response.status).toBe(400);
            expect(response.body.message).toBe("Validation failed");
            expectNoWorkspaceLookup(repo);
        });

        it("should return 401 when accessing workspace without token", async () => {
            const response = await request(app).get(workspacePath);
            expect(response.status).toBe(401);
            expect(response.body.message).toBe("Authorization header is missing");
            expectNoWorkspaceLookup(repo);
        });

        it("should return 403 when user is not a workspace member", async () => {
            mockActor(repo, undefined);
            const response = await authedRequest("get", workspacePath, token);
            expect(response.status).toBe(403);
            expect(response.body.message).toBe("Access denied");
            expectActorLookup(repo);
        });

        it("should return 404 when workspace does not exist", async () => {
            repo.findById.mockResolvedValue(undefined);
            const response = await authedRequest("get", workspacePath, token);
            expect(response.status).toBe(404);
            expect(response.body.message).toBe("Workspace not found");
            expectWorkspaceLookup(repo);
            expect(repo.findMembership).not.toHaveBeenCalled();
        });
    });

    describe("PATCH /workspaces/:id", () => {
        it.each(["owner", "admin"] as const)("should return 200 when %s updates workspace", async (role) => {
            const workspace = makeWorkspace("Old Workspace");
            mockActor(repo, role, workspace);
            const updatedWorkspace = { ...workspace, ...updateInput };
            repo.update.mockResolvedValue(updatedWorkspace);
            const response = await authedRequest("patch", workspacePath, token).send(updateInput);
            expect(response.status).toBe(200);
            expect(response.body).toEqual({
                ...updatedWorkspace,
                role,
                createdAt: updatedWorkspace.createdAt.toISOString()
            });
            expectActorLookup(repo);
            expectUpdateWorkspaceCall(repo, updateInput)
        });

        it("should return 403 when member updates workspace", async () => {
            mockActor(repo, "member", makeWorkspace("Old Workspace"));
            const response = await authedRequest("patch", workspacePath, token).send(updateInput);
            expect(response.status).toBe(403);
            expect(response.body.message).toBe("Insufficient permissions");
            expectActorLookup(repo);
            expect(repo.update).not.toHaveBeenCalled();
        });

        it("should return 403 when non-member updates workspace", async () => {
            mockActor(repo, undefined, makeWorkspace("Old Workspace"));
            const response = await authedRequest("patch", workspacePath, token).send(updateInput);
            expect(response.status).toBe(403);
            expect(response.body.message).toBe("Access denied");
            expectActorLookup(repo);
            expect(repo.update).not.toHaveBeenCalled();
        });

        it("should return 404 when updating a non-existent workspace", async () => {
            repo.findById.mockResolvedValue(undefined);
            const response = await authedRequest("patch", workspacePath, token).send(updateInput);
            expect(response.status).toBe(404);
            expect(response.body.message).toBe("Workspace not found");
            expectWorkspaceLookup(repo);
            expect(repo.findMembership).not.toHaveBeenCalled();
            expect(repo.update).not.toHaveBeenCalled();
        });

        it("should return 400 when workspace id is invalid", async () => {
            const response = await authedRequest("patch", `${workspacesPath}/invalid-id`, token).send(updateInput);
            expect(response.status).toBe(400);
            expect(response.body.message).toBe("Validation failed");
            expectNoWorkspaceLookup(repo);
            expect(repo.update).not.toHaveBeenCalled();
        });

        it("should return 400 when update workspace body is invalid", async () => {
            const response = await authedRequest("patch", workspacePath, token).send({ name: "   " });
            expect(response.status).toBe(400);
            expect(response.body.message).toBe("Validation failed");
            expectNoWorkspaceLookup(repo);
            expect(repo.update).not.toHaveBeenCalled();
        });

        it("should return 401 when updating workspace without access token", async () => {
            const response = await request(app).patch(workspacePath).send(updateInput);
            expect(response.status).toBe(401);
            expect(response.body.message).toBe("Authorization header is missing");
            expectNoWorkspaceLookup(repo);
            expect(repo.update).not.toHaveBeenCalled();
        });

        it("should return 500 when repository fails to update workspace", async () => {
            mockActor(repo, "owner", makeWorkspace("Old Workspace"));
            repo.update.mockRejectedValue(new Error("Database error"));
            const response = await authedRequest("patch", workspacePath, token).send(updateInput);
            expect(response.status).toBe(500);
            expect(response.body.message).toBe("Internal Server Error");
            expectActorLookup(repo);
            expectUpdateWorkspaceCall(repo, updateInput)
        });
    });

    describe("GET /workspaces/:id/members", () => {
        it.each(["owner", "admin", "member"] as const)("should return 200 when %s lists workspace members", async (role) => {
            mockActor(repo, role);
            const members = [makeMemberDetail(role)];
            repo.findMembers.mockResolvedValue(members);
            const response = await authedRequest("get", membersPath, token);
            expect(response.status).toBe(200);
            expect(response.body).toEqual(
                members.map(member => ({
                    ...member,
                    createdAt: member.createdAt.toISOString()
                }))
            );
            expectActorLookup(repo);
            expectFindMembersCall(repo, workspaceId)
        });

        it("should return 403 when non-member lists workspace members", async () => {
            mockActor(repo, undefined);
            const response = await authedRequest("get", membersPath, token);
            expect(response.status).toBe(403);
            expect(response.body.message).toBe("Access denied");
            expectActorLookup(repo);
            expect(repo.findMembers).not.toHaveBeenCalled();
        });

        it("should return 404 when listing members of a non-existent workspace", async () => {
            repo.findById.mockResolvedValue(undefined);
            const response = await authedRequest("get", membersPath, token);
            expect(response.status).toBe(404);
            expect(response.body.message).toBe("Workspace not found");
            expectWorkspaceLookup(repo);
            expect(repo.findMembership).not.toHaveBeenCalled();
            expect(repo.findMembers).not.toHaveBeenCalled();
        });

        it("should return 400 when listing members with invalid workspace id", async () => {
            const response = await authedRequest("get", `${workspacesPath}/invalid-id/members`, token);
            expect(response.status).toBe(400);
            expect(response.body.message).toBe("Validation failed");
            expectNoWorkspaceLookup(repo);
            expect(repo.findMembers).not.toHaveBeenCalled();
        });

        it("should return 401 when listing workspace members without access token", async () => {
            const response = await request(app).get(membersPath);
            expect(response.status).toBe(401);
            expect(response.body.message).toBe("Authorization header is missing");
            expectNoWorkspaceLookup(repo);
            expect(repo.findMembers).not.toHaveBeenCalled();
        });

        it("should return 500 when repository fails to list workspace members", async () => {
            mockActor(repo, "owner");
            repo.findMembers.mockRejectedValue(new Error("Database error"));
            const response = await authedRequest("get", membersPath, token);
            expect(response.status).toBe(500);
            expect(response.body.message).toBe("Internal Server Error");
            expectActorLookup(repo);
            expectFindMembersCall(repo, workspaceId)
        });
    });

    describe("POST /workspaces/:id/members", () => {
        it.each([["owner", "member"], ["owner", "admin"], ["admin", "member"]] as const)(
            "should allow %s to add %s", async (actorRole, targetRole) => {
                mockAddMemberRequest(repo, userRepo, actorRole);
                const input: AddWorkspaceMemberInput = { userId: targetUserId, role: targetRole };
                const added = makeMembership(targetRole, targetUserId);
                repo.addMember.mockResolvedValue(added);
                const response = await authedRequest("post", membersPath, token).send(input);
                expect(response.status).toBe(201);
                expect(response.body).toEqual({
                    ...added,
                    createdAt: added.createdAt.toISOString()
                });
                expectAddMemberLookups(repo, userRepo);
                expectAddMemberCall(repo, input)
            }
        );

        it.each([["admin", "admin"], ["member", "member"]] as const)(
            "should deny %s from adding %s", async (actorRole, targetRole) => {
                mockActor(repo, actorRole);
                const response = await authedRequest("post", membersPath, token).send({ userId: targetUserId, role: targetRole });
                expect(response.status).toBe(403);
                expect(response.body.message).toBe("Insufficient permissions");
                expectActorLookup(repo);
                expect(userRepo.findById).not.toHaveBeenCalled();
                expect(repo.addMember).not.toHaveBeenCalled();
            }
        );

        it("should deny non-member from adding members", async () => {
            mockActor(repo, undefined);
            const response = await authedRequest("post", membersPath, token).send(addInput);
            expect(response.status).toBe(403);
            expect(response.body.message).toBe("Access denied");
            expectActorLookup(repo);
            expect(userRepo.findById).not.toHaveBeenCalled();
            expect(repo.addMember).not.toHaveBeenCalled();
        });

        it("should return 404 when workspace does not exist", async () => {
            repo.findById.mockResolvedValue(undefined);
            const response = await authedRequest("post", membersPath, token).send(addInput);
            expect(response.status).toBe(404);
            expect(response.body.message).toBe("Workspace not found");
            expectWorkspaceLookup(repo);
            expect(repo.findMembership).not.toHaveBeenCalled();
            expect(userRepo.findById).not.toHaveBeenCalled();
            expect(repo.addMember).not.toHaveBeenCalled();
        });

        it("should return 404 when target user does not exist", async () => {
            mockActor(repo, "owner");
            userRepo.findById.mockResolvedValue(undefined);
            const response = await authedRequest("post", membersPath, token).send(addInput);
            expect(response.status).toBe(404);
            expect(response.body.message).toBe("User not found");
            expectActorLookup(repo);
            expectTargetUserLookup(userRepo);
            expect(repo.addMember).not.toHaveBeenCalled();
        });

        it("should return 409 when user is already a member", async () => {
            mockAddMemberRequest(repo, userRepo, "owner", makeMembership("member", targetUserId));
            const response = await authedRequest("post", membersPath, token).send(addInput);
            expect(response.status).toBe(409);
            expect(response.body.message).toBe("User is already a workspace member");
            expectAddMemberLookups(repo, userRepo);
            expect(repo.addMember).not.toHaveBeenCalled();
        });

        it("should reject invalid workspace ID", async () => {
            const response = await authedRequest("post", `${workspacesPath}/invalid-id/members`, token).send(addInput);
            expect(response.status).toBe(400);
            expect(response.body.message).toBe("Validation failed");
            expectNoWorkspaceLookup(repo);
            expect(userRepo.findById).not.toHaveBeenCalled();
            expect(repo.addMember).not.toHaveBeenCalled();
        });

        it.each([
            { userId: "invalid-id", role: "member" },
            { userId: targetUserId, role: "owner" },
            { userId: targetUserId }
        ])("should reject invalid body %j", async (body) => {
            const response = await authedRequest("post", membersPath, token).send(body);
            expect(response.status).toBe(400);
            expect(response.body.message).toBe("Validation failed");
            expectNoWorkspaceLookup(repo);
            expect(userRepo.findById).not.toHaveBeenCalled();
            expect(repo.addMember).not.toHaveBeenCalled();
        });

        it("should return 401 without access token", async () => {
            const response = await request(app).post(membersPath).send(addInput);
            expect(response.status).toBe(401);
            expect(response.body.message).toBe("Authorization header is missing");
            expectNoWorkspaceLookup(repo);
            expect(userRepo.findById).not.toHaveBeenCalled();
            expect(repo.addMember).not.toHaveBeenCalled();
        });

        it("should return 500 when repository fails", async () => {
            mockAddMemberRequest(repo, userRepo);
            repo.addMember.mockRejectedValue(new Error("Database error"));
            const response = await authedRequest("post", membersPath, token).send(addInput);
            expect(response.status).toBe(500);
            expect(response.body.message).toBe("Internal Server Error");
            expectAddMemberLookups(repo, userRepo);
            expectAddMemberCall(repo, addInput)
        });

        it("should return 409 when duplicate membership race conditions occurs", async () => {
            mockAddMemberRequest(repo, userRepo)
            const error = {
                cause: {
                    code: "23505",
                    constraint_name: "workspace_members_user_id_workspace_id_pk"
                }
            }
            repo.addMember.mockRejectedValue(error)
            const response = await authedRequest("post", membersPath, token).send(addInput)
            expect(response.status).toBe(409)
            expect(response.body.message).toBe("User is already a workspace member")
            expectAddMemberLookups(repo, userRepo)
            expectAddMemberCall(repo,addInput)
        })
    });

    describe("DELETE /workspaces/:id/members/:targetUserId", () => {
        it.each([
            ["owner", "member"],
            ["owner", "admin"],
            ["admin", "member"]
        ] as const)(
            "should return 204 when %s removes %s",
            async (actorRole, targetRole) => {
                mockRemoveMemberRequest(repo, actorRole, targetRole)
                repo.removeMember.mockResolvedValue(true)
                const response = await authedRequest("delete", removeMemberPath, token)
                expect(response.status).toBe(204)
                expect(response.text).toBe("")
                expectRemoveMemberLookups(repo)
                expectRemoveMemberCall(repo)
            }
        )

        it.each([
            ["admin", "admin"],
            ["owner", "owner"],
            ["admin", "owner"]
        ] as const)(
            "should return 403 when %s tries to remove %s",
            async (actorRole, targetRole) => {
                mockRemoveMemberRequest(repo, actorRole, targetRole)
                const response = await authedRequest("delete", removeMemberPath, token)
                expect(response.status).toBe(403)
                expect(response.body.message).toBe("Insufficient permissions")
                expectRemoveMemberLookups(repo)
                expect(repo.removeMember).not.toHaveBeenCalled()
            }
        )

        it.each([
            ["member", "Insufficient permissions"],
            [undefined, "Access denied"]
        ] as const)(
            "should return 403 when actor role is %s",
            async (actorRole, message) => {
                mockActor(repo, actorRole)
                const response = await authedRequest("delete", removeMemberPath, token)
                expect(response.status).toBe(403)
                expect(response.body.message).toBe(message)
                expectActorLookup(repo)
                expect(repo.removeMember).not.toHaveBeenCalled()
            }
        )

        it("should return 403 when actor tries to remove themselves", async () => {
            mockActor(repo, "owner")
            const response = await authedRequest("delete", `${membersPath}/${userId}`, token)
            expect(response.status).toBe(403)
            expect(response.body.message).toBe("Cannot remove yourself")
            expectActorLookup(repo)
            expect(repo.removeMember).not.toHaveBeenCalled()
        })

        it("should return 404 when workspace does not exist", async () => {
            repo.findById.mockResolvedValue(undefined)
            const response = await authedRequest("delete", removeMemberPath, token)
            expect(response.status).toBe(404)
            expect(response.body.message).toBe("Workspace not found")
            expectWorkspaceLookup(repo)
            expect(repo.findMembership).not.toHaveBeenCalled()
            expect(repo.removeMember).not.toHaveBeenCalled()
        })

        it("should return 404 when target membership does not exist", async () => {
            mockActor(repo, "owner")
            repo.findMembership.mockResolvedValueOnce(undefined)
            const response = await authedRequest("delete", removeMemberPath, token)
            expect(response.status).toBe(404)
            expect(response.body.message).toBe("Workspace member not found")
            expectRemoveMemberLookups(repo)
            expect(repo.removeMember).not.toHaveBeenCalled()
        })

        it("should return 404 when membership was concurrently removed", async () => {
            mockRemoveMemberRequest(repo)
            repo.removeMember.mockResolvedValue(false)
            const response = await authedRequest("delete", removeMemberPath, token)
            expect(response.status).toBe(404)
            expect(response.body.message).toBe("Workspace member not found")
            expectRemoveMemberLookups(repo)
            expectRemoveMemberCall(repo)
        })

        it.each([
            `/workspaces/invalid-id/members/${targetUserId}`,
            `${membersPath}/invalid-id`
        ])("should return 400 for invalid params: %s", async (path) => {
            const response = await authedRequest("delete", path, token)
            expect(response.status).toBe(400)
            expect(response.body.message).toBe("Validation failed")
            expectNoWorkspaceLookup(repo)
            expect(repo.removeMember).not.toHaveBeenCalled()
        })

        it("should return 401 when access token is missing", async () => {
            const response = await request(app).delete(removeMemberPath)
            expect(response.status).toBe(401)
            expect(response.body.message).toBe("Authorization header is missing")
            expectNoWorkspaceLookup(repo)
            expect(repo.removeMember).not.toHaveBeenCalled()
        })

        it("should return 500 when repository fails", async () => {
            mockRemoveMemberRequest(repo)
            const error = new Error("Database error")
            repo.removeMember.mockRejectedValue(error)
            const response = await authedRequest("delete", removeMemberPath, token)
            expect(response.status).toBe(500)
            expect(response.body.message).toBe("Internal Server Error")
            expectRemoveMemberLookups(repo)
            expectRemoveMemberCall(repo)
        })
    })
});
