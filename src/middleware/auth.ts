import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUser, normalizeRole } from '../db/users.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: {
    id: number;
    uid: string;
    email: string;
    displayName: string;
    role: string;
    isActive: boolean;
  };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }

  const token = authHeader.split('Bearer ')[1];
  let decodedToken: DecodedIdToken;
  try {
    decodedToken = await adminAuth.verifyIdToken(token);
    req.user = decodedToken;
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }

  try {
    const syncedUser = await getOrCreateUser(
      decodedToken.uid,
      decodedToken.email || 'unknown@marassibrick.com',
      decodedToken.name || ''
    );
    if (!syncedUser.isActive) {
      return res.status(403).json({
        error: 'Forbidden: Your administrator account has been deactivated.',
      });
    }
    req.dbUser = {
      ...syncedUser,
      role: normalizeRole(syncedUser.role),
    };
    next();
  } catch (error) {
    console.error('Error synchronizing authenticated user:', error);
    return res.status(503).json({
      error: 'Service temporarily unavailable while verifying user profile.',
    });
  }
};

export const requireRole = (allowedRoles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const role = normalizeRole(req.dbUser?.role);
    if (!req.dbUser || !allowedRoles.includes(role)) {
      return res.status(403).json({
        error: `Forbidden: Requires ${allowedRoles.join(' or ')} permissions.`,
      });
    }
    next();
  };
};
