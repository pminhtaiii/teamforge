import { describe, it, expect, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, client } from "../../../src/db/client.js";
import { users, workspaces, workspaceMembers } from "../../../src/db/schema.js";
import { postgresWorkspaceRepository } from "../../../src/modules/workspaces/workspace.postgres.repository.js";
import type { AddWorkspaceMemberInput } from "../../../src/modules/workspaces/workspace.types.js";
import {
    makeDbUser,
    makeDbWorkspace,
    makeDbMembership,
    cleanupDbFixtures
} from "../../helpers/db.fixtures.js";
import { isUniqueConstraintViolation } from "../../../src/utils/db-error.js"

afterAll(async () => {
    await client.end()
})

describe("Workspace Repository Integration", () => {
    describe("findById", () => {
        it("should find an existing workspace by ID", async () => {
            const workspaceId = randomUUID()
            const name = "Test Workspace"

            try {
                await db.insert(workspaces).values(makeDbWorkspace(workspaceId, name))
                const result = await postgresWorkspaceRepository.findById(workspaceId)
                expect(result).not.toBeUndefined()
                expect(result?.id).toBe(workspaceId)
                expect(result?.name).toBe(name)
                expect(result?.createdAt).toBeInstanceOf(Date)
            } finally {
                await cleanupDbFixtures({ workspaceIds: [workspaceId] })
            }
        })

        it("should return undefined when workspace does not exist", async () => {
            const workspaceId = randomUUID()
            const result = await postgresWorkspaceRepository.findById(workspaceId)
            expect(result).toBeUndefined()
        })
    })

    describe("findAllByUserId", () => {
        it("should return workspaces with roles for a user", async () => {
            const userId = randomUUID()
            const workspaceId1 = randomUUID()
            const workspaceId2 = randomUUID()
            const workspaceId3 = randomUUID()
            try {
                await db.insert(users).values(makeDbUser(userId))
                await db.insert(workspaces).values([
                    makeDbWorkspace(workspaceId1, "Backend"),
                    makeDbWorkspace(workspaceId2, "Frontend"),
                    makeDbWorkspace(workspaceId3, "Personal")
                ])
                await db.insert(workspaceMembers).values([
                    makeDbMembership(userId, workspaceId1, "owner"),
                    makeDbMembership(userId, workspaceId2, "member")
                ])
                const result = await postgresWorkspaceRepository.findAllByUserId(userId)
                expect(result).toHaveLength(2)
                const workspace1 = result.find(workspace => workspace.id === workspaceId1)
                expect(workspace1?.role).toBe("owner")
                const workspace2 = result.find(workspace => workspace.id === workspaceId2)
                expect(workspace2?.role).toBe("member")
                expect(result.some(workspace => workspace.id === workspaceId3)).toBe(false)
            } finally {
                await cleanupDbFixtures({ workspaceIds: [workspaceId1, workspaceId2, workspaceId3], userIds: [userId] })
            }
        })

        it("should return an empty array when user has no workspaces", async () => {
            const userId = randomUUID()
            try {
                await db.insert(users).values(makeDbUser(userId))
                const result = await postgresWorkspaceRepository.findAllByUserId(userId)
                expect(result).toEqual([])
            } finally {
                await cleanupDbFixtures({ userIds: [userId] })
            }
        })
    })

    describe("findMembership", () => {
        it("should find an existing membership", async () => {
            const userId = randomUUID()
            const workspaceId = randomUUID()
            try {
                await db.insert(users).values(makeDbUser(userId))
                await db.insert(workspaces).values([makeDbWorkspace(workspaceId, "Backend")])
                await db.insert(workspaceMembers).values([makeDbMembership(userId, workspaceId, "owner")])
                const result = await postgresWorkspaceRepository.findMembership(userId, workspaceId)
                expect(result).not.toBeUndefined()
                expect(result?.userId).toBe(userId)
                expect(result?.workspaceId).toBe(workspaceId)
                expect(result?.role).toBe("owner")
                expect(result?.createdAt).toBeInstanceOf(Date)
            } finally {
                await cleanupDbFixtures({ workspaceIds: [workspaceId], userIds: [userId] })
            }
        })

        it("should return undefined when membership does not exist", async () => {
            const userId = randomUUID()
            const workspaceId = randomUUID()
            try {
                await db.insert(users).values(makeDbUser(userId))
                await db.insert(workspaces).values([makeDbWorkspace(workspaceId, "Backend")])
                const result = await postgresWorkspaceRepository.findMembership(userId, workspaceId)
                expect(result).toBeUndefined()
            } finally {
                await cleanupDbFixtures({ workspaceIds: [workspaceId], userIds: [userId] })
            }
        })
    })

    describe("foreign key constraints", () => {
        it("should reject membership when user does not exist", async () => {
            const userId = randomUUID()
            const workspaceId = randomUUID()
            try {
                await db.insert(workspaces).values(makeDbWorkspace(workspaceId, "Backend"))
                await expect(
                    db.insert(workspaceMembers).values(makeDbMembership(userId, workspaceId, "member"))
                ).rejects.toMatchObject({
                    cause: {
                        code: "23503"
                    }
                })
            } finally {
                await cleanupDbFixtures({ workspaceIds: [workspaceId] })
            }
        })

        it("should reject membership when user does not exist", async () => {
            const userId = randomUUID()
            const workspaceId = randomUUID()
            try {
                await db.insert(workspaces).values([makeDbWorkspace(workspaceId, "Backend")])
                await expect(
                    db.insert(workspaceMembers).values(makeDbMembership(userId, workspaceId, "member"))
                ).rejects.toMatchObject({
                    cause: {
                        code: "23503"
                    }
                })
            } finally {
                await cleanupDbFixtures({ workspaceIds: [workspaceId] })
            }
        })

        it("should reject membership when workspace does not exist", async () => {
            const userId = randomUUID()
            const workspaceId = randomUUID()
            try {
                await db.insert(users).values(makeDbUser(userId))
                await expect(
                    db.insert(workspaceMembers).values(makeDbMembership(userId, workspaceId, "member"))
                ).rejects.toMatchObject({
                    cause: {
                        code: "23503"
                    }
                })
            } finally {
                await cleanupDbFixtures({ userIds: [userId] })
            }
        })
    })

    describe("cascade delete", () => {
        it("should cascade delete memberships when workspace is deleted", async () => {
            const userId = randomUUID()
            const workspaceId = randomUUID()
            try {
                await db.insert(users).values(makeDbUser(userId))
                await db.insert(workspaces).values(makeDbWorkspace(workspaceId, "Backend"))
                await db.insert(workspaceMembers).values(makeDbMembership(userId, workspaceId, "owner"))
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
                await cleanupDbFixtures({ workspaceIds: [workspaceId], userIds: [userId] })
            }
        })

        it("should cascade delete memberships when user is deleted", async () => {
            const userId = randomUUID()
            const workspaceId = randomUUID()
            try {
                await db.insert(users).values(makeDbUser(userId))
                await db.insert(workspaces).values(makeDbWorkspace(workspaceId, "Backend"))
                await db.insert(workspaceMembers).values(makeDbMembership(userId, workspaceId, "owner"))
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
                await cleanupDbFixtures({ workspaceIds: [workspaceId], userIds: [userId] })
            }
        })
    })

    describe("createWithOwner", () => {
        it("should create workspace with owner successfully", async () => {
            const userId = randomUUID()
            const workspaceName = `Backend-${randomUUID()}`
            try {
                await db.insert(users).values(makeDbUser(userId))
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
                await cleanupDbFixtures({ workspaceNames: [workspaceName], userIds: [userId] })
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
                await cleanupDbFixtures({ workspaceNames: [workspaceName] })
            }
        })
    })

    describe("update", () => {
        it("should update an existing workspace", async () => {
            const workspaceId = randomUUID()
            try {
                await db.insert(workspaces).values(makeDbWorkspace(workspaceId, "Old Workspace"))
                const result = await postgresWorkspaceRepository.update(workspaceId, { name: "New Workspace" })
                expect(result).not.toBeUndefined()
                expect(result?.id).toBe(workspaceId)
                expect(result?.name).toBe("New Workspace")
                const response = await db.select().from(workspaces).where(eq(workspaces.id, workspaceId))
                expect(response).toHaveLength(1)
                expect(response[0]?.name).toBe("New Workspace")
            } finally {
                await cleanupDbFixtures({ workspaceIds: [workspaceId] })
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
                await db.insert(workspaces).values(makeDbWorkspace(workspaceId, "Old Workspace", createdAt))
                const result = await postgresWorkspaceRepository.update(workspaceId, { name: "New Workspace" })
                expect(result?.name).toBe("New Workspace")
                expect(result?.id).toBe(workspaceId)
                expect(result?.createdAt).toEqual(createdAt)
            } finally {
                await cleanupDbFixtures({ workspaceIds: [workspaceId] })
            }
        })

        it("should not affect other workspaces when updating a workspace", async () => {
            const workspaceId1 = randomUUID()
            const workspaceId2 = randomUUID()
            try {
                await db.insert(workspaces).values([
                    makeDbWorkspace(workspaceId1, "Old Workspace A"),
                    makeDbWorkspace(workspaceId2, "Old Workspace B")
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
                await cleanupDbFixtures({ workspaceIds: [workspaceId1, workspaceId2] })
            }
        })
    })

    describe("findMembers", () => {
        it("should return all members with user details", async () => {
            const userId1 = randomUUID()
            const userId2 = randomUUID()
            const workspaceId = randomUUID()
            try {
                await db.insert(users).values([
                    makeDbUser(userId1, "Alice", `alice-${userId1}@test.com`, "fake-hash"),
                    makeDbUser(userId2, "Bob", `bob-${userId2}@test.com`, "fake-hash")
                ])
                await db.insert(workspaces).values(makeDbWorkspace(workspaceId, "Old Workspace"))
                await db.insert(workspaceMembers).values([
                    makeDbMembership(userId1, workspaceId, "owner"),
                    makeDbMembership(userId2, workspaceId, "member")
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
                await cleanupDbFixtures({ workspaceIds: [workspaceId], userIds: [userId1, userId2] })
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
                    makeDbUser(userId1, "Alice", `alice-${userId1}@test.com`, "fake-hash"),
                    makeDbUser(userId2, "Bob", `bob-${userId2}@test.com`, "fake-hash"),
                    makeDbUser(userId3, "Tai", `tai-${userId3}@test.com`, "fake-hash")
                ])
                await db.insert(workspaces).values([
                    makeDbWorkspace(workspaceIdA, "Old Workspace"),
                    makeDbWorkspace(workspaceIdB, "Old Workspace")
                ])
                await db.insert(workspaceMembers).values([
                    makeDbMembership(userId1, workspaceIdA, "owner"),
                    makeDbMembership(userId2, workspaceIdA, "member"),
                    makeDbMembership(userId3, workspaceIdB, "owner")
                ])
                const result = await postgresWorkspaceRepository.findMembers(workspaceIdA)
                expect(result).toHaveLength(2)
                expect(result.some(member => member.userId === userId1)).toBe(true)
                expect(result.some(member => member.userId === userId2)).toBe(true)
                expect(result.some(member => member.userId === userId3)).toBe(false)
            } finally {
                await cleanupDbFixtures({ workspaceIds: [workspaceIdA, workspaceIdB], userIds: [userId1, userId2, userId3] })
            }
        })

        it("should return an empty array when workspace has no members", async () => {
            const workspaceId = randomUUID()
            try {
                await db.insert(workspaces).values(makeDbWorkspace(workspaceId, "Old Workspace"))
                const result = await postgresWorkspaceRepository.findMembers(workspaceId)
                expect(result).toEqual([])
            } finally {
                await cleanupDbFixtures({ workspaceIds: [workspaceId] })
            }
        })

        it("should not expose passwordHash in member details", async () => {
            const userId = randomUUID()
            const workspaceId = randomUUID()

            try {
                await db.insert(users).values(makeDbUser(userId, "Alice", `alice-${userId}@test.com`, "fake-hash"))
                await db.insert(workspaces).values(makeDbWorkspace(workspaceId, "Old Workspace"))
                await db.insert(workspaceMembers).values(makeDbMembership(userId, workspaceId, "owner"))
                const result = await postgresWorkspaceRepository.findMembers(workspaceId)
                expect(result).toHaveLength(1)
                expect(result[0]).not.toHaveProperty("passwordHash")
            } finally {
                await cleanupDbFixtures({ workspaceIds: [workspaceId], userIds: [userId] })
            }
        })

        it("should return membership createdAt instead of user createdAt", async () => {
            const userId = randomUUID()
            const workspaceId = randomUUID()
            const userCreatedAt = new Date("2026-01-01T00:00:00.000Z")
            const membershipCreatedAt = new Date("2026-06-01T00:00:00.000Z")

            try {
                await db.insert(users).values(makeDbUser(userId, "Alice", `alice-${userId}@test.com`, "fake-hash", userCreatedAt))
                await db.insert(workspaces).values(makeDbWorkspace(workspaceId, "Old Workspace"))
                await db.insert(workspaceMembers).values(makeDbMembership(userId, workspaceId, "owner", membershipCreatedAt))
                const result = await postgresWorkspaceRepository.findMembers(workspaceId)
                expect(result).toHaveLength(1)
                expect(result[0].createdAt).toEqual(membershipCreatedAt)
                expect(result[0].createdAt).not.toEqual(userCreatedAt)
            } finally {
                await cleanupDbFixtures({ workspaceIds: [workspaceId], userIds: [userId] })
            }
        })
    })

    describe("addMember", () => {
        it.each(["admin", "member"] as const)(
            "should successfully add workspace member with role %s",
            async (role) => {
                const userId = randomUUID()
                const workspaceId = randomUUID()

                try {
                    await db.insert(users).values(makeDbUser(userId, "Alice", `alice-${userId}@test.com`, "fake-hash"))
                    await db.insert(workspaces).values(makeDbWorkspace(workspaceId, "Old Workspace"))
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
                    await cleanupDbFixtures({ workspaceIds: [workspaceId], userIds: [userId] })
                }
            }
        )

        it("should reject duplicate workspace membership", async () => {
            const userId = randomUUID()
            const workspaceId = randomUUID()

            try {
                await db.insert(users).values(makeDbUser(userId, "Alice", `alice-${userId}@test.com`, "fake-hash"))
                await db.insert(workspaces).values(makeDbWorkspace(workspaceId, "Old Workspace"))
                const input: AddWorkspaceMemberInput = {
                    userId,
                    role: "member"
                }
                await postgresWorkspaceRepository.addMember(workspaceId, input)
                await expect(postgresWorkspaceRepository.addMember(workspaceId, input)).rejects.toMatchObject({
                    cause: {
                        code: "23505",
                        constraint_name: "workspace_members_user_id_workspace_id_pk"
                    }
                })
                const result = await postgresWorkspaceRepository.findMembers(workspaceId)
                expect(result).toHaveLength(1)
                expect(result[0]?.userId).toBe(userId)
                expect(result[0]?.role).toBe("member")
            } finally {
                await cleanupDbFixtures({ workspaceIds: [workspaceId], userIds: [userId] })
            }
        })

        it("should allow only one concurrent insert for the same workspace membership", async () => {
            const userId = randomUUID()
            const workspaceId = randomUUID()

            try {
                await db.insert(users).values(makeDbUser(userId))
                await db.insert(workspaces).values(makeDbWorkspace(workspaceId))
                const input: AddWorkspaceMemberInput = {
                    userId,
                    role: "member"
                }
                const results = await Promise.allSettled([
                    postgresWorkspaceRepository.addMember(workspaceId, input),
                    postgresWorkspaceRepository.addMember(workspaceId, input)
                ])
                const fulfilled = results.filter(result => result.status === "fulfilled")
                const rejected = results.filter(result => result.status === "rejected")
                
                expect(fulfilled).toHaveLength(1)
                expect(rejected).toHaveLength(1)

                const successfulResult = fulfilled[0]
                const failedResult = rejected[0]

                expect(successfulResult?.value).toMatchObject({
                    userId,
                    workspaceId,
                    role: "member"
                })
                expect(isUniqueConstraintViolation(failedResult?.reason, "workspace_members_user_id_workspace_id_pk")).toBe(true)

                const members = await postgresWorkspaceRepository.findMembers(workspaceId)

                expect(members).toHaveLength(1)
                expect(members[0]).toMatchObject({
                    userId,
                    role: "member"
                })
            } finally {
                await cleanupDbFixtures({
                    workspaceIds: [workspaceId],
                    userIds: [userId]
                })
            }
        })

        it("should reject adding a non-existent user to workspace", async () => {
            const userId = randomUUID()
            const workspaceId = randomUUID()

            try {
                await db.insert(workspaces).values(makeDbWorkspace(workspaceId, "Old Workspace"))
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
                await cleanupDbFixtures({ workspaceIds: [workspaceId] })
            }
        })

        it("should reject adding member to a non-existent workspace", async () => {
            const userId = randomUUID()
            const workspaceId = randomUUID()

            try {
                await db.insert(users).values(makeDbUser(userId, "Alice", `alice-${userId}@test.com`, "fake-hash"))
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
                await cleanupDbFixtures({ userIds: [userId] })
            }
        })
    })

    describe("removeMember", () => {
        it("should remove an existing workspace membership", async () => {
            const userId = randomUUID()
            const workspaceId = randomUUID()
            
            try {
                await db.insert(users).values(makeDbUser(userId))
                await db.insert(workspaces).values(makeDbWorkspace(workspaceId))
                await db.insert(workspaceMembers).values(makeDbMembership(userId, workspaceId, "member"))
                const result = await postgresWorkspaceRepository.removeMember(workspaceId, userId)
                expect(result).toBe(true)
                const membership = await postgresWorkspaceRepository.findMembership(userId, workspaceId)
                expect(membership).toBeUndefined()
            } finally {
                await cleanupDbFixtures({
                    workspaceIds: [workspaceId],
                    userIds: [userId]
                })
            }
        })

        it("should return false when workspace membership does not exist", async () => {
            const userId = randomUUID()
            const workspaceId = randomUUID()

            try {
                await db.insert(users).values(makeDbUser(userId))
                await db.insert(workspaces).values(makeDbWorkspace(workspaceId))
                await expect(postgresWorkspaceRepository.removeMember(workspaceId, userId)).resolves.toBe(false)
            } finally {
                await cleanupDbFixtures({
                    workspaceIds: [workspaceId],
                    userIds: [userId]
                })
            }
        })

        it("should return false when removing the same membership twice", async () => {
            const userId = randomUUID()
            const workspaceId = randomUUID()

            try {
                await db.insert(users).values(makeDbUser(userId))
                await db.insert(workspaces).values(makeDbWorkspace(workspaceId))
                await db.insert(workspaceMembers).values(makeDbMembership(userId, workspaceId, "member"))
                const result1 = await postgresWorkspaceRepository.removeMember(workspaceId, userId)
                expect(result1).toBe(true)
                const result2 = await postgresWorkspaceRepository.removeMember(workspaceId, userId)
                expect(result2).toBe(false)
            } finally {
                await cleanupDbFixtures({
                    workspaceIds: [workspaceId],
                    userIds: [userId]
                })
            }
        })

        it("should preserve memberships in other workspaces when removing a member", async () => {
            const userId = randomUUID()
            const workspaceId = randomUUID()
            const secondWorkspaceId = randomUUID()

            try {
                await db.insert(users).values(makeDbUser(userId))
                await db.insert(workspaces).values([
                    makeDbWorkspace(workspaceId),
                    makeDbWorkspace(secondWorkspaceId)
                ])
                await db.insert(workspaceMembers).values([
                    makeDbMembership(userId, workspaceId, "member"),
                    makeDbMembership(userId, secondWorkspaceId, "admin")
                ])
                const result = await postgresWorkspaceRepository.removeMember(workspaceId, userId)
                expect(result).toBe(true)
                await expect(postgresWorkspaceRepository.findMembership(userId, workspaceId)).resolves.toBeUndefined()
                await expect(postgresWorkspaceRepository.findMembership(userId, secondWorkspaceId)).resolves.toMatchObject({
                    userId,
                    workspaceId: secondWorkspaceId,
                    role: "admin"
                })
            } finally {
                await cleanupDbFixtures({
                    workspaceIds: [workspaceId, secondWorkspaceId],
                    userIds: [userId]
                })
            }
        })

        it("should preserve the user when removing a workspace membership", async () => {
            const userId = randomUUID()
            const workspaceId = randomUUID()

            try {
                await db.insert(users).values(makeDbUser(userId))
                await db.insert(workspaces).values(makeDbWorkspace(workspaceId))
                await db.insert(workspaceMembers).values(makeDbMembership(userId, workspaceId, "member"))
                const result = await postgresWorkspaceRepository.removeMember(workspaceId, userId)
                expect(result).toBe(true)
                const resultUsers = await db.select().from(users).where(eq(users.id, userId))
                expect(resultUsers).toHaveLength(1)
                expect(resultUsers[0]?.id).toBe(userId)
            } finally {
                await cleanupDbFixtures({
                    workspaceIds: [workspaceId],
                    userIds: [userId]
                })
            }
        })

        it("should allow only one concurrent removal of the same workspace membership", async () => {
            const userId = randomUUID()
            const workspaceId = randomUUID()

            try {
                await db.insert(users).values(makeDbUser(userId))
                await db.insert(workspaces).values(makeDbWorkspace(workspaceId))
                await db.insert(workspaceMembers).values(makeDbMembership(userId, workspaceId, "member"))
                const results = await Promise.all([
                    postgresWorkspaceRepository.removeMember(workspaceId, userId),
                    postgresWorkspaceRepository.removeMember(workspaceId, userId)
                ])
                const successful = results.filter(result => result === true)
                const failed = results.filter(result => result === false)
                expect(successful).toHaveLength(1)
                expect(failed).toHaveLength(1)
            }
        })
    })
})
