import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { AppError } from '../../lib/errors';
import { writeAudit } from '../../lib/audit';
import type { AuthContext } from '../../types/env';
import { sniffImageType, type PhotoType } from '../photo/image';

import { getSettingRow, deleteSetting, upsertSetting } from './repo';

export const SIGNATURE_BUCKET = 'company-assets';
export const SIGNATURE_PATH = 'signature';
export const SIGNATURE_KEY = 'signature';
export const MAX_SIGNATURE_BYTES = 512 * 1024;
const MIN_SIGNATURE_BYTES = 64;

/** What is stored in settings.value for key 'signature'. */
const storedSignatureSchema = z.object({
  path: z.string().min(1),
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  updatedAt: z.string().min(1),
});

/** What the API shows to the app. The image itself is read from GET /api/signature. */
export interface SignatureInfo {
  contentType: PhotoType;
  updatedAt: string;
}

export interface SignatureImage {
  contentType: PhotoType;
  updatedAt: string;
  bytes: Uint8Array<ArrayBuffer>;
}

export type SignatureCheck =
  | { ok: true; type: PhotoType }
  | { ok: false; status: 413 | 422; message: string };

export function checkSignature(
  bytes: Uint8Array,
  declaredType: string | null | undefined,
): SignatureCheck {
  if (bytes.length > MAX_SIGNATURE_BYTES) {
    return { ok: false, status: 413, message: 'Signature image must be 512 KB or smaller.' };
  }

  if (bytes.length < MIN_SIGNATURE_BYTES) {
    return { ok: false, status: 422, message: 'Please choose a signature image.' };
  }

  const detected = sniffImageType(bytes);

  if (!detected) {
    return { ok: false, status: 422, message: 'Signature must be a JPEG, PNG or WebP image.' };
  }

  const declared = (declaredType ?? '').split(';')[0]?.trim().toLowerCase();

  if (declared && declared.startsWith('image/') && declared !== detected) {
    return { ok: false, status: 422, message: 'The image file type does not match its content.' };
  }

  return { ok: true, type: detected };
}

/** Reads the stored value of the 'signature' setting; null if none or not valid. */
export function signatureInfoFromValue(value: unknown): SignatureInfo | null {
  const parsed = storedSignatureSchema.safeParse(value);

  return parsed.success
    ? { contentType: parsed.data.contentType, updatedAt: parsed.data.updatedAt }
    : null;
}

export function makeSignatureEtag(updatedAt: string): string {
  return `"${new Date(updatedAt).getTime().toString(36)}"`;
}

export async function getSignatureInfo(db: SupabaseClient): Promise<SignatureInfo | null> {
  const row = await getSettingRow(db, SIGNATURE_KEY);

  return signatureInfoFromValue(row?.value);
}

export async function saveSignature(
  db: SupabaseClient,
  auth: AuthContext,
  bytes: Uint8Array,
  declaredType: string | null | undefined,
): Promise<SignatureInfo> {
  const check = checkSignature(bytes, declaredType);

  if (!check.ok) {
    if (check.status === 413) {
      throw AppError.tooLarge(check.message, 'SIGNATURE_TOO_LARGE');
    }

    throw AppError.validation({ signature: [check.message] });
  }

  const { error } = await db.storage.from(SIGNATURE_BUCKET).upload(SIGNATURE_PATH, bytes, {
    contentType: check.type,
    upsert: true,
    cacheControl: '0',
  });

  if (error) {
    throw AppError.internal();
  }

  const updatedAt = new Date().toISOString();

  await upsertSetting(
    db,
    SIGNATURE_KEY,
    { path: SIGNATURE_PATH, contentType: check.type, updatedAt },
    auth.employeeId,
  );

  await writeAudit(db, {
    actorId: auth.employeeId,
    action: 'SIGNATURE_UPDATED',
    entityType: 'SETTINGS',
    entityId: SIGNATURE_KEY,
    summary: `${auth.name} updated the signature image`,
  });

  return { contentType: check.type, updatedAt };
}

export async function removeSignature(
  db: SupabaseClient,
  auth: AuthContext,
): Promise<null> {
  const row = await getSettingRow(db, SIGNATURE_KEY);

  if (row) {
    await deleteSetting(db, SIGNATURE_KEY);

    // Best effort: the setting is already gone, a leftover file is overwritten by the next upload.
    await db.storage.from(SIGNATURE_BUCKET).remove([SIGNATURE_PATH]);

    await writeAudit(db, {
      actorId: auth.employeeId,
      action: 'SIGNATURE_REMOVED',
      entityType: 'SETTINGS',
      entityId: SIGNATURE_KEY,
      summary: `${auth.name} removed the signature image`,
    });
  }

  return null;
}

/** The image file, for the app (GET /api/signature) and for PDF / Excel export. */
export async function loadSignatureImage(db: SupabaseClient): Promise<SignatureImage | null> {
  const info = await getSignatureInfo(db);

  if (!info) {
    return null;
  }

  const { data, error } = await db.storage.from(SIGNATURE_BUCKET).download(SIGNATURE_PATH);

  if (error || !data) {
    return null;
  }

  return {
    contentType: info.contentType,
    updatedAt: info.updatedAt,
    bytes: new Uint8Array(await data.arrayBuffer()),
  };
}
