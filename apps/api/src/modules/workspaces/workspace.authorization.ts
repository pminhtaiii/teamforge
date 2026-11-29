import { AppError } from "../../utils/app-error.js";
import type { WorkspaceRepository } from "./workspace.repository.interface.js";
import type { WorkspacePermission } from "./workspace.permissions.js";
import type { WorkspaceMember } from "./workspace.types.js";
import { hasPermission} from "./workspace.permissions.js";

export async function requireWorkspacePermission(repo: WorkspaceRepository, userId: string, workspaceId: string, permission: WorkspacePermission): Promise<WorkspaceMember> {
    const membership = await repo.findMembership(userId, workspaceId)
    if (!membership) {
        throw new AppError("Access denied", 403)
    }
    const allowed = hasPermission(membership.role, permission)
    if (!allowed) {
        throw new AppError("Insufficient permissions", 403)
    }
    return membership
}