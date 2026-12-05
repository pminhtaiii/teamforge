import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import { AppError } from "../../utils/app-error.js";
import { createWorkspaceService } from "./workspace.service.factory.js";
import { postgresWorkspaceRepository } from "./workspace.postgres.repository.js";
import { postgresUserRepository } from "../users/user.postgres.repository.js";
import {
    createWorkspaceSchema,
    workspaceParamsSchema, 
    updateWorkspaceSchema,
    addWorkspaceMemberSchema,
    removeWorkspaceMemberSchema
} from "./workspace.schema.js";

export const workspaceRouter = Router()

const workspaceService = createWorkspaceService(postgresWorkspaceRepository, postgresUserRepository)

workspaceRouter.use(requireAuth)

workspaceRouter.post("/", async (req, res) => {
    const userId = req.userId
    if (userId === undefined) {
        throw new AppError("Unauthorized", 401)
    }
    const parsed = createWorkspaceSchema.safeParse(req.body)
    if (!parsed.success) {
        return res.status(400).json({
            message: "Validation failed",
            errors: parsed.error.issues
        })
    }
    const result = await workspaceService.createWorkspace(parsed.data, userId)
    return res.status(201).json(result)
})

workspaceRouter.post("/:id/members", async (req, res) => {
    const userId = req.userId
    if (userId === undefined) {
        throw new AppError("Unauthorized", 401)
    }
    const parsed = workspaceParamsSchema.safeParse(req.params)
    if (!parsed.success) {
        return res.status(400).json({
            message: "Validation failed",
            errors: parsed.error.issues
        })
    }
    const parsedBody = addWorkspaceMemberSchema.safeParse(req.body)
    if (!parsedBody.success) {
        return res.status(400).json({
            message: "Validation failed",
            errors: parsedBody.error.issues
        })
    }
    const result = await workspaceService.addMember(parsed.data.id, userId, parsedBody.data)
    return res.status(201).json(result)
})

workspaceRouter.get("/", async (req, res) => {
    const userId = req.userId
    if (userId === undefined) {
        throw new AppError("Unauthorized", 401)
    }
    const result = await workspaceService.listWorkspaces(userId)
    return res.status(200).json(result)
})

workspaceRouter.get("/:id", async (req, res) => {
    const userId = req.userId
    if (userId === undefined) {
        throw new AppError("Unauthorized", 401)
    }
    const parsed = workspaceParamsSchema.safeParse(req.params)
    if (!parsed.success) {
        return res.status(400).json({
            message: "Validation failed",
            errors: parsed.error.issues
        })
    }
    const result = await workspaceService.getWorkspace(parsed.data.id, userId)
    return res.status(200).json(result)
})

workspaceRouter.get("/:id/members", async (req, res) => {
    const userId = req.userId
    if (userId === undefined) {
        throw new AppError("Unauthorized", 401)
    }
    const parsed = workspaceParamsSchema.safeParse(req.params)
    if (!parsed.success) {
        return res.status(400).json({
            message: "Validation failed",
            errors: parsed.error.issues
        })
    }
    const result = await workspaceService.listMembers(parsed.data.id, userId)
    return res.status(200).json(result)
})

workspaceRouter.patch("/:id", async (req, res) => {
    const userId = req.userId

    if (userId === undefined) {
        throw new AppError("Unauthorized", 401)
    }
    const parsedParams = workspaceParamsSchema.safeParse(req.params)
    if (!parsedParams.success) {
        return res.status(400).json({
            message: "Validation failed",
            errors: parsedParams.error.issues
        })
    }
    const parsedBody = updateWorkspaceSchema.safeParse(req.body)
    if (!parsedBody.success) {
        return res.status(400).json({
            message: "Validation failed",
            errors: parsedBody.error.issues
        })
    }
    const result = await workspaceService.updateWorkspace(
        parsedParams.data.id,
        userId,
        parsedBody.data
    )
    return res.status(200).json(result)
})

workspaceRouter.delete("/:id/members/:targetUserId", async (req, res) => {
    const userId = req.userId
    if (userId === undefined) {
        throw new AppError("Unauthorized", 401)
    }
    const parsed = removeWorkspaceMemberSchema.safeParse(req.params)
    if (!parsed.success) {
        return res.status(400).json({
            message: "Validation failed",
            errors: parsed.error.issues
        })
    }
    await workspaceService.removeMember(parsed.data.id, userId, parsed.data.targetUserId)
    return res.status(204).send()
})