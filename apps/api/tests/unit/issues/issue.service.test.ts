import { describe, it, expect, beforeEach, type Mocked } from "vitest";
import { createIssueService } from "../../../src/modules/issues/issue.service.js";
import type { IssueRepository } from "../../../src/modules/issues/issue.repository.interface.js";
import type {
    CreateIssueInput,
    UpdateIssueInput
} from "../../../src/modules/issues/issue.types.js";
import { TEST_ISSUE_ID } from "../../helpers/test.constants.js";
import { makeIssue } from "../../helpers/issue.fixtures.js";
import { createMockIssueRepository } from "../../helpers/repository.mocks.js";

describe("Issue Service Factory", () => {
    let repo: Mocked<IssueRepository>
    let service: ReturnType<typeof createIssueService>

    const issueId = TEST_ISSUE_ID
    const missingIssueId = "issue-666"
    const title = "Learning Typescript"
    const description = "Learning Typescript is not that hard tbh"

    beforeEach(() => {
        repo = createMockIssueRepository()
        service = createIssueService(repo)
    })

    describe("listIssues", () => {
        it("should return all issues using repository", async () => {
            repo.findAll.mockResolvedValueOnce([])

            const result = await service.listIssues()

            expect(result).toEqual([])
            expect(repo.findAll).toHaveBeenCalledOnce()
        })

        it("should return an issue in the next turn", async () => {
            const issue = makeIssue(title, description)
            repo.findAll.mockResolvedValueOnce([issue])

            const result = await service.listIssues()

            expect(result).toEqual([issue])
            expect(repo.findAll).toHaveBeenCalledOnce()
        })
    })

    describe("getIssueById", () => {
        it("should return an issue matching the ID", async () => {
            const issue = makeIssue(title, description)
            repo.findById.mockResolvedValueOnce(issue)

            const result = await service.getIssueById(issue.id)

            expect(result).toEqual(issue)
            expect(repo.findById).toHaveBeenCalledOnce()
            expect(repo.findById).toHaveBeenCalledWith(issue.id)
        })

        it("should return undefined if the issue does not exist", async () => {
            const id = "invalid-something"
            repo.findById.mockResolvedValueOnce(undefined)

            const result = await service.getIssueById(id)

            expect(result).toBeUndefined()
            expect(repo.findById).toHaveBeenCalledWith(id)
            expect(repo.findById).toHaveBeenCalledOnce()
        })
    })

    describe("createIssue", () => {
        it("should return the issue after created", async () => {
            const input: CreateIssueInput = { title, description }
            const issue = makeIssue(title, description)
            repo.insert.mockResolvedValueOnce(issue)

            const result = await service.createIssue(input)

            expect(result).toEqual(issue)
            expect(repo.insert).toHaveBeenCalledOnce()
            expect(repo.insert).toHaveBeenCalledWith(input)
        })

        it("should propagate error when repository fails", async () => {
            const input: CreateIssueInput = { title }
            repo.insert.mockRejectedValueOnce(new Error("Database error"))

            await expect(service.createIssue(input)).rejects.toThrow("Database error")

            expect(repo.insert).toHaveBeenCalledOnce()
            expect(repo.insert).toHaveBeenCalledWith(input)
        })
    })

    describe("updateIssue", () => {
        it("should update an existing issue", async () => {
            const input: UpdateIssueInput = { status: "in_progress" }
            const issue = makeIssue(title, description)
            const updatedIssue = { ...issue, status: "in_progress" as const }
            repo.update.mockResolvedValueOnce(updatedIssue)

            const result = await service.updateIssue(issue.id, input)

            expect(result).toEqual(updatedIssue)
            expect(result?.status).toBe("in_progress")
            expect(repo.update).toHaveBeenCalledOnce()
            expect(repo.update).toHaveBeenCalledWith(issue.id, input)
        })

        it("should return undefined when issue does not exist", async () => {
            const input: UpdateIssueInput = { status: "done" }
            repo.update.mockResolvedValueOnce(undefined)

            const result = await service.updateIssue(missingIssueId, input)

            expect(result).toBeUndefined()
            expect(repo.update).toHaveBeenCalledOnce()
            expect(repo.update).toHaveBeenCalledWith(missingIssueId, input)
        })
    })

    describe("deleteIssue", () => {
        it("should delete an existing issue", async () => {
            repo.delete.mockResolvedValueOnce(true)

            const result = await service.deleteIssue(issueId)

            expect(result).toBe(true)
            expect(repo.delete).toHaveBeenCalledOnce()
            expect(repo.delete).toHaveBeenCalledWith(issueId)
        })

        it("should return false when issue does not exist", async () => {
            repo.delete.mockResolvedValueOnce(false)

            const result = await service.deleteIssue(missingIssueId)

            expect(result).toBe(false)
            expect(repo.delete).toHaveBeenCalledOnce()
            expect(repo.delete).toHaveBeenCalledWith(missingIssueId)
        })
    })
})
