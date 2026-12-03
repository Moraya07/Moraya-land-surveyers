import type { SupabaseClient } from '@supabase/supabase-js';

import { AppError } from '../../lib/errors';
import { writeAudit } from '../../lib/audit';
import { isAdmin } from '../../middleware/rbac';
import type { AuthContext } from '../../types/env';
import { checkPhoto, type PhotoType } from './image';
import {
  clearPhotoRow,
  downloadPhotoObject,
  getPhotoMeta,
  photoObjectPath,
  removePhotoObject,
  setPhotoRow,
  uploadPhotoObject,
} from './repo';

export interface PhotoFile {
  body: ArrayBuffer;
  contentType: string;
  etag: string;
}

export function makeEtag(updatedAt: string): string {
  return `"${new Date(updatedAt).getTime().toString(36)}"`;
}

export async function savePhoto(
  db: SupabaseClient,
  auth: AuthContext,
  bytes: Uint8Array,
  declaredType: string | null | undefined,
): Promise<{ photoUpdatedAt: string }> {
  const check = checkPhoto(bytes, declaredType);

  if (!check.ok) {
    if (check.status === 413) {
      throw AppError.tooLarge(check.message, 'PHOTO_TOO_LARGE');
    }

    throw AppError.validation({ photo: [check.message] });
  }

  const path = photoObjectPath(auth.employeeId);
  const type: PhotoType = check.type;

  await uploadPhotoObject(db, path, bytes, type);
  const photoUpdatedAt = await setPhotoRow(
    db,
    auth.employeeId,
    path,
    type,
  );

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'PHOTO_UPDATED',
    entityType: 'EMPLOYEE',
    entityId: auth.employeeId,
    summary: `${auth.name} changed their profile photo`,
  });

  return { photoUpdatedAt };
}

export async function removePhoto(
  db: SupabaseClient,
  auth: AuthContext,
): Promise<{ photoUpdatedAt: null }> {
  const meta = await getPhotoMeta(db, auth.employeeId);

  if (meta.path) {
    await clearPhotoRow(db, auth.employeeId);
    await removePhotoObject(db, meta.path);

    await writeAudit(db, {
      actorId: auth.employeeId,
      action: 'PHOTO_REMOVED',
      entityType: 'EMPLOYEE',
      entityId: auth.employeeId,
      summary: `${auth.name} removed their profile photo`,
    });
  }

  return { photoUpdatedAt: null };
}

/**
 * Returns the stored photo.
 * A person can read their own photo; admins can read anyone's.
 */
export async function loadPhoto(
  db: SupabaseClient,
  auth: AuthContext,
  employeeId: string,
  ifNoneMatch: string | null | undefined,
): Promise<PhotoFile | { notModified: true; etag: string }> {
  if (employeeId !== auth.employeeId && !isAdmin(auth)) {
    throw AppError.forbidden();
  }

  const meta = await getPhotoMeta(db, employeeId);

  if (!meta.path || !meta.updatedAt) {
    throw AppError.notFound('Photo');
  }

  const etag = makeEtag(meta.updatedAt);

  if (ifNoneMatch && ifNoneMatch.trim() === etag) {
    return { notModified: true, etag };
  }

  const body = await downloadPhotoObject(db, meta.path);

  return {
    body,
    contentType: meta.contentType ?? 'application/octet-stream',
    etag,
  };
}
