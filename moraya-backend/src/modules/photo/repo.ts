import type { SupabaseClient } from '@supabase/supabase-js';

import { AppError } from '../../lib/errors';
import type { PhotoType } from './image';

export const PHOTO_BUCKET = 'profile-photos';

export interface PhotoMeta {
  path: string | null;
  contentType: string | null;
  updatedAt: string | null;
}

interface PhotoRow {
  photo_path: string | null;
  photo_content_type: string | null;
  photo_updated_at: string | null;
}

export function photoObjectPath(employeeId: string): string {
  return `${employeeId}/avatar`;
}

export async function getPhotoMeta(
  db: SupabaseClient,
  employeeId: string,
): Promise<PhotoMeta> {
  const { data, error } = await db
    .from('employees')
    .select('photo_path,photo_content_type,photo_updated_at')
    .eq('id', employeeId)
    .maybeSingle();

  if (error) throw AppError.internal();
  if (!data) throw AppError.notFound('Employee');

  const row = data as PhotoRow;

  return {
    path: row.photo_path,
    contentType: row.photo_content_type,
    updatedAt: row.photo_updated_at,
  };
}

export async function uploadPhotoObject(
  db: SupabaseClient,
  path: string,
  bytes: Uint8Array,
  contentType: PhotoType,
): Promise<void> {
  const { error } = await db.storage
    .from(PHOTO_BUCKET)
    .upload(path, bytes, {
      contentType,
      upsert: true,
      cacheControl: '0',
    });

  if (error) throw AppError.internal();
}

export async function setPhotoRow(
  db: SupabaseClient,
  employeeId: string,
  path: string,
  contentType: PhotoType,
): Promise<string> {
  const updatedAt = new Date().toISOString();

  const { data, error } = await db
    .from('employees')
    .update({
      photo_path: path,
      photo_content_type: contentType,
      photo_updated_at: updatedAt,
    })
    .eq('id', employeeId)
    .select('photo_updated_at')
    .maybeSingle();

  if (error || !data) throw AppError.internal();

  return (data as { photo_updated_at: string }).photo_updated_at;
}

export async function clearPhotoRow(
  db: SupabaseClient,
  employeeId: string,
): Promise<void> {
  const { error } = await db
    .from('employees')
    .update({
      photo_path: null,
      photo_content_type: null,
      photo_updated_at: null,
    })
    .eq('id', employeeId);

  if (error) throw AppError.internal();
}

export async function removePhotoObject(
  db: SupabaseClient,
  path: string,
): Promise<void> {
  // Best effort: the database row is already cleared, and a
  // leftover object is overwritten by the next upload.
  await db.storage.from(PHOTO_BUCKET).remove([path]);
}

export async function downloadPhotoObject(
  db: SupabaseClient,
  path: string,
): Promise<ArrayBuffer> {
  const { data, error } = await db.storage
    .from(PHOTO_BUCKET)
    .download(path);

  if (error || !data) throw AppError.notFound('Photo');

  return data.arrayBuffer();
}
