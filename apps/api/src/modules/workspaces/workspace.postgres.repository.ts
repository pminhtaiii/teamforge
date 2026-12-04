import type { WorkspaceRepository } from "./workspace.repository.interface.js";
import {
    findWorkspaceById,
    findWorkspacesByUserId,
    findMembership,
    createWorkspaceWithOwner,
    updateWorkspace,
    findWorkspaceMembers,
    addWorkspaceMember,
    removeWorkspaceMember
} from "./workspace.repository.js";

export const postgresWorkspaceRepository: WorkspaceRepository = {
    findById: findWorkspaceById,
    findAllByUserId: findWorkspacesByUserId,
    findMembership,
    createWithOwner: createWorkspaceWithOwner,
    update: updateWorkspace,
    findMembers: findWorkspaceMembers,
    addMember: addWorkspaceMember,
    removeMember: removeWorkspaceMember
}