import type { WorkspaceRole } from "./workspace.types.js";

export type WorkspacePermission = 
    | "workspace:read"
    | "workspace:update"
    | "workspace:delete"
    | "workspace:transfer_ownership"
    | "member:read"
    | "member:add"
    | "member:remove"
    | "member:update_role"

const rolePermissions: Record<WorkspaceRole, WorkspacePermission[]> = {
    owner: [
        "workspace:read",
        "workspace:update",
        "workspace:delete",
        "workspace:transfer_ownership",
        "member:read",
        "member:add",
        "member:remove",
        "member:update_role"
    ],
    admin: [
        "workspace:read",
        "workspace:update",
        "member:read",
        "member:add",
        "member:remove",
    ],
    member: [
        "workspace:read",
        "member:read"
    ]
}

export function hasPermission(role: WorkspaceRole, permission: WorkspacePermission): boolean {
    return rolePermissions[role].includes(permission)
}