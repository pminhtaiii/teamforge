import { inArray } from "drizzle-orm";
import { db } from "../../src/db/client.js";
import {
    users,
    workspaces,
    workspaceMembers,
    issues
} from "../../src/db/schema.js";
import type {
    WorkspaceRole
} from "../../src/modules/workspaces/workspace.types.js";
import type {
    IssueStatus
} from "../../src/modules/issues/issue.types.js";

type DbFixturesCleanup = {
    workspaceIds?: string[]
    workspaceNames?: string[]
    userIds?: string[]
    issueIds?: string[]
}

export function makeDbIssue(
    id: string,
    title: string = "Learning Typescript",
    description: string | null = null,
    status: IssueStatus = "todo",
    createdAt?: Date
): typeof issues.$inferInsert {
    return {
        id,
        title,
        description,
        status,
        ...(createdAt !== undefined ? { createdAt } : {})
    }
}

export function makeDbUser(
    id: string,
    name: string = "Test User",
    email: string = `${id}@example.com`,
    passwordHash: string = "fake-password-hash",
    createdAt?: Date
): typeof users.$inferInsert {
    return {
        id,
        name,
        email,
        passwordHash,
        ...(createdAt !== undefined ? { createdAt } : {})
    }
}

export function makeDbWorkspace(
    id: string,
    name: string = "Backend",
    createdAt?: Date
): typeof workspaces.$inferInsert {
    return {
        id,
        name,
        ...(createdAt !== undefined ? { createdAt } : {})
    }
}

export function makeDbMembership(
    userId: string,
    workspaceId: string,
    role: WorkspaceRole,
    createdAt?: Date
): typeof workspaceMembers.$inferInsert {
    return {
        userId,
        workspaceId,
        role,
        ...(createdAt !== undefined ? { createdAt } : {})
    }
}

export async function cleanupDbFixtures(
    fixtures: DbFixturesCleanup
): Promise<void> {
    if (fixtures.issueIds !== undefined &&
        fixtures.issueIds.length > 0
    ) {
        await db.delete(issues).where(inArray(issues.id, fixtures.issueIds))
    }

    if (fixtures.workspaceIds !== undefined &&
        fixtures.workspaceIds.length > 0
    ) {
        await db.delete(workspaces).where(inArray(workspaces.id, fixtures.workspaceIds))
    }

    if (
        fixtures.workspaceNames !== undefined &&
        fixtures.workspaceNames.length > 0
    ) {
        await db.delete(workspaces)
            .where(inArray(workspaces.name, fixtures.workspaceNames))
    }

    if (fixtures.userIds !== undefined &&
        fixtures.userIds.length > 0
    ) {
        await db.delete(users).where(inArray(users.id, fixtures.userIds))
    }
}