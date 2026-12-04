import { vi, type Mocked } from "vitest";
import type { WorkspaceRepository } from "../../src/modules/workspaces/workspace.repository.interface.js";
import type { UserRepository } from "../../src/modules/users/user.repository.interface.js";
import type { IssueRepository } from "../../src/modules/issues/issue.repository.interface.js";

export function createMockWorkspaceRepository(): Mocked<WorkspaceRepository> {
    return {
        findById: vi.fn(),
        findAllByUserId: vi.fn(),
        findMembership: vi.fn(),
        findMembers: vi.fn(),
        createWithOwner: vi.fn(),
        update: vi.fn(),
        addMember: vi.fn(),
        removeMember: vi.fn()
    }
}

export function createMockUserRepository(): Mocked<UserRepository> {
    return {
        findById: vi.fn(),
        findByEmail: vi.fn(),
        insert: vi.fn()
    }
}

export function createMockIssueRepository(): Mocked<IssueRepository> {
    return {
        findById: vi.fn(),
        findAll: vi.fn(),
        insert: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
    }
}