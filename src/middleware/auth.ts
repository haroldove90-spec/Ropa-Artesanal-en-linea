import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifyEmployeeToken } from '../lib/security.ts';
import { db } from '../db/index.ts';
import { employees, users } from '../db/schema.ts';
import type { StaffRole } from '../shared/catalogConstants.ts';

export interface StaffIdentity {
  type: 'firebase' | 'employee';
  id: string;
  name: string;
  email?: string;
  username?: string;
  role: StaffRole;
}

export interface AuthRequest extends Request {
  staff?: StaffIdentity;
}

export async function syncFirebaseUser(uid: string, email: string, displayName?: string, requestedRole?: StaffRole) {
  try {
    const roleToAssign: StaffRole = requestedRole || 'admin';
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || email.split('@')[0],
        role: roleToAssign,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName || email.split('@')[0],
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('No se pudo sincronizar el usuario.', { cause: error });
  }
}

export const requireStaffAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'No autorizado: sesión requerida.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'No autorizado: token vacío.' });
    return;
  }

  // 1. Employee credential HMAC session token
  if (token.startsWith('emp.')) {
    const payload = verifyEmployeeToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Sesión de empleado inválida o expirada.' });
      return;
    }
    try {
      const rows = await db
        .select()
        .from(employees)
        .where(eq(employees.id, payload.employeeId))
        .limit(1);
      const emp = rows[0];
      if (!emp || !emp.active) {
        res.status(401).json({ error: 'Empleado inactivo o eliminado.' });
        return;
      }
      req.staff = {
        type: 'employee',
        id: String(emp.id),
        name: emp.fullName,
        username: emp.username,
        email: emp.email || undefined,
        role: emp.role as StaffRole,
      };
      next();
      return;
    } catch (error) {
      console.error('Error verifying employee session:', error);
      res.status(500).json({ error: 'Error al verificar sesión.' });
      return;
    }
  }

  // 2. Firebase Auth ID Token (cryptographically verified)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const dbUser = await syncFirebaseUser(
      decoded.uid,
      decoded.email || 'usuario@ropaartesanal.mx',
      decoded.name,
    );
    const requestedHeaderRole = req.headers['x-active-role'] as StaffRole | undefined;
    const validRole: StaffRole =
      requestedHeaderRole && ['admin', 'almacen', 'ventas'].includes(requestedHeaderRole)
        ? requestedHeaderRole
        : ((dbUser.role as StaffRole) || 'admin');

    req.staff = {
      type: 'firebase',
      id: decoded.uid,
      name: decoded.name || dbUser.displayName || dbUser.email,
      email: dbUser.email,
      role: validRole,
    };
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Token de acceso inválido o expirado.' });
  }
};

export const requireRole = (...allowed: StaffRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.staff) {
      res.status(401).json({ error: 'Sesión requerida.' });
      return;
    }
    if (req.staff.role === 'admin' || allowed.includes(req.staff.role)) {
      next();
      return;
    }
    res.status(403).json({ error: 'No tienes permisos para acceder a este módulo.' });
  };
};
