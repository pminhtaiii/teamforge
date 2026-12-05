import type { Mocked } from "vitest";
import type { WorkspaceRepository } from "../../src/modules/workspaces/workspace.repository.interface.js";
import type {
    Workspace,
    WorkspaceMember,
    WorkspaceRole
} from "../../src/modules/workspaces/workspace.types.js";
import {
    makeWorkspace,
    makeMembership
} from "./workspace.fixtures.js";
import { TEST_TARGET_USER_ID, TEST_USER_ID } from "./test.constants.js";
import { UserRepository } from "../../src/modules/users/user.repository.interface.js";
import { makeTargetUser } from "./user.fixtures.js";

export function mockActor(
    repo: Mocked<WorkspaceRepository>,
    role: WorkspaceRole | undefined,
    workspace: Workspace = makeWorkspace()
): void {
    repo.findById.mockResolvedValue(workspace)
    const membership = (role === undefined ? undefined : makeMembership(role, TEST_USER_ID, workspace.id))
    repo.findMembership.mockResolvedValueOnce(membership)
}

export function mockAddMemberRequest(
    repo: Mocked<WorkspaceRepository>,
    userRepo: Mocked<UserRepository>,
    role: "owner" | "admin" = "owner",
    existingMembership?: WorkspaceMember
): void {
    mockActor(repo, role)
    userRepo.findById.mockResolvedValue(makeTargetUser())
    repo.findMembership.mockResolvedValueOnce(existingMembership)
}

export function mockRemoveMemberRequest(
    repo: Mocked<WorkspaceRepository>,
    actorRole: "owner" | "admin" = "owner",
    targetRole: WorkspaceRole = "member"
): void {
    mockActor(repo, actorRole)
    repo.findMembership.mockResolvedValueOnce(makeMembership(targetRole, TEST_TARGET_USER_ID))
}