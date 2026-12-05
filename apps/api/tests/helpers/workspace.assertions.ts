import { expect, Mock, type Mocked } from "vitest";
import type {
    WorkspaceRepository
} from "../../src/modules/workspaces/workspace.repository.interface.js";
import type {
    UserRepository
} from "../../src/modules/users/user.repository.interface.js";
import {
    TEST_USER_ID,
    TEST_WORKSPACE_ID,
    TEST_TARGET_USER_ID
} from "./test.constants.js";
import { AddWorkspaceMemberInput, UpdateWorkspaceInput } from "../../src/modules/workspaces/workspace.types.js";

export function expectWorkspaceLookup(
    repo: Mocked<WorkspaceRepository>,
    workspaceId: string = TEST_WORKSPACE_ID
): void {
    expect(repo.findById).toHaveBeenCalledWith(workspaceId)
    expect(repo.findById).toHaveBeenCalledOnce()
}

export function expectMembershipLookup(
    repo: Mocked<WorkspaceRepository>,
    userId: string = TEST_USER_ID,
    workspaceId: string = TEST_WORKSPACE_ID
): void {
    expect(repo.findMembership).toHaveBeenCalledWith(userId, workspaceId)
    expect(repo.findMembership).toHaveBeenCalledOnce()
}

export function expectActorLookup(
    repo: Mocked<WorkspaceRepository>,
    userId: string = TEST_USER_ID,
    workspaceId: string = TEST_WORKSPACE_ID
): void {
    expectWorkspaceLookup(repo, workspaceId)
    expectMembershipLookup(repo, userId, workspaceId)
}

export function expectNoWorkspaceLookup(
    repo: Mocked<WorkspaceRepository>
): void {
    expect(repo.findById).not.toHaveBeenCalled()
    expect(repo.findMembership).not.toHaveBeenCalled()
}

export function expectTargetUserLookup(
    userRepo: Mocked<UserRepository>,
    targetUserId: string = TEST_TARGET_USER_ID
): void {
    expect(userRepo.findById).toHaveBeenCalledWith(targetUserId)
    expect(userRepo.findById).toHaveBeenCalledOnce()
}

export function expectActorAndTargetLookups(
    repo: Mocked<WorkspaceRepository>,
    userId: string = TEST_USER_ID,
    targetUserId: string = TEST_TARGET_USER_ID,
    workspaceId: string = TEST_WORKSPACE_ID
): void {
    expectWorkspaceLookup(repo, workspaceId)
    expect(repo.findMembership).toHaveBeenCalledTimes(2)
    expect(repo.findMembership).toHaveBeenNthCalledWith(1, userId, workspaceId)
    expect(repo.findMembership).toHaveBeenNthCalledWith(2, targetUserId, workspaceId)
}

export function expectAddMemberLookups(
    repo: Mocked<WorkspaceRepository>,
    userRepo: Mocked<UserRepository>,
    userId: string = TEST_USER_ID,
    targetUserId: string = TEST_TARGET_USER_ID,
    workspaceId: string = TEST_WORKSPACE_ID
): void {
    expectActorAndTargetLookups(repo, userId, targetUserId, workspaceId)
    expectTargetUserLookup(userRepo, targetUserId)
}

export function expectAddMemberCall(
    repo: Mocked<WorkspaceRepository>,
    input: AddWorkspaceMemberInput,
    workspaceId: string = TEST_WORKSPACE_ID
): void {
    expect(repo.addMember).toHaveBeenCalledWith(workspaceId, input)
    expect(repo.addMember).toHaveBeenCalledOnce()
}

export function expectFindMembersCall(
    repo: Mocked<WorkspaceRepository>,
    workspaceId: string = TEST_WORKSPACE_ID
): void {
    expect(repo.findMembers).toHaveBeenCalledWith(workspaceId)
    expect(repo.findMembers).toHaveBeenCalledOnce()
}

export function expectUpdateWorkspaceCall(
    repo: Mocked<WorkspaceRepository>,
    input: UpdateWorkspaceInput,
    workspaceId: string = TEST_WORKSPACE_ID
): void {
    expect(repo.update).toHaveBeenCalledWith(workspaceId, input)
    expect(repo.update).toHaveBeenCalledOnce()
}

export function expectFindAllByUserIdCall(
    repo: Mocked<WorkspaceRepository>,
    userId: string = TEST_USER_ID
): void {
    expect(repo.findAllByUserId).toHaveBeenCalledWith(userId)
    expect(repo.findAllByUserId).toHaveBeenCalledOnce()
}

export function expectRemoveMemberLookups(
    repo: Mocked<WorkspaceRepository>,
    userId: string = TEST_USER_ID,
    targetUserId: string = TEST_TARGET_USER_ID,
    workspaceId: string = TEST_WORKSPACE_ID
): void {
    expectActorAndTargetLookups(repo, userId, targetUserId, workspaceId)
}

export function expectRemoveMemberCall(
    repo: Mocked<WorkspaceRepository>,
    targetUserId: string = TEST_TARGET_USER_ID,
    workspaceId: string = TEST_WORKSPACE_ID
): void {
    expect(repo.removeMember).toHaveBeenCalledWith(workspaceId, targetUserId)
    expect(repo.removeMember).toHaveBeenCalledOnce()
}