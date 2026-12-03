import type {
    Workspace,
    WorkspaceRole,
    WorkspaceWithRole,
    WorkspaceMember,
    WorkspaceMemberDetail
} from "../../src/modules/workspaces/workspace.types.js";

import {
    TEST_USER_ID,
    TEST_WORKSPACE_ID,
    TEST_CREATED_AT
} from "./test.constants.js";

export function makeWorkspace(
    name: string = "Backend",
    id: string = TEST_WORKSPACE_ID
): Workspace {
    return {
        id,
        name,
        createdAt: new Date(TEST_CREATED_AT)
    }
}

export function makeWorkspaceWithRole(
    role: WorkspaceRole,
    name: string = "Backend",
    id: string = TEST_WORKSPACE_ID
): WorkspaceWithRole {
    return {
        ...makeWorkspace(name, id),
        role
    }
}

export function makeMembership(
    role: WorkspaceRole,
    memberId: string = TEST_USER_ID,
    workspaceId: string = TEST_WORKSPACE_ID
): WorkspaceMember {
    return {
        userId: memberId,
        workspaceId,
        role,
        createdAt: new Date(TEST_CREATED_AT)
    }
}

export function makeMemberDetail(
    role: WorkspaceRole,
    memberId: string = TEST_USER_ID,
    name: string = "Alice",
    email: string = "alice@test.com"
): WorkspaceMemberDetail {
    return {
        userId: memberId,
        name,
        email,
        role,
        createdAt: new Date(TEST_CREATED_AT)
    }
}