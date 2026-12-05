import { z } from "zod";

export const createWorkspaceSchema = z.object({
    name: z.string().trim().min(1).max(100)
})

export const workspaceParamsSchema = z.object({
    id: z.string().trim().uuid()
})

export const updateWorkspaceSchema = z.object({
    name: z.string().trim().min(1).max(100)
})

export const addWorkspaceMemberSchema = z.object({
    userId: z.string().trim().uuid(),
    role: z.enum(["admin", "member"])
})

export const removeWorkspaceMemberSchema = workspaceParamsSchema.extend({
    targetUserId: z.string().uuid()
})