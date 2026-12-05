import type {
    WorkspaceRepository
} from "./workspace.repository.interface.js";
import type {
    CreateWorkspaceInput,
    WorkspaceWithRole,
    UpdateWorkspaceInput,
    WorkspaceMemberDetail,
    AddWorkspaceMemberInput,
    WorkspaceMember
} from "./workspace.types.js";
import { AppError } from "../../utils/app-error.js";
import { isUniqueConstraintViolation } from "../../utils/db-error.js";
import { requireWorkspacePermission } from "./workspace.authorization.js";
import type { UserRepository } from "../users/user.repository.interface.js";

export function createWorkspaceService(repo: WorkspaceRepository, userRepo: UserRepository) {
    return {
        async createWorkspace(input: CreateWorkspaceInput, userId: string): Promise<WorkspaceWithRole> {
            return await repo.createWithOwner(input, userId)
        },

        async listWorkspaces(userId: string): Promise<WorkspaceWithRole[]> {
            return await repo.findAllByUserId(userId)
        },

        async getWorkspace(workspaceId: string, userId: string): Promise<WorkspaceWithRole> {
            const workspace = await repo.findById(workspaceId)
            if (workspace === undefined) {
                throw new AppError("Workspace not found", 404)
            }
            const membership = await repo.findMembership(userId, workspaceId)
            if (membership === undefined) {
                throw new AppError("Access denied", 403)
            }
            return {
                ...workspace,
                role: membership.role
            }
        },

        async updateWorkspace(workspaceId: string, userId: string, input: UpdateWorkspaceInput): Promise<WorkspaceWithRole> {
            const workspace = await repo.findById(workspaceId)
            if (workspace === undefined) {
                throw new AppError("Workspace not found", 404)
            }
            const membership = await requireWorkspacePermission(repo, userId, workspaceId, "workspace:update")
            const result = await repo.update(workspaceId, input)
            if (result === undefined) {
                throw new AppError("Workspace not found", 404)
            }
            return {
                ...result,
                role: membership.role
            }
        },

        async listMembers(workspaceId: string, userId: string): Promise<WorkspaceMemberDetail[]> {
            const workspace = await repo.findById(workspaceId)
            if (workspace === undefined) {
                throw new AppError("Workspace not found", 404)
            }
            await requireWorkspacePermission(repo, userId, workspaceId, "member:read")
            return await repo.findMembers(workspaceId)
        },

        async addMember(workspaceId: string, userId: string, input: AddWorkspaceMemberInput): Promise<WorkspaceMember> {
            const workspace = await repo.findById(workspaceId)
            if (workspace === undefined) {
                throw new AppError("Workspace not found", 404)
            }
            const membership = await requireWorkspacePermission(repo, userId, workspaceId, "member:add")
            if (membership.role === "admin" && input.role === "admin") {
                throw new AppError("Insufficient permissions", 403)
            }
            const targetUser = await userRepo.findById(input.userId)
            if (targetUser === undefined) {
                throw new AppError("User not found", 404)
            }
            const existingMembership = await repo.findMembership(input.userId, workspaceId)
            if (existingMembership !== undefined) {
                throw new AppError("User is already a workspace member", 409)
            }
            try {
                return await repo.addMember(workspaceId, input)
            } catch (error: unknown) {
                if (isUniqueConstraintViolation(error, "workspace_members_user_id_workspace_id_pk")) {
                    throw new AppError("User is already a workspace member", 409)
                }
                throw error
            }
        },

        async removeMember(workspaceId: string, userId: string, targetUserId: string): Promise<void> {
            const workspace = await repo.findById(workspaceId)
            if (workspace === undefined) {
                throw new AppError("Workspace not found", 404)
            }
            const membership = await requireWorkspacePermission(repo, userId, workspaceId, "member:remove")
            if (userId === targetUserId) {
                throw new AppError("Cannot remove yourself", 403)
            }
            const targetMembership = await repo.findMembership(targetUserId, workspaceId)
            if (targetMembership === undefined) {
                throw new AppError("Workspace member not found", 404)
            }
            if (targetMembership.role === "owner" || (membership.role === "admin" && targetMembership.role === "admin")) {
                throw new AppError("Insufficient permissions", 403)
            }
            const removed = await repo.removeMember(workspaceId, targetUserId)
            if (!removed) {
                throw new AppError("Workspace member not found", 404)
            }
        }
    }
}