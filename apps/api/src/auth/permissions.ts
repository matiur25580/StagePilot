import type { OrganizationRole } from '../models/membership.model.js';

export type Permission =
  | 'organization:read'
  | 'members:read'
  | 'members:manage'
  | 'operations:read'
  | 'operations:write';

const permissionMap: Record<OrganizationRole, readonly Permission[]> = {
  owner: ['organization:read', 'members:read', 'members:manage', 'operations:read', 'operations:write'],
  admin: ['organization:read', 'members:read', 'members:manage', 'operations:read', 'operations:write'],
  operations_manager: ['organization:read', 'members:read', 'operations:read', 'operations:write'],
  member: ['organization:read', 'operations:read'],
  viewer: ['organization:read', 'operations:read'],
};

export function hasPermission(role: OrganizationRole, permission: Permission): boolean {
  return permissionMap[role].includes(permission);
}
