import type {
    Issue,
    IssueStatus
} from "../../src/modules/issues/issue.types.js";
import {
    TEST_ISSUE_ID,
    TEST_CREATED_AT
} from "./test.constants.js";

export function makeIssue(
    title: string = "Fix login bug",
    description: string | null = null,
    status: IssueStatus = "todo",
    id: string = TEST_ISSUE_ID
): Issue {
    return {
        id,
        title,
        description,
        status,
        createdAt: new Date(TEST_CREATED_AT)
    }
}