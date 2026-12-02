import { describe, it, expect, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db, client } from "../../../src/db/client.js";
import { users, workspaces, workspaceMembers } from "../../../src/db/schema.js";
import { postgresWorkspaceRepository } from "../../../src/modules/workspaces/workspace.postgres.repository.js";
import { AddWorkspaceMemberInput } from "../../../src/modules/workspaces/workspace.types.js";

afterAll(async () => {
    await client.end()
})

describe("Workspace Repository Integration", () => {
    it("should find an existing workspace by ID", async () => {
        const workspaceId = randomUUID()
        const name = "Test Workspace"

        try {
            await db.insert(workspaces).values({
                id: workspaceId,
                name: name
            })
            const result = await postgresWorkspaceRepository.findById(workspaceId)
            expect(result).not.toBeUndefined()
            expect(result?.id).toBe(workspaceId)
            expect(result?.name).toBe(name)
            expect(result?.createdAt).toBeInstanceOf(Date)
        } finally {
            await db.delete(workspaces).where(eq(workspaces.id, workspaceId))
        }
    })

    it("should return undefined when workspace does not exist", async () => {
        const workspaceId = randomUUID()
        const result = await postgresWorkspaceRepository.findById(workspaceId)
        expect(result).toBeUndefined()
    })

    it("should return workspaces with roles for a user", async () => {
        const userId = randomUUID()
        const workspaceId1 = randomUUID()
        const workspaceId2 = randomUUID()
        const workspaceId3 = randomUUID()
        try {
            await db.insert(users).values({
                id: userId,
                name: "Test User",
                email: `${userId}@example.com`,
                passwordHash: "fake-password-hash"
            })
            await db.insert(workspaces).values([
                { id: workspaceId1, name: "Backend" },
                { id: workspaceId2, name: "Frontend" },
                { id: workspaceId3, name: "Personal" }
            ])
            await db.insert(workspaceMembers).values([
                {
                    userId,
                    workspaceId: workspaceId1,
                    role: "owner"
                },
                {
                    userId,
                    workspaceId: workspaceId2,
                    role: "member"
                }
            ])
            const result = await postgresWorkspaceRepository.findAllByUserId(userId)
            expect(result).toHaveLength(2)
            const workspace1 = result.find(workspace => workspace.id === workspaceId1)
            expect(workspace1?.role).toBe("owner")
            const workspace2 = result.find(workspace => workspace.id === workspaceId2)
            expect(workspace2?.role).toBe("member")
            expect(result.some(workspace => workspace.id === workspaceId3)).toBe(false)
        } finally {
            await db.delete(workspaces)
                .where(eq(workspaces.id, workspaceId1))

            await db.delete(workspaces)
                .where(eq(workspaces.id, workspaceId2))

            await db.delete(workspaces)
                .where(eq(workspaces.id, workspaceId3))

            await db.delete(users)
                .where(eq(users.id, userId))
        }
    })

    it("should return an empty array when user has no workspaces", async () => {
        const userId = randomUUID()
        try {
            await db.insert(users).values({
                id: userId,
                name: "Test User",
                email: `${userId}@example.com`,
                passwordHash: "fake-password-hash"
            })
            const result = await postgresWorkspaceRepository.findAllByUserId(userId)
            expect(result).toEqual([])
        } finally {
            await db.delete(users).where(eq(users.id, userId))
        }
    })

    it("should find an existing membership", async () => {
        const userId = randomUUID()
        const workspaceId = randomUUID()
        try {
            await db.insert(users).values({
                id: userId,
                name: "Test User",
                email: `${userId}@example.com`,
                passwordHash: "fake-password-hash"
            })
            await db.insert(workspaces).values([
                { id: workspaceId, name: "Backend" }
            ])
            await db.insert(workspaceMembers).values([
                {
                    userId,
                    workspaceId: workspaceId,
                    role: "owner"
                }
            ])
            const result = await postgresWorkspaceRepository.findMembership(userId, workspaceId)
            expect(result).not.toBeUndefined()
            expect(result?.userId).toBe(userId)
            expect(result?.workspaceId).toBe(workspaceId)
            expect(result?.role).toBe("owner")
            expect(result?.createdAt).toBeInstanceOf(Date)
        } finally {
            await db.delete(workspaces).where(eq(workspaces.id, workspaceId))
            await db.delete(users).where(eq(users.id, userId))
        }
    })

    it("should return undefined when membership does not exist", async () => {
        const userId = randomUUID()
        const workspaceId = randomUUID()
        try {
            await db.insert(users).values({
                id: userId,
                name: "Test User",
                email: `${userId}@example.com`,
                passwordHash: "fake-password-hash"
            })
            await db.insert(workspaces).values([
                { id: workspaceId, name: "Backend" }
            ])
            const result = await postgresWorkspaceRepository.findMembership(userId, workspaceId)
            expect(result).toBeUndefined()
        } finally {
            await db.delete(workspaces).where(eq(workspaces.id, workspaceId))
            await db.delete(users).where(eq(users.id, userId))
        }
    })

    it("should reject membership when user does not exist", async () => {
        const userId = randomUUID()
        const workspaceId = randomUUID()
        try {
            await db.insert(workspaces).values({
                id: workspaceId,
                name: "Backend"
            })
            await expect(
                db.insert(workspaceMembers).values({
                    userId,
                    workspaceId,
                    role: "member"
                })
            ).rejects.toMatchObject({
                cause: {
                    code: "23503"
                }
            })
        } finally {
            await db.delete(workspaces).where(eq(workspaces.id, workspaceId))
        }
    })

    it("should reject membership when user does not exist", async () => {
        const userId = randomUUID()
        const workspaceId = randomUUID()
        try {
            await db.insert(workspaces).values([
                { id: workspaceId, name: "Backend" }
            ])
            await expect(
                db.insert(workspaceMembers).values({
                    userId,
                    workspaceId,
                    role: "member"
                })
            ).rejects.toMatchObject({
                cause: {
                    code: "23503"
                }
            })
        } finally {
            await db.delete(workspaces).where(eq(workspaces.id, workspaceId))
        }
    })

    it("should reject membership when workspace does not exist", async () => {
        const userId = randomUUID()
        const workspaceId = randomUUID()
        try {
            await db.insert(users).values({
                id: userId,
                name: "Test User",
                email: `${userId}@example.com`,
                passwordHash: "fake-password-hash"
            })
            await expect(
                db.insert(workspaceMembers).values({
                    userId,
                    workspaceId,
                    role: "member"
                })
            ).rejects.toMatchObject({
                cause: {
                    code: "23503"
                }
            })
        } finally {
            await db.delete(users).where(eq(users.id, userId))
        }
    })

    it("should cascade delete memberships when workspace is deleted", async () => {
        const userId = randomUUID()
        const workspaceId = randomUUID()
        try {
            await db.insert(users).values({
                id: userId,
                name: "Test User",
                email: `${userId}@example.com`,
                passwordHash: "fake-password-hash"
            })
            await db.insert(workspaces).values({
                id: workspaceId,
                name: "Backend"
            })
            await db.insert(workspaceMembers).values({
                userId,
                workspaceId,
                role: "owner"
            })
            const membershipBefore =
                await postgresWorkspaceRepository.findMembership(userId, workspaceId)
            expect(membershipBefore).not.toBeUndefined()
            expect(membershipBefore?.role).toBe("owner")
            await db.delete(workspaces)
                .where(eq(workspaces.id, workspaceId))
            const workspace =
                await postgresWorkspaceRepository.findById(workspaceId)
            expect(workspace).toBeUndefined()
            const membershipAfter =
                await postgresWorkspaceRepository.findMembership(userId, workspaceId)
            expect(membershipAfter).toBeUndefined()
            const result = await db.select().from(users).where(eq(users.id, userId))
            expect(result).toHaveLength(1)
            expect(result[0]?.id).toBe(userId)
        } finally {
            await db.delete(workspaces)
                .where(eq(workspaces.id, workspaceId))
            await db.delete(users)
                .where(eq(users.id, userId))
        }
    })

    it("should cascade delete memberships when user is deleted", async () => {
        const userId = randomUUID()
        const workspaceId = randomUUID()
        try {
            await db.insert(users).values({
                id: userId,
                name: "Test User",
                email: `${userId}@example.com`,
                passwordHash: "fake-password-hash"
            })
            await db.insert(workspaces).values({
                id: workspaceId,
                name: "Backend"
            })
            await db.insert(workspaceMembers).values({
                userId,
                workspaceId,
                role: "owner"
            })
            const membershipBefore =
                await postgresWorkspaceRepository.findMembership(userId, workspaceId)
            expect(membershipBefore).not.toBeUndefined()
            expect(membershipBefore?.role).toBe("owner")
            await db.delete(users)
                .where(eq(users.id, userId))
            const deletedUser = await db.select().from(users).where(eq(users.id, userId))
            expect(deletedUser).toHaveLength(0)
            const membershipAfter = await postgresWorkspaceRepository.findMembership(userId, workspaceId)
            expect(membershipAfter).toBeUndefined()
            const result = await db.select().from(workspaces).where(eq(workspaces.id, workspaceId))
            expect(result).toHaveLength(1)
            expect(result[0]?.id).toBe(workspaceId)
        } finally {
            await db.delete(workspaces)
                .where(eq(workspaces.id, workspaceId))
            await db.delete(users)
                .where(eq(users.id, userId))
        }
    })

    it("should create workspace with owner successfully", async () => {
        const userId = randomUUID()
        const workspaceName = `Backend-${randomUUID()}`
        try {
            await db.insert(users).values({
                id: userId,
                name: "Test User",
                email: `${userId}@example.com`,
                passwordHash: "fake-password-hash"
            })
            const workspace = await postgresWorkspaceRepository.createWithOwner({ name: workspaceName }, userId)
            expect(workspace.name).toBe(workspaceName)
            expect(typeof workspace.id).toBe("string")
            expect(workspace.role).toBe("owner")
            expect(workspace.createdAt).toBeInstanceOf(Date)
            const savedWorkspace = await postgresWorkspaceRepository.findById(workspace.id)
            expect(savedWorkspace).not.toBeUndefined()
            expect(savedWorkspace?.id).toBe(workspace.id)
            expect(savedWorkspace?.name).toBe(workspace.name)
            const result = await postgresWorkspaceRepository.findMembership(userId, workspace.id)
            expect(result).not.toBeUndefined()
            expect(result?.userId).toBe(userId)
            expect(result?.workspaceId).toBe(workspace.id)
            expect(result?.role).toBe("owner")
        } finally {
            await db.delete(workspaces).where(eq(workspaces.name, workspaceName))
            await db.delete(users).where(eq(users.id, userId))
        }
    })

    it("should rollback workspace creation when owner does not exist", async () => {
        const ownerId = randomUUID()
        const workspaceName = `Rollback-${randomUUID()}`
        try {
            await expect(
                postgresWorkspaceRepository.createWithOwner({ name: workspaceName }, ownerId)
            ).rejects.toMatchObject({
                cause: {
                    code: "23503"
                }
            })
            const result = await db.select().from(workspaces).where(eq(workspaces.name, workspaceName))
            expect(result).toEqual([])
        } finally {
            await db.delete(workspaces).where(eq(workspaces.name, workspaceName))
        }
    })

    it("should update an existing workspace", async () => {
        const workspaceId = randomUUID()
        try {
            await db.insert(workspaces).values({
                id: workspaceId,
                name: "Old Workspace"
            })
            const result = await postgresWorkspaceRepository.update(workspaceId, { name: "New Workspace" })
            expect(result).not.toBeUndefined()
            expect(result?.id).toBe(workspaceId)
            expect(result?.name).toBe("New Workspace")
            const response = await db.select().from(workspaces).where(eq(workspaces.id, workspaceId))
            expect(response).toHaveLength(1)
            expect(response[0]?.name).toBe("New Workspace")
        } finally {
            await db.delete(workspaces).where(eq(workspaces.id, workspaceId))
        }
    })

    it("should return undefined when updating a non-existent workspace", async () => {
        const workspaceId = randomUUID()
        const result = await postgresWorkspaceRepository.update(workspaceId, { name: "New Workspace" })
        expect(result).toBeUndefined()
    })

    it("should preserve id and createdAt when updating workspace", async () => {
        const workspaceId = randomUUID()
        const createdAt = new Date("2026-01-01T00:00:00.000Z")
        try {
            await db.insert(workspaces).values({
                id: workspaceId,
                name: "Old Workspace",
                createdAt: createdAt
            })
            const result = await postgresWorkspaceRepository.update(workspaceId, { name: "New Workspace" })
            expect(result?.name).toBe("New Workspace")
            expect(result?.id).toBe(workspaceId)
            expect(result?.createdAt).toEqual(createdAt)
        } finally {
            await db.delete(workspaces).where(eq(workspaces.id, workspaceId))
        }
    })

    it("should not affect other workspaces when updating a workspace", async () => {
        const workspaceId1 = randomUUID()
        const workspaceId2 = randomUUID()
        try {
            await db.insert(workspaces).values([
                {
                    id: workspaceId1,
                    name: "Old Workspace A"
                },
                {
                    id: workspaceId2,
                    name: "Old Workspace B"
                }
            ])
            const updatedWorkspace = await postgresWorkspaceRepository.update(
                workspaceId1,
                { name: "New Workspace A" }
            )
            expect(updatedWorkspace).toBeDefined()
            expect(updatedWorkspace?.id).toBe(workspaceId1)
            expect(updatedWorkspace?.name).toBe("New Workspace A")
            const result = await db.select()
                .from(workspaces)
                .where(eq(workspaces.id, workspaceId2))
            expect(result).toHaveLength(1)
            expect(result[0]?.id).toBe(workspaceId2)
            expect(result[0]?.name).toBe("Old Workspace B")
        } finally {
            await db.delete(workspaces)
                .where(inArray(workspaces.id, [workspaceId1, workspaceId2]))
        }
    })

    it("should return all members with user details", async () => {
        const userId1 = randomUUID()
        const userId2 = randomUUID()
        const workspaceId = randomUUID()
        try {
            await db.insert(users).values([
                {
                    id: userId1,
                    name: "Alice",
                    email: `alice-${userId1}@test.com`,
                    passwordHash: "fake-hash"
                },
                {
                    id: userId2,
                    name: "Bob",
                    email: `bob-${userId2}@test.com`,
                    passwordHash: "fake-hash"
                }
            ])
            await db.insert(workspaces).values({
                id: workspaceId,
                name: "Old Workspace"
            })
            await db.insert(workspaceMembers).values([
                {
                    userId: userId1,
                    workspaceId,
                    role: "owner"
                },
                {
                    userId: userId2,
                    workspaceId,
                    role: "member"
                }
            ])
            const result = await postgresWorkspaceRepository.findMembers(workspaceId)
            expect(result).toHaveLength(2)
            const owner = result.find(member => member.userId === userId1)
            const member = result.find(member => member.userId === userId2)
            expect(owner).toBeDefined()
            expect(owner?.userId).toBe(userId1)
            expect(owner?.name).toBe("Alice")
            expect(owner?.email).toBe(`alice-${userId1}@test.com`)
            expect(owner?.role).toBe("owner")
            expect(member).toBeDefined()
            expect(member?.name).toBe("Bob")
            expect(member?.userId).toBe(userId2)
            expect(member?.email).toBe(`bob-${userId2}@test.com`)
            expect(member?.role).toBe("member")
        } finally {
            await db.delete(workspaces).where(eq(workspaces.id, workspaceId))
            await db.delete(users).where(inArray(users.id, [userId1, userId2]))
        }
    })

    it("should not return members from other workspaces", async () => {
        const userId1 = randomUUID()
        const userId2 = randomUUID()
        const userId3 = randomUUID()
        const workspaceIdA = randomUUID()
        const workspaceIdB = randomUUID()
        try {
            await db.insert(users).values([
                {
                    id: userId1,
                    name: "Alice",
                    email: `alice-${userId1}@test.com`,
                    passwordHash: "fake-hash"
                },
                {
                    id: userId2,
                    name: "Bob",
                    email: `bob-${userId2}@test.com`,
                    passwordHash: "fake-hash"
                }, 
                {
                    id: userId3,
                    name: "Tai",
                    email: `tai-${userId3}@test.com`,
                    passwordHash: "fake-hash"
                }
            ])
            await db.insert(workspaces).values([
                {
                    id: workspaceIdA,
                    name: "Old Workspace"
                }, 
                {
                    id: workspaceIdB,
                    name: "Old Workspace"
                }
            ])
            await db.insert(workspaceMembers).values([
                {
                    userId: userId1,
                    workspaceId: workspaceIdA,
                    role: "owner"
                },
                {
                    userId: userId2,
                    workspaceId: workspaceIdA,
                    role: "member"
                },
                {
                    userId: userId3,
                    workspaceId: workspaceIdB,
                    role: "owner"
                }
            ])
            const result = await postgresWorkspaceRepository.findMembers(workspaceIdA)
            expect(result).toHaveLength(2)
            expect(result.some(member => member.userId === userId1)).toBe(true)
            expect(result.some(member => member.userId === userId2)).toBe(true)
            expect(result.some(member => member.userId === userId3)).toBe(false)
        } finally {
            await db.delete(workspaces).where(inArray(workspaces.id, [workspaceIdA, workspaceIdB]))
            await db.delete(users).where(inArray(users.id, [userId1, userId2, userId3]))
        }
    })

    it("should return an empty array when workspace has no members", async () => {
        const workspaceId = randomUUID()
        try {
            await db.insert(workspaces).values({
                id: workspaceId,
                name: "Old Workspace"
            })
            const result = await postgresWorkspaceRepository.findMembers(workspaceId)
            expect(result).toEqual([])
        } finally {
            await db.delete(workspaces).where(eq(workspaces.id, workspaceId))
        }
    })

    it("should not expose passwordHash in member details", async () => {
        const userId = randomUUID()
        const workspaceId = randomUUID()

        try {
            await db.insert(users).values({
                id: userId,
                name: "Alice",
                email: `alice-${userId}@test.com`,
                passwordHash: "fake-hash"
            })
            await db.insert(workspaces).values({
                id: workspaceId,
                name: "Old Workspace"
            })
            await db.insert(workspaceMembers).values({
                userId: userId,
                workspaceId: workspaceId,
                role: "owner"
            })
            const result = await postgresWorkspaceRepository.findMembers(workspaceId)
            expect(result).toHaveLength(1)
            expect(result[0]).not.toHaveProperty("passwordHash")
        } finally {
            await db.delete(users).where(eq(users.id, userId))
            await db.delete(workspaces).where(eq(workspaces.id, workspaceId))
        }
    })

    it("should return membership createdAt instead of user createdAt", async () => {
        const userId = randomUUID()
        const workspaceId = randomUUID()
        const userCreatedAt = new Date("2026-01-01T00:00:00.000Z")
        const membershipCreatedAt = new Date("2026-06-01T00:00:00.000Z")

        try {
            await db.insert(users).values({
                id: userId,
                name: "Alice",
                email: `alice-${userId}@test.com`,
                passwordHash: "fake-hash",
                createdAt: userCreatedAt
            })
            await db.insert(workspaces).values({
                id: workspaceId,
                name: "Old Workspace"
            })
            await db.insert(workspaceMembers).values({
                userId: userId,
                workspaceId: workspaceId,
                role: "owner",
                createdAt: membershipCreatedAt
            })
            const result = await postgresWorkspaceRepository.findMembers(workspaceId)
            expect(result).toHaveLength(1)
            expect(result[0].createdAt).toEqual(membershipCreatedAt)
            expect(result[0].createdAt).not.toEqual(userCreatedAt)
        } finally {
            await db.delete(users).where(eq(users.id, userId))
            await db.delete(workspaces).where(eq(workspaces.id, workspaceId))
        }
    })

    it.each(["admin", "member"] as const)(
        "should successfully add workspace member with role %s",
        async (role) => {
            const userId = randomUUID()
            const workspaceId = randomUUID()

            try {
                await db.insert(users).values({
                    id: userId,
                    name: "Alice",
                    email: `alice-${userId}@test.com`,
                    passwordHash: "fake-hash"
                })
                await db.insert(workspaces).values({
                    id: workspaceId,
                    name: "Old Workspace"
                })
                const input: AddWorkspaceMemberInput = {
                    userId,
                    role
                }
                const result = await postgresWorkspaceRepository.addMember(workspaceId, input)
                expect(result.userId).toBe(userId)
                expect(result.workspaceId).toBe(workspaceId)
                expect(result.role).toBe(role)
                expect(result.createdAt).toBeInstanceOf(Date)
                const membership = await postgresWorkspaceRepository.findMembership(userId, workspaceId)
                expect(membership).toEqual(result)
            } finally {
                await db.delete(users).where(eq(users.id, userId))
                await db.delete(workspaces).where(eq(workspaces.id, workspaceId))
            }
        }
    )

    it("should reject duplicate workspace membership", async () => {
        const userId = randomUUID()
        const workspaceId = randomUUID()

        try {
            await db.insert(users).values({
                id: userId,
                name: "Alice",
                email: `alice-${userId}@test.com`,
                passwordHash: "fake-hash"
            })
            await db.insert(workspaces).values({
                id: workspaceId,
                name: "Old Workspace"
            })
            const input: AddWorkspaceMemberInput = {
                userId,
                role: "member"
            }
            await postgresWorkspaceRepository.addMember(workspaceId, input)
            await expect(postgresWorkspaceRepository.addMember(workspaceId, input)).rejects.toMatchObject({
                cause: {
                    code: "23505"
                }
            })
            const result = await postgresWorkspaceRepository.findMembers(workspaceId)
            expect(result[0]?.userId).toBe(userId)
            expect(result[0]?.role).toBe("member")
        } finally {
            await db.delete(users).where(eq(users.id, userId))
            await db.delete(workspaces).where(eq(workspaces.id, workspaceId))
        }
    })

    it("should reject adding a non-existent user to workspace", async () => {
        const userId = randomUUID()
        const workspaceId = randomUUID()
        
        try {
            await db.insert(workspaces).values({
                id: workspaceId,
                name: "Old Workspace"
            })
            const input: AddWorkspaceMemberInput = {
                userId,
                role: "member"
            }
            await expect(postgresWorkspaceRepository.addMember(workspaceId, input)).rejects.toMatchObject({
                cause: {
                    code: "23503"
                }
            })
            const result = await postgresWorkspaceRepository.findMembers(workspaceId)
            expect(result).toEqual([])
        } finally {
            await db.delete(workspaces).where(eq(workspaces.id, workspaceId))
        }
    })

    it("should reject adding member to a non-existent workspace", async () => {
        const userId = randomUUID()
        const workspaceId = randomUUID()

        try {
            await db.insert(users).values({
                id: userId,
                name: "Alice",
                email: `alice-${userId}@test.com`,
                passwordHash: "fake-hash"
            })
            const input: AddWorkspaceMemberInput = {
                userId,
                role: "member"
            }
            await expect(postgresWorkspaceRepository.addMember(workspaceId, input)).rejects.toMatchObject({
                cause: {
                    code: "23503"
                }
            })
            const result = await postgresWorkspaceRepository.findMembership(userId, workspaceId)
            expect(result).toBeUndefined()
        } finally {
            await db.delete(users).where(eq(users.id, userId))
        }
    })
})