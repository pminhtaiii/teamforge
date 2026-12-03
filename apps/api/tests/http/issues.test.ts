import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { app } from "../../src/app.js";
import { postgresIssueRepository } from "../../src/modules/issues/issue.postgres.repository.js";
import type { UpdateIssueInput } from "../../src/modules/issues/issue.types.js";
import { generateAccessToken } from "../../src/utils/jwt.js";
import { TEST_USER_ID, TEST_ISSUE_ID } from "../helpers/test.constants.js";
import { makeIssue } from "../helpers/issue.fixtures.js";
import { authedRequest } from "../helpers/http.helpers.js";

vi.mock("../../src/modules/issues/issue.postgres.repository.js", async () => {
    const { createMockIssueRepository } = await import("../helpers/repository.mocks.js")
    return {
        postgresIssueRepository: createMockIssueRepository()
    }
})

const repo = vi.mocked(postgresIssueRepository)
const issuesPath = "/issues"
const issueId = TEST_ISSUE_ID
const issuePath = `${issuesPath}/${issueId}`
const secondIssueId = "550e8400-e29b-41d4-a716-446655440005"
let token: string

beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv("JWT_SECRET", "test-secret-key-for-unit-testing-only")
    token = generateAccessToken(TEST_USER_ID)
})

afterEach(() => {
    vi.unstubAllEnvs()
})

describe("Issue API", () => {
    describe("POST /issues", () => {
        it("should return HTTP 400 when title is empty", async () => {
            const response = await authedRequest("post", issuesPath, token).send({ title: "" })
            expect(response.status).toBe(400)
            expect(response.body.message).toBe("Validation failed")
            expect(repo.insert).not.toHaveBeenCalled()
        })

        it("should return HTTP 201 when issue is created", async () => {
            const issue = makeIssue("Learning TypeScript")
            const input = { title: issue.title }
            repo.insert.mockResolvedValueOnce(issue)
            const response = await authedRequest("post", issuesPath, token).send(input)
            expect(response.status).toBe(201)
            expect(response.body.title).toBe(issue.title)
            expect(response.body.status).toBe("todo")
            expect(repo.insert).toHaveBeenCalledWith(input)
        })

        it("should return HTTP 400 when there's no title", async () => {
            const response = await authedRequest("post", issuesPath, token).send({ description: "No title provided" })
            expect(response.status).toBe(400)
            expect(response.body.message).toBe("Validation failed")
            expect(repo.insert).not.toHaveBeenCalled()
        })
    })

    describe("GET /issues", () => {
        it("should return an empty array when no issues exist", async () => {
            repo.findAll.mockResolvedValueOnce([])
            const response = await authedRequest("get", issuesPath, token)
            expect(response.status).toBe(200)
            expect(response.body).toEqual([])
            expect(repo.findAll).toHaveBeenCalledOnce()
        })

        it("should return all issues", async () => {
            const issues = [
                makeIssue("Learning TypeScript"),
                makeIssue("Build TeamForge", "Backend development", "in_progress", secondIssueId)
            ]
            repo.findAll.mockResolvedValueOnce(issues)
            const response = await authedRequest("get", issuesPath, token)
            expect(response.status).toBe(200)
            expect(response.body).toHaveLength(2)
            expect(response.body[0].title).toBe(issues[0]?.title)
            expect(response.body[1].title).toBe(issues[1]?.title)
            expect(repo.findAll).toHaveBeenCalledOnce()
        })

        it("should return HTTP 500 when repository fails", async () => {
            repo.findAll.mockRejectedValueOnce(new Error("Database connection failed"))
            const response = await authedRequest("get", issuesPath, token)
            expect(response.status).toBe(500)
            expect(response.body).toEqual({ message: "Internal Server Error" })
        })
    })

    describe("GET /issues/:id", () => {
        it("should return HTTP 200 for an issue when ID exists", async () => {
            const issue = makeIssue("Learning TypeScript")
            repo.findById.mockResolvedValueOnce(issue)
            const response = await authedRequest("get", issuePath, token)
            expect(response.status).toBe(200)
            expect(response.body.title).toBe(issue.title)
            expect(response.body.id).toBe(issue.id)
            expect(repo.findById).toHaveBeenCalledOnce()
            expect(repo.findById).toHaveBeenCalledWith(issue.id)
        })

        it("should return HTTP 404 when issue does not exist", async () => {
            repo.findById.mockResolvedValueOnce(undefined)
            const response = await authedRequest("get", issuePath, token)
            expect(response.status).toBe(404)
            expect(response.body.message).toBe("Issue not found")
            expect(repo.findById).toHaveBeenCalledOnce()
            expect(repo.findById).toHaveBeenCalledWith(issueId)
        })

        it("should return HTTP 400 when ID is invalid", async () => {
            const invalidId = "invalid-something"
            const response = await authedRequest("get", `${issuesPath}/${invalidId}`, token)
            expect(response.status).toBe(400)
            expect(response.body.message).toBe("Invalid issue ID")
            expect(repo.findById).not.toHaveBeenCalled()
        })

        it("should return HTTP 500 when repository fails", async () => {
            repo.findById.mockRejectedValueOnce(new Error("Database error"))
            const response = await authedRequest("get", issuePath, token)
            expect(response.status).toBe(500)
            expect(response.body.message).toBe("Internal Server Error")
            expect(repo.findById).toHaveBeenCalledOnce()
            expect(repo.findById).toHaveBeenCalledWith(issueId)
        })
    })

    describe("PATCH /issues/:id", () => {
        it("should update an existing issue and return HTTP 200", async () => {
            const issue = makeIssue("Learning TypeScript")
            const input: UpdateIssueInput = {
                status: "in_progress"
            }
            const updatedIssue = {
                ...issue,
                status: "in_progress" as const
            }
            repo.update.mockResolvedValueOnce(updatedIssue)
            const response = await authedRequest("patch", issuePath, token).send(input)
            expect(response.status).toBe(200)
            expect(response.body.id).toBe(issue.id)
            expect(response.body.status).toBe("in_progress")
            expect(response.body.title).toBe(issue.title)
            expect(repo.update).toHaveBeenCalledOnce()
            expect(repo.update).toHaveBeenCalledWith(issue.id, input)
        })

        it("should return HTTP 404 when issue does not exist", async () => {
            const input: UpdateIssueInput = {
                status: "done"
            }
            repo.update.mockResolvedValueOnce(undefined)
            const response = await authedRequest("patch", issuePath, token).send(input)
            expect(response.status).toBe(404)
            expect(response.body.message).toBe("Issue not found")
            expect(repo.update).toHaveBeenCalledOnce()
            expect(repo.update).toHaveBeenCalledWith(issueId, input)
        })

        it("should return HTTP 400 when ID is invalid", async () => {
            const invalidId = "invalid-something"
            const input: UpdateIssueInput = {
                status: "done"
            }
            const response = await authedRequest("patch", `${issuesPath}/${invalidId}`, token).send(input)
            expect(response.status).toBe(400)
            expect(response.body.message).toBe("Validation failed")
            expect(repo.update).not.toHaveBeenCalled()
        })

        it("should return HTTP 400 when status is invalid", async () => {
            const input = {
                status: "invalid-something"
            }
            const response = await authedRequest("patch", issuePath, token).send(input)
            expect(response.status).toBe(400)
            expect(response.body.message).toBe("Validation failed")
            expect(repo.update).not.toHaveBeenCalled()
        })

        it("should return HTTP 400 when body is empty", async () => {
            const input = {}
            const response = await authedRequest("patch", issuePath, token).send(input)
            expect(response.status).toBe(400)
            expect(response.body.message).toBe("Validation failed")
            expect(repo.update).not.toHaveBeenCalled()
        })

        it("should return HTTP 500 when repository fails", async () => {
            const input: UpdateIssueInput = {
                status: "done"
            }
            repo.update.mockRejectedValueOnce(new Error("Database error"))
            const response = await authedRequest("patch", issuePath, token).send(input)
            expect(response.status).toBe(500)
            expect(response.body.message).toBe("Internal Server Error")
            expect(repo.update).toHaveBeenCalledOnce()
            expect(repo.update).toHaveBeenCalledWith(issueId, input)
        })
    })

    describe("DELETE /issues/:id", () => {
        it("should delete an existing issue and return 204", async () => {
            repo.delete.mockResolvedValueOnce(true)
            const response = await authedRequest("delete", issuePath, token)
            expect(response.status).toBe(204)
            expect(response.text).toBe("")
            expect(repo.delete).toHaveBeenCalledOnce()
            expect(repo.delete).toHaveBeenCalledWith(issueId)
        })

        it("should return HTTP 404 when issue does not exist", async () => {
            repo.delete.mockResolvedValueOnce(false)
            const response = await authedRequest("delete", issuePath, token)
            expect(response.status).toBe(404)
            expect(response.body.message).toBe("Issue not found")
            expect(repo.delete).toHaveBeenCalledOnce()
            expect(repo.delete).toHaveBeenCalledWith(issueId)
        })

        it("should return HTTP 400 when ID is invalid", async () => {
            const invalidId = "invalid-something"
            const response = await authedRequest("delete", `${issuesPath}/${invalidId}`, token)
            expect(response.status).toBe(400)
            expect(response.body.message).toBe("Validation failed")
            expect(repo.delete).not.toHaveBeenCalled()
        })

        it("should return HTTP 500 when repository fails", async () => {
            repo.delete.mockRejectedValueOnce(new Error("Database failed"))
            const response = await authedRequest("delete", issuePath, token)
            expect(response.status).toBe(500)
            expect(response.body.message).toBe("Internal Server Error")
            expect(repo.delete).toHaveBeenCalledOnce()
            expect(repo.delete).toHaveBeenCalledWith(issueId)
        })
    })
})

describe("Issue API Authentication", () => {
    it.each([
        ["get", issuesPath],
        ["post", issuesPath],
        ["get", `${issuesPath}/issue-1`],
        ["patch", `${issuesPath}/issue-1`],
        ["delete", `${issuesPath}/issue-1`]
    ] as const)(
        "should reject unauthenticated %s %s",
        async (method, path) => {
            const response = await request(app)[method](path)
            expect(response.status).toBe(401)
            expect(response.body.message).toBe("Authorization header is missing")
        }
    )

    it.each([
        ["get", issuesPath],
        ["post", issuesPath],
        ["get", `${issuesPath}/issue-1`],
        ["patch", `${issuesPath}/issue-1`],
        ["delete", `${issuesPath}/issue-1`]
    ] as const)(
        "should reject invalid token for %s %s",
        async (method, path) => {
            const invalidToken = "invalid-token"
            const response = await authedRequest(method, path, invalidToken)
            expect(response.status).toBe(401)
            expect(response.body.message).toBe("Invalid or expired access token")
        }
    )
})
