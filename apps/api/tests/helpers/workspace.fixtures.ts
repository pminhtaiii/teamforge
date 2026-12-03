import type {
    Workspace,
    WorkspaceRole,
    WorkspaceWithRole,
    WorkspaceMember,
    WorkspaceMemberDetail
} from "../../src/modules/workspaces/workspace.types.js";

export const TEST_USER_ID = "550e8400-e29b-41d4-a716-446655440000"
export const TEST_WORKSPACE_ID = "550e8400-e29b-41d4-a716-446655440001"
export const TEST_TARGET_USER_ID = "550e8400-e29b-41d4-a716-446655440002"
export const TEST_SECOND_WORKSPACE_ID = "550e8400-e29b-41d4-a716-446655440003"
export const TEST_CREATED_AT = "2026-01-01T00:00:00.000Z"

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