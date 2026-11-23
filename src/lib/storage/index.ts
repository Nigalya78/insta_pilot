import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedImageMimeType = typeof ALLOWED_IMAGE_MIME_TYPES[number];

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface StorageUploadResult {
  key: string;
  publicUrl: string;
}

export interface PresignedUploadResult {
  uploadUrl: string;
  key: string;
  publicUrl: string;
}

export interface StorageProvider {
  upload(
    key: string,
    buffer: Buffer,
    contentType: string
  ): Promise<StorageUploadResult>;
  delete(key: string): Promise<boolean>;
  getPublicUrl(key: string): string;
  getSignedUploadUrl(
    key: string,
    contentType: string,
    expiresInSeconds?: number
  ): Promise<PresignedUploadResult>;
}

/**
 * Validates image MIME type
 */
export function isAllowedMimeType(mime: string): mime is AllowedImageMimeType {
  return (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime);
}

/**
 * Derives safe file extension from MIME type
 */
export function getExtensionFromMime(mime: AllowedImageMimeType): string {
  switch (mime) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    default:
      return "jpg";
  }
}

/**
 * Generates an isolated, collision-safe object key scoped to tenant and product
 */
export function generateProductImageKey(
  tenantId: string,
  productId: string,
  extension: string
): string {
  const uniqueId = crypto.randomUUID();
  return `tenants/${tenantId}/products/${productId}/${uniqueId}.${extension}`;
}

/**
 * Cloudflare R2 Storage Provider (S3 API Compatible)
 */
export class R2StorageProvider implements StorageProvider {
  private s3: S3Client;
  private bucket: string;
  private publicDomain: string;

  constructor() {
    const accountId = process.env.R2_ACCOUNT_ID;
    const accessKeyId = process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
    const bucket = process.env.R2_BUCKET_NAME || "instapilot-media";
    const publicDomain =
      process.env.R2_PUBLIC_DOMAIN || `https://${bucket}.r2.dev`;

    if (!accountId || !accessKeyId || !secretAccessKey) {
      throw new Error(
        "Missing Cloudflare R2 credentials (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY)"
      );
    }

    this.bucket = bucket;
    this.publicDomain = publicDomain.replace(/\/$/, "");

    this.s3 = new S3Client({
      region: "auto",
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  getPublicUrl(key: string): string {
    return `${this.publicDomain}/${key}`;
  }

  async upload(
    key: string,
    buffer: Buffer,
    contentType: string
  ): Promise<StorageUploadResult> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    });

    await this.s3.send(command);

    return {
      key,
      publicUrl: this.getPublicUrl(key),
    };
  }

  async delete(key: string): Promise<boolean> {
    try {
      const command = new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      });

      await this.s3.send(command);
      return true;
    } catch (err) {
      console.error(`Failed to delete object from R2 (${key}):`, err);
      return false;
    }
  }

  async getSignedUploadUrl(
    key: string,
    contentType: string,
    expiresInSeconds: number = 3600
  ): Promise<PresignedUploadResult> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
    });

    const uploadUrl = await getSignedUrl(this.s3, command, {
      expiresIn: expiresInSeconds,
    });

    return {
      uploadUrl,
      key,
      publicUrl: this.getPublicUrl(key),
    };
  }
}

/**
 * Local File System Storage Provider
 * Used in local development and automated testing environments
 */
export class LocalStorageProvider implements StorageProvider {
  private baseDir: string;
  private baseUrl: string;

  constructor(baseDir?: string, baseUrl?: string) {
    this.baseDir = baseDir || path.join(process.cwd(), "public", "uploads");
    this.baseUrl = baseUrl || "/uploads";
  }

  getPublicUrl(key: string): string {
    const cleanKey = key.replace(/\\/g, "/");
    return `${this.baseUrl}/${cleanKey}`;
  }

  async upload(
    key: string,
    buffer: Buffer,
    _contentType?: string
  ): Promise<StorageUploadResult> {
    void _contentType;
    const filePath = path.join(this.baseDir, key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, buffer);

    return {
      key,
      publicUrl: this.getPublicUrl(key),
    };
  }

  async delete(key: string): Promise<boolean> {
    try {
      const filePath = path.join(this.baseDir, key);
      await fs.unlink(filePath);
      return true;
    } catch {
      return false;
    }
  }

  async getSignedUploadUrl(
    key: string
  ): Promise<PresignedUploadResult> {
    // For local dev, direct upload fallback to internal route
    return {
      uploadUrl: `/api/storage/local-upload?key=${encodeURIComponent(key)}`,
      key,
      publicUrl: this.getPublicUrl(key),
    };
  }
}

/**
 * Storage Provider Factory
 * Returns R2StorageProvider if configured, otherwise falls back to LocalStorageProvider
 */
let cachedProvider: StorageProvider | null = null;

export function getStorageProvider(): StorageProvider {
  if (cachedProvider) return cachedProvider;

  const hasR2Config = Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY
  );

  if (hasR2Config) {
    try {
      cachedProvider = new R2StorageProvider();
      return cachedProvider;
    } catch (err) {
      console.warn("Failed to instantiate R2 provider, falling back to LocalStorageProvider:", err);
    }
  }

  cachedProvider = new LocalStorageProvider();
  return cachedProvider;
}
