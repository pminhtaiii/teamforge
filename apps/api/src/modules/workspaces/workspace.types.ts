export type WorkspaceRole = "owner" | "admin" | "member"

export type AssignableWorkspaceRole = Exclude<WorkspaceRole, "owner">

export interface Workspace {
    id: string;
    name: string;
    createdAt: Date;
}

export interface WorkspaceMember {
    userId: string;
    workspaceId: string;
    role: WorkspaceRole;
    createdAt: Date;
}

export interface CreateWorkspaceInput {
    name: string;
}

export interface WorkspaceWithRole extends Workspace {
    role: WorkspaceRole;
}

export interface UpdateWorkspaceInput {
    name: string;
}

export interface WorkspaceMemberDetail {
    userId: string;
    name: string;
    email: string;
    role: WorkspaceRole;
    createdAt: Date;
}

export interface AddWorkspaceMemberInput {
    userId: string;
    role: AssignableWorkspaceRole;
}