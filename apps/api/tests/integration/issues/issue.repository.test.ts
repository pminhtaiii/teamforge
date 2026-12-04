import { describe, it, expect, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { client, db } from "../../../src/db/client.js";
import { issues } from "../../../src/db/schema.js";
import {
    insertIssue,
    findIssueById,
    findAllIssues,
    updateIssueInDb,
    deleteIssueFromDb
} from "../../../src/modules/issues/issue.repository.js";
import {
    makeDbIssue,
    cleanupDbFixtures
} from "../../helpers/db.fixtures.js";

describe("Issue Repository", () => {
    afterAll(async () => {
        await client.end()
    })

    describe("insertIssue", () => {
        it("should insert an issue into PostgreSQL", async () => {
            const title = `Test PostgreSQL-${randomUUID()}`

            try {
                const issue = await insertIssue({
                    title,
                    description: "Integration testing"
                })

                expect(issue.title).toBe(title)
                expect(issue.status).toBe("todo")
                expect(issue.id).toEqual(expect.any(String))

                const found = await findIssueById(issue.id)
                expect(found).toEqual(issue)
            } finally {
                // The repository generates the ID, so use a unique test title.
                await db.delete(issues).where(eq(issues.title, title))
            }
        })
    })

    describe("findAllIssues", () => {
        it("should include inserted issue in database", async () => {
            const issueId = randomUUID()

            try {
                const [issue] = await db.insert(issues)
                    .values(makeDbIssue(issueId, "Test findAllIssues"))
                    .returning()

                expect(issue).toBeDefined()

                const found = await findAllIssues()
                expect(found).toContainEqual(issue)
            } finally {
                await cleanupDbFixtures({ issueIds: [issueId] })
            }
        })
    })

    describe("updateIssueInDb", () => {
        it("should update issue status in database", async () => {
            const issueId = randomUUID()
            const title = "Test updateIssue"

            try {
                await db.insert(issues).values(makeDbIssue(issueId, title))

                const result = await updateIssueInDb(issueId, { status: "in_progress" })
                expect(result?.status).toBe("in_progress")

                const found = await findIssueById(issueId)
                expect(found?.title).toBe(title)
                expect(found?.status).toBe("in_progress")
            } finally {
                await cleanupDbFixtures({ issueIds: [issueId] })
            }
        })
    })

    describe("deleteIssueFromDb", () => {
        it("should delete an existing issue", async () => {
            const issueId = randomUUID()

            try {
                await db.insert(issues).values(makeDbIssue(issueId, "Test deleteIssue"))

                const result = await deleteIssueFromDb(issueId)
                expect(result).toBe(true)

                const found = await findIssueById(issueId)
                expect(found).toBeUndefined()
            } finally {
                await cleanupDbFixtures({ issueIds: [issueId] })
            }
        })

        it("should return false when issue does not exist", async () => {
            const issueId = randomUUID()
            const result = await deleteIssueFromDb(issueId)

            expect(result).toBe(false)
        })
    })
})
