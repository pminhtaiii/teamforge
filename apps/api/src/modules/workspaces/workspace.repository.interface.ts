import type {
    Workspace,
    WorkspaceWithRole,
    WorkspaceMember,
    CreateWorkspaceInput,
    UpdateWorkspaceInput,
    WorkspaceMemberDetail,
    AddWorkspaceMemberInput
} from "./workspace.types.js";

export interface WorkspaceRepository {
    findById(workspaceId: string): Promise<Workspace | undefined>;
    findAllByUserId(userId: string): Promise<WorkspaceWithRole[]>;
    findMembership(userId: string, workspaceId: string): Promise<WorkspaceMember | undefined>
    findMembers(workspaceId: string): Promise<WorkspaceMemberDetail[]>;
    createWithOwner(input: CreateWorkspaceInput, ownerId: string): Promise<WorkspaceWithRole>;
    update(workspaceId: string, input: UpdateWorkspaceInput): Promise<Workspace | undefined>;
    addMember(workspaceId: string, input: AddWorkspaceMemberInput): Promise<WorkspaceMember>;
    removeMember(workspaceId: string, userId: string): Promise<boolean>;
}