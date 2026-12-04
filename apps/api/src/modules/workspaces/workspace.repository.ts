import { db } from "../../db/client.js";
import { workspaces, workspaceMembers, users } from "../../db/schema.js";
import { eq, and } from "drizzle-orm";
import type { Workspace, WorkspaceWithRole, WorkspaceMember, CreateWorkspaceInput, UpdateWorkspaceInput, WorkspaceMemberDetail, AddWorkspaceMemberInput } from "./workspace.types.js";

export async function findWorkspaceById(workspaceId: string): Promise<Workspace | undefined> {
    const result = await db.select().from(workspaces).where(eq(workspaces.id, workspaceId)).limit(1)
    return result[0]
}

export async function findWorkspacesByUserId(userId: string): Promise<WorkspaceWithRole[]> {
    const result = await db.select({
        id: workspaces.id,
        name: workspaces.name,
        createdAt: workspaces.createdAt,
        role: workspaceMembers.role
    }).from(workspaces)
    .innerJoin(workspaceMembers, eq(workspaces.id, workspaceMembers.workspaceId))
    .where(eq(workspaceMembers.userId, userId))
    return result;
}

export async function findMembership(userId: string, workspaceId: string): Promise<WorkspaceMember | undefined> {
    const result = await db.select().from(workspaceMembers).where(
        and(
            eq(workspaceMembers.userId, userId),
            eq(workspaceMembers.workspaceId, workspaceId)
        )
    ).limit(1)
    return result[0]
}

export async function createWorkspaceWithOwner(input: CreateWorkspaceInput, ownerId: string): Promise<WorkspaceWithRole> {
    return await db.transaction(async (tx) => {
        const result = await tx.insert(workspaces).values({
            name: input.name
        }).returning()
        const workspace = result[0]
        if (workspace === undefined) {
            throw new Error("Failed to create workspace")
        }
        await tx.insert(workspaceMembers).values({
            userId: ownerId,
            workspaceId: workspace.id,
            role: "owner"
        })
        return {
            ...workspace,
            role: "owner" as const
        }
    })
}

export async function updateWorkspace(workspaceId: string, input: UpdateWorkspaceInput): Promise<Workspace | undefined> {
    const result = await db.update(workspaces).set({ name: input.name }).where(eq(workspaces.id, workspaceId)).returning()
    return result[0]
}

export async function findWorkspaceMembers(workspaceId: string): Promise<WorkspaceMemberDetail[]> {
    const result = await db.select({
        userId: users.id,
        name: users.name,
        email: users.email,
        role: workspaceMembers.role,
        createdAt: workspaceMembers.createdAt
    }).from(workspaceMembers).innerJoin(users, eq(workspaceMembers.userId, users.id)).where(eq(workspaceMembers.workspaceId, workspaceId))
    return result
}

export async function addWorkspaceMember(workspaceId: string, input: AddWorkspaceMemberInput): Promise<WorkspaceMember> {
    const result = await db.insert(workspaceMembers).values({
        userId: input.userId,
        workspaceId,
        role: input.role
    }).returning()
    if (result[0] === undefined) {
        throw new Error("Failed to add workspace member")
    }
    return result[0]
}

export async function removeWorkspaceMember(workspaceId: string, userId: string): Promise<boolean> {
    const result = await db.delete(workspaceMembers).where(
        and(
            eq(workspaceMembers.workspaceId, workspaceId),
            eq(workspaceMembers.userId, userId)
        )
    ).returning({
        userId: workspaceMembers.userId
    })
    return result.length > 0
}