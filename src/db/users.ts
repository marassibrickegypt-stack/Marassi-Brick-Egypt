import fs from 'node:fs';
import path from 'node:path';
import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';
import { isDbUnavailableError, warnDbUnavailableOnce } from './errors.ts';

export const PRIMARY_ADMIN_EMAIL = 'marassibrickegypt@gmail.com';

export const VALID_ROLES = [
  'Super Admin',
  'Administrator',
  'Sales Manager',
  'Sales Employee',
] as const;

const FALLBACK_USERS_FILE = path.resolve(
  process.cwd(),
  '.data',
  'users-fallback.json'
);

interface FallbackUserRecord {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: string;
  isActive: boolean;
  createdAt: string;
}

function defaultPrimaryAdminRecord(): FallbackUserRecord {
  return {
    id: 1,
    uid: 'primary-admin',
    email: PRIMARY_ADMIN_EMAIL,
    displayName: 'Marassi Brick Admin',
    role: 'Super Admin',
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

function toUserRecord(raw: FallbackUserRecord) {
  const normalizedEmail = raw.email.trim().toLowerCase();
  return {
    id: raw.id,
    uid: raw.uid,
    email: raw.email,
    displayName: raw.displayName,
    role:
      normalizedEmail === PRIMARY_ADMIN_EMAIL
        ? 'Super Admin'
        : normalizeRole(raw.role),
    isActive: normalizedEmail === PRIMARY_ADMIN_EMAIL ? true : Boolean(raw.isActive),
    createdAt: new Date(raw.createdAt || '2026-01-01T00:00:00.000Z'),
  };
}

function writeFallbackUsers(records: FallbackUserRecord[]) {
  fs.mkdirSync(path.dirname(FALLBACK_USERS_FILE), { recursive: true });
  fs.writeFileSync(FALLBACK_USERS_FILE, JSON.stringify(records, null, 2), 'utf8');
}

function readFallbackUsers(): FallbackUserRecord[] {
  let records: FallbackUserRecord[] = [];
  let shouldPersist = false;

  try {
    if (fs.existsSync(FALLBACK_USERS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(FALLBACK_USERS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        const seenEmails = new Set<string>();
        for (const item of parsed) {
          if (
            item &&
            typeof item === 'object' &&
            typeof item.email === 'string' &&
            item.email.includes('@')
          ) {
            const normalized = item.email.trim().toLowerCase();
            if (seenEmails.has(normalized)) {
              shouldPersist = true;
              continue;
            }
            seenEmails.add(normalized);
            records.push({
              id: Number.isInteger(item.id) && item.id > 0 ? item.id : records.length + 1,
              uid:
                typeof item.uid === 'string' && item.uid.trim()
                  ? item.uid
                  : `pending_${Buffer.from(normalized).toString('hex').slice(0, 20)}`,
              email: item.email.trim(),
              displayName:
                typeof item.displayName === 'string'
                  ? item.displayName
                  : normalized.split('@')[0],
              role:
                normalized === PRIMARY_ADMIN_EMAIL
                  ? 'Super Admin'
                  : normalizeRole(typeof item.role === 'string' ? item.role : undefined),
              isActive:
                normalized === PRIMARY_ADMIN_EMAIL
                  ? true
                  : item.isActive !== false,
              createdAt:
                typeof item.createdAt === 'string' && item.createdAt
                  ? item.createdAt
                  : new Date().toISOString(),
            });
          }
        }
      } else {
        shouldPersist = true;
      }
    } else {
      shouldPersist = true;
    }
  } catch {
    records = [];
    shouldPersist = true;
  }

  const hasPrimary = records.some(
    (u) => u.email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL
  );
  if (!hasPrimary) {
    const primary = defaultPrimaryAdminRecord();
    if (records.some((u) => u.id === 1)) {
      const maxId = records.reduce((m, u) => Math.max(m, u.id), 1);
      primary.id = maxId + 1;
    }
    records.unshift(primary);
    shouldPersist = true;
  }

  if (shouldPersist) {
    try {
      writeFallbackUsers(records);
    } catch (writeErr) {
      console.error('Failed to persist fallback users file:', writeErr);
    }
  }

  return records;
}

export function normalizeRole(rawRole: string | undefined | null): string {
  switch (rawRole) {
    case 'admin':
    case 'Super Admin':
      return 'Super Admin';
    case 'editor':
    case 'Administrator':
      return 'Administrator';
    case 'Sales Manager':
      return 'Sales Manager';
    case 'viewer':
    case 'Sales Employee':
    default:
      return 'Sales Employee';
  }
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName = ''
) {
  const normalizedEmail = email.trim().toLowerCase();
  try {
    // 1. Check by Firebase UID
    const byUid = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (byUid.length > 0) {
      const normalizedRole =
        normalizedEmail === PRIMARY_ADMIN_EMAIL
          ? 'Super Admin'
          : normalizeRole(byUid[0].role);
      const [updated] = await db
        .update(users)
        .set({
          email,
          displayName: displayName || byUid[0].displayName,
          role: normalizedRole,
        })
        .where(eq(users.id, byUid[0].id))
        .returning();
      return { ...updated, role: normalizeRole(updated.role) };
    }

    // 2. Check if pre-invited by email
    const allExisting = await db.select().from(users);
    const byEmail = allExisting.find(
      (u) => u.email.trim().toLowerCase() === normalizedEmail
    );
    if (byEmail) {
      const [linked] = await db
        .update(users)
        .set({
          uid,
          displayName: displayName || byEmail.displayName,
          role:
            normalizedEmail === PRIMARY_ADMIN_EMAIL
              ? 'Super Admin'
              : normalizeRole(byEmail.role),
        })
        .where(eq(users.id, byEmail.id))
        .returning();
      return { ...linked, role: normalizeRole(linked.role) };
    }

    // 3. First user or primary email gets Super Admin, otherwise Sales Employee
    const [{ value: userTotal }] = await db.select({ value: count() }).from(users);
    const assignedRole =
      normalizedEmail === PRIMARY_ADMIN_EMAIL || userTotal === 0
        ? 'Super Admin'
        : 'Sales Employee';

    const [inserted] = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName,
        role: assignedRole,
        isActive: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, displayName },
      })
      .returning();

    return { ...inserted, role: normalizeRole(inserted.role) };
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getOrCreateUser');
      const list = readFallbackUsers();
      const idx = list.findIndex(
        (u) =>
          u.uid === uid || u.email.trim().toLowerCase() === normalizedEmail
      );

      if (idx >= 0) {
        const current = list[idx];
        const nextRole =
          normalizedEmail === PRIMARY_ADMIN_EMAIL
            ? 'Super Admin'
            : normalizeRole(current.role);
        const nextDisplayName = displayName.trim() || current.displayName;
        const nextActive =
          normalizedEmail === PRIMARY_ADMIN_EMAIL ? true : current.isActive;
        const changed =
          current.uid !== uid ||
          current.displayName !== nextDisplayName ||
          current.role !== nextRole ||
          current.isActive !== nextActive;

        if (changed) {
          list[idx] = {
            ...current,
            uid,
            email: email.trim() || current.email,
            displayName: nextDisplayName,
            role: nextRole,
            isActive: nextActive,
          };
          writeFallbackUsers(list);
        }
        return toUserRecord(list[idx]);
      }

      const nextId = list.reduce((max, u) => Math.max(max, u.id), 0) + 1;
      const created: FallbackUserRecord = {
        id: nextId,
        uid,
        email: email.trim() || normalizedEmail,
        displayName: displayName.trim() || normalizedEmail.split('@')[0] || 'User',
        role:
          normalizedEmail === PRIMARY_ADMIN_EMAIL
            ? 'Super Admin'
            : 'Sales Employee',
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      list.push(created);
      writeFallbackUsers(list);
      return toUserRecord(created);
    }
    console.error('Failed to sync user in PostgreSQL:', error);
    throw new Error('User synchronization failed.', { cause: error });
  }
}

export async function getAllUsers() {
  try {
    const list = await db.select().from(users);
    return list.map((u) => ({ ...u, role: normalizeRole(u.role) }));
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getAllUsers');
      return readFallbackUsers().map(toUserRecord);
    }
    console.error('Failed to fetch users:', error);
    throw new Error('Failed to retrieve team users.', { cause: error });
  }
}

export async function getAssignableTeam() {
  try {
    const list = await db.select().from(users);
    return list
      .filter((u) => u.isActive)
      .map((u) => ({
        uid: u.uid,
        email: u.email,
        displayName: u.displayName || u.email,
        role: normalizeRole(u.role),
      }));
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('getAssignableTeam');
      return readFallbackUsers()
        .filter((u) => u.isActive)
        .map((u) => ({
          uid: u.uid,
          email: u.email,
          displayName: u.displayName || u.email,
          role: normalizeRole(u.role),
        }));
    }
    console.error('Failed to load sales team:', error);
    throw new Error('Failed to retrieve team roster.', { cause: error });
  }
}

export async function createOrInviteUser(input: {
  email: string;
  displayName?: string;
  role: string;
}) {
  const email = input.email.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new Error('Valid email address is required.');
  }
  const role = VALID_ROLES.includes(input.role as (typeof VALID_ROLES)[number])
    ? input.role
    : 'Sales Employee';

  try {
    const existing = await db.select().from(users);
    const found = existing.find((u) => u.email.trim().toLowerCase() === email);
    if (found) {
      const [updated] = await db
        .update(users)
        .set({
          displayName: input.displayName?.trim() || found.displayName,
          role: email === PRIMARY_ADMIN_EMAIL ? 'Super Admin' : role,
        })
        .where(eq(users.id, found.id))
        .returning();
      return { ...updated, role: normalizeRole(updated.role) };
    }

    const placeholderUid = `pending_${Buffer.from(email).toString('hex').slice(0, 20)}`;
    const [created] = await db
      .insert(users)
      .values({
        uid: placeholderUid,
        email,
        displayName: input.displayName?.trim() || email.split('@')[0],
        role: email === PRIMARY_ADMIN_EMAIL ? 'Super Admin' : role,
        isActive: true,
      })
      .returning();

    return { ...created, role: normalizeRole(created.role) };
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('createOrInviteUser');
      const list = readFallbackUsers();
      const idx = list.findIndex((u) => u.email.trim().toLowerCase() === email);
      if (idx >= 0) {
        const current = list[idx];
        list[idx] = {
          ...current,
          displayName: input.displayName?.trim() || current.displayName,
          role: email === PRIMARY_ADMIN_EMAIL ? 'Super Admin' : role,
          isActive: email === PRIMARY_ADMIN_EMAIL ? true : current.isActive,
        };
        writeFallbackUsers(list);
        return toUserRecord(list[idx]);
      }

      const nextId = list.reduce((max, u) => Math.max(max, u.id), 0) + 1;
      const placeholderUid = `pending_${Buffer.from(email).toString('hex').slice(0, 20)}`;
      const created: FallbackUserRecord = {
        id: nextId,
        uid: placeholderUid,
        email,
        displayName: input.displayName?.trim() || email.split('@')[0],
        role: email === PRIMARY_ADMIN_EMAIL ? 'Super Admin' : role,
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      list.push(created);
      writeFallbackUsers(list);
      return toUserRecord(created);
    }
    console.error('Failed to add user:', error);
    throw error instanceof Error ? error : new Error('Failed to add user.');
  }
}

export async function updateUserAccess(
  id: number,
  updates: { role?: string; isActive?: boolean; displayName?: string }
) {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Invalid user ID.');
  }
  if (
    updates.role !== undefined &&
    !VALID_ROLES.includes(updates.role as (typeof VALID_ROLES)[number])
  ) {
    throw new Error('Invalid role specified.');
  }

  try {
    const patch: Partial<typeof users.$inferInsert> = {};
    if (updates.role !== undefined) {
      patch.role = updates.role;
    }
    if (updates.isActive !== undefined) {
      patch.isActive = updates.isActive;
    }
    if (updates.displayName !== undefined) {
      patch.displayName = updates.displayName.trim();
    }

    const [updated] = await db
      .update(users)
      .set(patch)
      .where(eq(users.id, id))
      .returning();
    return updated ? { ...updated, role: normalizeRole(updated.role) } : null;
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('updateUserAccess');
      const list = readFallbackUsers();
      const idx = list.findIndex((u) => u.id === id);
      if (idx < 0) return null;

      const current = list[idx];
      const isPrimary =
        current.email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL;
      if (isPrimary && (updates.isActive === false || (updates.role && updates.role !== 'Super Admin'))) {
        throw new Error('Cannot modify primary Super Admin role or status.');
      }

      list[idx] = {
        ...current,
        role: isPrimary ? 'Super Admin' : updates.role ?? current.role,
        isActive: isPrimary ? true : updates.isActive ?? current.isActive,
        displayName:
          updates.displayName !== undefined
            ? updates.displayName.trim() || current.displayName
            : current.displayName,
      };
      writeFallbackUsers(list);
      return toUserRecord(list[idx]);
    }
    console.error('Failed to update user access:', error);
    throw error instanceof Error
      ? error
      : new Error('Failed to update user permissions.', { cause: error });
  }
}

export async function deleteUserById(id: number) {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Invalid user ID.');
  }

  try {
    await db.delete(users).where(eq(users.id, id));
    return { deleted: true };
  } catch (error) {
    if (isDbUnavailableError(error)) {
      warnDbUnavailableOnce('deleteUserById');
      const list = readFallbackUsers();
      const target = list.find((u) => u.id === id);
      if (!target) {
        return { deleted: false };
      }
      if (target.email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL) {
        throw new Error('Cannot remove the primary Super Admin account.');
      }
      const next = list.filter((u) => u.id !== id);
      writeFallbackUsers(next);
      return { deleted: true };
    }
    console.error('Failed to remove user:', error);
    throw error instanceof Error
      ? error
      : new Error('Failed to remove user.', { cause: error });
  }
}

