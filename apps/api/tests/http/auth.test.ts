import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";
import { postgresUserRepository } from "../../src/modules/users/user.postgres.repository.js";
import { hashPassword } from "../../src/utils/password.js";
import { generateAccessToken, verifyAccessToken } from "../../src/utils/jwt.js";
import jwt from "jsonwebtoken";

import { TEST_USER_ID } from "../helpers/test.constants.js";
import { makeUser } from "../helpers/user.fixtures.js";
import { authedRequest } from "../helpers/http.helpers.js";

vi.mock("../../src/modules/users/user.postgres.repository.js", async () => {
    const { createMockUserRepository } = await import("../helpers/repository.mocks.js")
    return { postgresUserRepository: createMockUserRepository() }
})

describe("Auth API", () => {
    const repo = vi.mocked(postgresUserRepository)
    const userId = TEST_USER_ID
    const name = "Test User"
    const email = "test@example.com"
    const password = "testing123"

    const registerPath = "/auth/register"
    const loginPath = "/auth/login"
    const mePath = "/auth/me"

    beforeEach(() => {
        vi.resetAllMocks()
        vi.stubEnv("JWT_SECRET", "test-secret-key-for-unit-testing-only")
    })

    afterEach(() => {
        vi.unstubAllEnvs()
    })

    describe("POST /auth/register", () => {
        it("should register a user successfully", async () => {
            const input = { name, email, password }
            const mockUser = makeUser(userId, name, email)
            repo.findByEmail.mockResolvedValueOnce(undefined)
            repo.insert.mockResolvedValueOnce(mockUser)

            const response = await request(app).post(registerPath).send(input)

            expect(response.status).toBe(201)
            expect(response.body.name).toBe(mockUser.name)
            expect(response.body.email).toBe(mockUser.email)
            expect(response.body.id).toBe(mockUser.id)
            expect(response.body.createdAt).toBe(mockUser.createdAt.toISOString())
            expect(response.body).not.toHaveProperty("passwordHash")
        })

        it("should return 400 when registration input is invalid", async () => {
            const input = {
                name: "",
                email: "invalid-email",
                password: "123"
            }

            const result = await request(app).post(registerPath).send(input)

            expect(result.status).toBe(400)
            expect(result.body.message).toBe("Validation failed")
            expect(repo.findByEmail).not.toHaveBeenCalled()
            expect(repo.insert).not.toHaveBeenCalled()
        })

        it("should return 409 when email already exists", async () => {
            const input = { name, email, password }
            const mockUser = makeUser(userId, name, email)
            repo.findByEmail.mockResolvedValueOnce(mockUser)

            const response = await request(app).post(registerPath).send(input)

            expect(response.status).toBe(409)
            expect(response.body.message).toBe("Email already exists")
            expect(repo.insert).not.toHaveBeenCalled()
        })

        it("should return 409 when duplicate email race condition occurs", async () => {
            const input = { name, email, password }
            const dbError = {
                cause: {
                    code: "23505",
                    constraint_name: "users_email_unique"
                }
            }
            repo.findByEmail.mockResolvedValueOnce(undefined)
            repo.insert.mockRejectedValueOnce(dbError)

            const response = await request(app).post(registerPath).send(input)

            expect(response.status).toBe(409)
            expect(response.body.message).toBe("Email already exists")
            expect(repo.insert).toHaveBeenCalledTimes(1)
        })

        it("should return 500 when an unexpected database error occurs", async () => {
            const input = { name, email, password }
            const dbError = new Error("Database connection failed")
            repo.findByEmail.mockResolvedValueOnce(undefined)
            repo.insert.mockRejectedValueOnce(dbError)

            const response = await request(app).post(registerPath).send(input)

            expect(response.status).toBe(500)
            expect(response.body.message).toBe("Internal Server Error")
            expect(repo.insert).toHaveBeenCalledTimes(1)
        })
    })

    describe("POST /auth/login", () => {
        it("should login successfully with valid credentials", async () => {
            const input = { email, password }
            const mockUser = makeUser(userId, name, email, await hashPassword(input.password))
            repo.findByEmail.mockResolvedValueOnce(mockUser)

            const response = await request(app).post(loginPath).send(input)

            expect(response.status).toBe(200)
            expect(response.body.user.id).toBe(mockUser.id)
            expect(response.body.user.name).toBe(mockUser.name)
            expect(response.body.user.email).toBe(mockUser.email)
            expect(response.body.user.createdAt).toEqual(mockUser.createdAt.toISOString())
            expect(response.body.user).not.toHaveProperty("passwordHash")
            expect(verifyAccessToken(response.body.accessToken)).toBe(mockUser.id)
        })

        it("should return 400 when login input is invalid", async () => {
            const input = {
                email: "invalid-email",
                password: ""
            }

            const response = await request(app).post(loginPath).send(input)

            expect(response.status).toBe(400)
            expect(response.body.message).toBe("Validation failed")
            expect(repo.findByEmail).not.toHaveBeenCalled()
        })

        it("should return 401 when email does not exist", async () => {
            const input = { email, password }
            repo.findByEmail.mockResolvedValueOnce(undefined)

            const response = await request(app).post(loginPath).send(input)

            expect(response.status).toBe(401)
            expect(response.body.message).toBe("Invalid email or password")
            expect(repo.findByEmail).toHaveBeenCalledTimes(1)
        })

        it("should return 401 when password is incorrect", async () => {
            const input = { email, password: "wrongPassword" }
            const mockUser = makeUser(userId, name, email, await hashPassword(password))
            repo.findByEmail.mockResolvedValueOnce(mockUser)

            const response = await request(app).post(loginPath).send(input)

            expect(response.status).toBe(401)
            expect(response.body.message).toBe("Invalid email or password")
            expect(response.body).not.toHaveProperty("accessToken")
        })

        it("should return 500 when database error occurs during login", async () => {
            const input = { email, password }
            const dbError = new Error("Database connection failed")
            repo.findByEmail.mockRejectedValueOnce(dbError)

            const response = await request(app).post(loginPath).send(input)

            expect(response.status).toBe(500)
            expect(response.body.message).toBe("Internal Server Error")
            expect(response.body).not.toHaveProperty("accessToken")
        })
    })

    describe("GET /auth/me", () => {
        it("should return current user with valid access token", async () => {
            const mockUser = makeUser(userId, name, email, "fake-password-hash")
            const token = generateAccessToken(mockUser.id)
            repo.findById.mockResolvedValueOnce(mockUser)

            const response = await authedRequest("get", mePath, token)

            expect(response.status).toBe(200)
            expect(response.body.id).toBe(mockUser.id)
            expect(response.body.name).toBe(mockUser.name)
            expect(response.body.email).toBe(mockUser.email)
            expect(response.body.createdAt).toEqual(mockUser.createdAt.toISOString())
            expect(response.body).not.toHaveProperty("passwordHash")
            expect(repo.findById).toHaveBeenCalledWith(mockUser.id)
        })

        it("should return 401 when authorization header is missing", async () => {
            const response = await request(app).get(mePath)

            expect(response.status).toBe(401)
            expect(response.body.message).toBe("Authorization header is missing")
            expect(repo.findById).not.toHaveBeenCalled()
        })

        it("should return 401 when access token is invalid", async () => {
            const token = "invalid-token"

            const response = await authedRequest("get", mePath, token)

            expect(response.status).toBe(401)
            expect(response.body.message).toBe("Invalid or expired access token")
            expect(repo.findById).not.toHaveBeenCalled()
        })

        it("should return 401 when access token is expired", async () => {
            const token = jwt.sign(
                { sub: userId },
                process.env.JWT_SECRET!,
                {
                    algorithm: "HS256",
                    expiresIn: -1
                }
            )

            const response = await authedRequest("get", mePath, token)

            expect(response.status).toBe(401)
            expect(response.body.message).toBe("Invalid or expired access token")
            expect(repo.findById).not.toHaveBeenCalled()
        })

        it("should return 401 when current user no longer exists", async () => {
            const token = generateAccessToken(userId)
            repo.findById.mockResolvedValueOnce(undefined)

            const response = await authedRequest("get", mePath, token)

            expect(response.status).toBe(401)
            expect(response.body.message).toBe("User no longer exists")
            expect(repo.findById).toHaveBeenCalledWith(userId)
            expect(repo.findById).toHaveBeenCalledOnce()
        })

        it("should return 500 when database error occurs", async () => {
            const token = generateAccessToken(userId)
            const dbError = new Error("Database connection failed")
            repo.findById.mockRejectedValueOnce(dbError)

            const response = await authedRequest("get", mePath, token)

            expect(response.status).toBe(500)
            expect(response.body.message).toBe("Internal Server Error")
            expect(repo.findById).toHaveBeenCalledWith(userId)
            expect(repo.findById).toHaveBeenCalledOnce()
        })
    })
})
