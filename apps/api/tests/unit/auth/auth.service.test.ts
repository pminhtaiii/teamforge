import { describe, it, expect, vi, beforeEach, afterEach, type Mocked } from "vitest";
import { createAuthService } from "../../../src/modules/auth/auth.service.factory.js";
import type { UserRepository } from "../../../src/modules/users/user.repository.interface.js";
import { hashPassword, verifyPassword } from "../../../src/utils/password.js";
import { verifyAccessToken } from "../../../src/utils/jwt.js";

import { TEST_USER_ID } from "../../helpers/test.constants.js";
import { makeUser } from "../../helpers/user.fixtures.js";
import { createMockUserRepository } from "../../helpers/repository.mocks.js";

describe("Auth Service", () => {
    let repo: Mocked<UserRepository>
    let authService: ReturnType<typeof createAuthService>

    const userId = TEST_USER_ID
    const name = "Test User"
    const email = "test@example.com"
    const password = "testing123"
    const unnormalizedEmail = "  TEST@Example.COM  "

    beforeEach(() => {
        repo = createMockUserRepository()
        authService = createAuthService(repo)
        vi.stubEnv("JWT_SECRET", "test-secret-key-for-unit-testing-only")
    })

    afterEach(() => {
        vi.unstubAllEnvs()
    })

    describe("register", () => {
        it("should register a user successfully", async () => {
            const input = { name, email, password }
            const mockUser = makeUser(userId, name, email)
            repo.findByEmail.mockResolvedValueOnce(undefined)
            repo.insert.mockResolvedValueOnce(mockUser)

            const result = await authService.register(input)

            expect(result).toMatchObject({
                id: mockUser.id,
                name: mockUser.name,
                email: mockUser.email,
                createdAt: mockUser.createdAt
            })

            expect(result).not.toHaveProperty("passwordHash")
        })

        it("should normalize email before registering", async () => {
            const input = { name, email: unnormalizedEmail, password }
            const mockUser = makeUser(userId, name, email)
            repo.findByEmail.mockResolvedValueOnce(undefined)
            repo.insert.mockResolvedValueOnce(mockUser)

            await authService.register(input)

            expect(repo.findByEmail).toHaveBeenCalledWith(email)
            expect(repo.insert).toHaveBeenCalledWith(
                expect.objectContaining({ email })
            )
        })

        it("should hash password before inserting user", async () => {
            const input = { name, email, password }
            const mockUser = makeUser(userId, name, email)
            repo.findByEmail.mockResolvedValueOnce(undefined)
            repo.insert.mockResolvedValueOnce(mockUser)

            await authService.register(input)

            expect(repo.insert).toHaveBeenCalledTimes(1)
            const insertedInput = repo.insert.mock.calls[0][0]
            expect(insertedInput.passwordHash).not.toBe(input.password)
            expect(await verifyPassword(input.password, insertedInput.passwordHash)).toBe(true)
        })

        it("should reject registration when email already exists", async () => {
            const input = { name, email, password }
            const mockUser = makeUser(userId, name, email)
            repo.findByEmail.mockResolvedValueOnce(mockUser)

            await expect(authService.register(input)).rejects.toMatchObject({
                message: "Email already exists",
                statusCode: 409
            })

            expect(repo.insert).not.toHaveBeenCalled()
        })

        it("should handle duplicate email race condition", async () => {
            const input = { name, email, password }
            const dbError = {
                cause: {
                    code: "23505",
                    constraint_name: "users_email_unique"
                }
            }
            repo.findByEmail.mockResolvedValueOnce(undefined)
            repo.insert.mockRejectedValueOnce(dbError)

            await expect(authService.register(input)).rejects.toMatchObject({
                message: "Email already exists",
                statusCode: 409
            })

            expect(repo.insert).toHaveBeenCalledTimes(1)
        })

        it("should propagate unexpected database errors", async () => {
            const input = { name, email, password }
            const dbError = new Error("Database connection failed")
            repo.findByEmail.mockResolvedValueOnce(undefined)
            repo.insert.mockRejectedValueOnce(dbError)

            await expect(authService.register(input)).rejects.toBe(dbError)
            expect(repo.insert).toHaveBeenCalledTimes(1)
        })
    })

    describe("login", () => {
        it("should login successfully with valid credentials", async () => {
            const input = { email, password }
            const mockUser = makeUser(userId, name, email, await hashPassword(input.password))
            repo.findByEmail.mockResolvedValueOnce(mockUser)

            const result = await authService.login(input)

            expect(result.user).toMatchObject({
                id: mockUser.id,
                name: mockUser.name,
                email: mockUser.email,
                createdAt: mockUser.createdAt
            })

            expect(result.user).not.toHaveProperty("passwordHash")
            expect(typeof result.accessToken).toBe("string")
        })

        it("should normalize email before logging in", async () => {
            const input = { email: unnormalizedEmail, password }
            const mockUser = makeUser(userId, name, email, await hashPassword(input.password))
            repo.findByEmail.mockResolvedValueOnce(mockUser)

            await authService.login(input)

            expect(repo.findByEmail).toHaveBeenCalledWith(email)
        })

        it("should reject login when email does not exist", async () => {
            const input = { email, password }
            repo.findByEmail.mockResolvedValueOnce(undefined)

            await expect(authService.login(input)).rejects.toMatchObject({
                message: "Invalid email or password",
                statusCode: 401
            })
        })

        it("should reject login when password is incorrect", async () => {
            const input = { email, password: "wrongPassword" }
            const mockUser = makeUser(userId, name, email, await hashPassword(password))
            repo.findByEmail.mockResolvedValueOnce(mockUser)

            await expect(authService.login(input)).rejects.toMatchObject({
                message: "Invalid email or password",
                statusCode: 401
            })
        })

        it("should return an access token containing the correct user ID", async () => {
            const input = { email, password }
            const mockUser = makeUser(userId, name, email, await hashPassword(input.password))
            repo.findByEmail.mockResolvedValueOnce(mockUser)

            const result = await authService.login(input)

            expect(verifyAccessToken(result.accessToken)).toBe(mockUser.id)
        })

        it("should propagate unexpected database errors during login", async () => {
            const input = { email, password }
            const dbError = new Error("Database connection failed")
            repo.findByEmail.mockRejectedValueOnce(dbError)

            await expect(authService.login(input)).rejects.toBe(dbError)
            expect(repo.findByEmail).toHaveBeenCalledTimes(1)
        })
    })

    describe("getCurrentUser", () => {
        it("should return public user when user exists", async () => {
            const mockUser = makeUser(userId, name, email, "fake-password-hash")
            repo.findById.mockResolvedValueOnce(mockUser)

            const result = await authService.getCurrentUser(mockUser.id)

            expect(result).toMatchObject({
                id: mockUser.id,
                name: mockUser.name,
                email: mockUser.email,
                createdAt: mockUser.createdAt
            })

            expect(result).not.toHaveProperty("passwordHash")
            expect(repo.findById).toHaveBeenCalledWith(mockUser.id)
        })

        it("should reject when current user does not exist", async () => {
            repo.findById.mockResolvedValueOnce(undefined)

            await expect(authService.getCurrentUser(userId)).rejects.toMatchObject({
                message: "User no longer exists",
                statusCode: 401
            })

            expect(repo.findById).toHaveBeenCalledWith(userId)
            expect(repo.findById).toHaveBeenCalledOnce()
        })

        it("should propagate unexpected database errors", async () => {
            const dbError = new Error("Database connection failed")
            repo.findById.mockRejectedValueOnce(dbError)

            await expect(authService.getCurrentUser(userId)).rejects.toBe(dbError)
            expect(repo.findById).toHaveBeenCalledWith(userId)
            expect(repo.findById).toHaveBeenCalledOnce()
        })
    })
})
