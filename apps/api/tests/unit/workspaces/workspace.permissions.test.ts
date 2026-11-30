import { describe, it, expect } from "vitest";
import { hasPermission } from "../../../src/modules/workspaces/workspace.permissions.js";
import type { WorkspacePermission } from "../../../src/modules/workspaces/workspace.permissions.js";

describe("hasPermission", () => {
    const ownerPermissions: WorkspacePermission[] = [
        "workspace:read",
        "workspace:update",
        "workspace:delete",
        "workspace:transfer_ownership",
        "member:read",
        "member:add",
        "member:remove",
        "member:update_role"
    ]

    const allowedAdminPermissions: WorkspacePermission[] = [
        "workspace:read",
        "workspace:update",
        "member:read",
        "member:add",
        "member:remove"
    ]

    const deniedAdminPermissions: WorkspacePermission[] = [
        "member:update_role",
        "workspace:delete",
        "workspace:transfer_ownership"
    ]

    const allowedMemberPermissions: WorkspacePermission[] = [
        "workspace:read",
        "member:read"
    ]

    const deniedMemberPermissions: WorkspacePermission[] = [
        "workspace:update",
        "workspace:delete",
        "workspace:transfer_ownership",
        "member:add",
        "member:remove",
        "member:update_role"
    ]
    
    it.each(ownerPermissions)(
        "should allow owner to perform %s",
        (permission) => {
            expect(hasPermission("owner", permission)).toBe(true)
        }
    )

    it.each(allowedAdminPermissions)(
        "should allow admin to perform %s",
        (permission) => {
            expect(hasPermission("admin", permission)).toBe(true)
        }
    )

    it.each(deniedAdminPermissions)(
        "should deny admin to perform %s",
        (permission) => {
            expect(hasPermission("admin", permission)).toBe(false)
        }
    )

    it.each(allowedMemberPermissions)(
        "should allow member to perform %s",
        (permission) => {
            expect(hasPermission("member", permission)).toBe(true)
        }
    )

    it.each(deniedMemberPermissions)(
        "should deny member to perform %s",
        (permission) => {
            expect(hasPermission("member", permission)).toBe(false)
        }
    )
})