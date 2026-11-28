import type { OrganizationRole } from '../models/membership.model.js';

declare global {
  namespace Express {
    interface Request {
      auth?: { userId: string };
      organization?: { id: string; role: OrganizationRole; membershipId: string };
    }
  }
}

export {};
