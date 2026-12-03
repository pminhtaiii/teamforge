import { describe, it, expect, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, client } from "../../../src/db/client.js";
import { users } from "../../../src/db/schema.js";
import {
    findUserById,
    findUserByEmail,
    insertUser
} from "../../../src/modules/users/user.repository.js";
import type { CreateUserInput } from "../../../src/modules/users/user.types.js";
import {
    makeDbUser,
    cleanupDbFixtures
} from "../../helpers/db.fixtures.js";

describe("User Repository", () => {
    afterAll(async () => {
        await client.end()
    })

    describe("insertUser", () => {
        it("should insert a user into PostgreSQL", async () => {
            const input: CreateUserInput = {
                name: "Test user",
                email: `test-${randomUUID()}@example.com`,
                passwordHash: "fake-password-hash"
            }

            try {
                const user = await insertUser(input)

                expect(user.id).toEqual(expect.any(String))
                expect(user.createdAt).toBeInstanceOf(Date)
                expect(user.name).toBe(input.name)
                expect(user.email).toBe(input.email)
                expect(user.passwordHash).toBe(input.passwordHash)
            } finally {
                await db.delete(users).where(eq(users.email, input.email))
            }
        })

        it("should reject duplicate email", async () => {
            const input: CreateUserInput = {
                name: "Test user",
                email: `test-${randomUUID()}@example.com`,
                passwordHash: "fake-password-hash"
            }

            try {
                await insertUser(input)

                await expect(insertUser(input)).rejects.toMatchObject({
                    cause: { code: "23505" }
                })
            } finally {
                await db.delete(users).where(eq(users.email, input.email))
            }
        })
    })

    describe("findUserById", () => {
        it("should return a user when ID exists", async () => {
            const userId = randomUUID()

            try {
                const [user] = await db.insert(users)
                    .values(makeDbUser(userId))
                    .returning()

                expect(user).toBeDefined()

                const result = await findUserById(userId)

                expect(result).toEqual(user)
            } finally {
                await cleanupDbFixtures({ userIds: [userId] })
            }
        })

        it("should return undefined when ID does not exist", async () => {
            const userId = randomUUID()
            const result = await findUserById(userId)

            expect(result).toBeUndefined()
        })
    })

    describe("findUserByEmail", () => {
        it("should return a user when email exists", async () => {
            const userId = randomUUID()
            const email = `test-${userId}@example.com`

            try {
                const [user] = await db.insert(users)
                    .values(makeDbUser(userId, "Test user", email))
                    .returning()

                expect(user).toBeDefined()

                const result = await findUserByEmail(email)

                expect(result).toEqual(user)
            } finally {
                await cleanupDbFixtures({ userIds: [userId] })
            }
        })

        it("should return undefined when email does not exist", async () => {
            const email = `test-${randomUUID()}@example.com`
            const result = await findUserByEmail(email)

            expect(result).toBeUndefined()
        })
    })
})
