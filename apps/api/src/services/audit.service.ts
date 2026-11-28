import { AuditEvent } from '../models/audit-event.model.js';

export async function recordAuditEvent(input: {
  organizationId: string;
  actorUserId: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata?: Record<string, string | number | boolean | null>;
}): Promise<void> {
  await AuditEvent.create(input);
}
