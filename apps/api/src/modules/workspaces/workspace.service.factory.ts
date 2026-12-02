import type {
    WorkspaceRepository
} from "./workspace.repository.interface.js";
import type {
    CreateWorkspaceInput,
    WorkspaceWithRole,
    UpdateWorkspaceInput,
    WorkspaceMemberDetail
} from "./workspace.types.js";
import { AppError } from "../../utils/app-error.js";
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
        }
    }
}