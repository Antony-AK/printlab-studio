import fs from 'node:fs/promises';
import path from 'node:path';
import { getSupabaseAdmin } from '../config/supabase.js';
import { isSupabaseConfigured } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export function sanitizeObjectPath(objectPath) {
  const normalized = String(objectPath || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  if (!normalized || normalized.includes('..')) {
    throw new AppError('Invalid storage object path', 400, 'INVALID_STORAGE_PATH');
  }
  return normalized;
}

export async function uploadBufferToBucket(bucket, objectPath, buffer, contentType = 'application/octet-stream') {
  const cleanPath = sanitizeObjectPath(objectPath);
  if (!isSupabaseConfigured()) {
    throw new AppError('Supabase Storage is not configured', 503, 'STORAGE_NOT_CONFIGURED');
  }
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.storage
    .from(bucket)
    .upload(cleanPath, buffer, {
      contentType,
      upsert: true
    });

  if (error) {
    throw new AppError(`Storage upload failed (${bucket}/${cleanPath}): ${error.message}`, 500, 'STORAGE_UPLOAD_FAILED');
  }

  return `${bucket}/${cleanPath}`;
}

export async function uploadLocalFileToBucket(bucket, objectPath, localFilePath, contentType) {
  const buffer = await fs.readFile(localFilePath);
  return uploadBufferToBucket(bucket, objectPath, buffer, contentType);
}

export async function downloadBufferFromStorageRef(storageRef) {
  if (!storageRef || !storageRef.includes('/')) {
    throw new AppError('Invalid storage reference', 400, 'INVALID_STORAGE_REF');
  }
  const slashIdx = storageRef.indexOf('/');
  const bucket = storageRef.slice(0, slashIdx);
  const objectPath = sanitizeObjectPath(storageRef.slice(slashIdx + 1));

  // Backward compatibility if a legacy local file path was stored in DB
  if (bucket.includes(':') || storageRef.startsWith('/') || storageRef.startsWith('.')) {
    return fs.readFile(path.resolve(storageRef));
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.storage.from(bucket).download(objectPath);
  if (error || !data) {
    throw new AppError(`File not found in storage (${bucket}/${objectPath})`, 404, 'STORAGE_FILE_NOT_FOUND');
  }

  const arrayBuffer = await data.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

export async function createSignedDownloadUrl(storageRef, expiresInSeconds = 300) {
  const slashIdx = storageRef.indexOf('/');
  if (slashIdx <= 0) return null;
  const bucket = storageRef.slice(0, slashIdx);
  const objectPath = sanitizeObjectPath(storageRef.slice(slashIdx + 1));

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(objectPath, expiresInSeconds);

  if (error) return null;
  return data?.signedUrl || null;
}
