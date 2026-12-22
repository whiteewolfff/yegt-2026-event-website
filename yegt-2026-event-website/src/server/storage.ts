import "server-only";
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { requireEnv } from "./env";

/** Short-lived upload URL lifetime (seconds). */
const UPLOAD_URL_TTL = 60 * 60; // 1 hour – large videos on slow mobile networks need time.

let s3: S3Client | null = null;

function bucket(): string {
  return requireEnv(["R2_BUCKET_NAME"]).R2_BUCKET_NAME;
}

/** Private Cloudflare R2 (or any S3-compatible) bucket. */
function client(): S3Client {
  if (s3) return s3;
  const env = requireEnv(["R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME"]);
  const endpoint =
    process.env.R2_ENDPOINT ||
    (process.env.R2_ACCOUNT_ID ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com` : "");
  if (!endpoint) requireEnv(["R2_ENDPOINT"]);
  s3 = new S3Client({
    region: "auto",
    endpoint,
    credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
    // R2 does not support the newer default checksum behaviour on presigned URLs.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return s3;
}

export async function presignSinglePut(key: string, contentType: string): Promise<string> {
  return getSignedUrl(client(), new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: contentType }), {
    expiresIn: UPLOAD_URL_TTL,
  });
}

export async function createMultipart(key: string, contentType: string): Promise<string> {
  const res = await client().send(
    new CreateMultipartUploadCommand({ Bucket: bucket(), Key: key, ContentType: contentType }),
  );
  if (!res.UploadId) throw new Error("Storage did not return a multipart upload id");
  return res.UploadId;
}

export async function presignParts(key: string, uploadId: string, partCount: number): Promise<string[]> {
  const urls: string[] = [];
  for (let n = 1; n <= partCount; n++) {
    urls.push(
      await getSignedUrl(
        client(),
        new UploadPartCommand({ Bucket: bucket(), Key: key, UploadId: uploadId, PartNumber: n }),
        { expiresIn: UPLOAD_URL_TTL },
      ),
    );
  }
  return urls;
}

export async function completeMultipart(
  key: string,
  uploadId: string,
  parts: { partNumber: number; etag: string }[],
): Promise<void> {
  await client().send(
    new CompleteMultipartUploadCommand({
      Bucket: bucket(),
      Key: key,
      UploadId: uploadId,
      MultipartUpload: {
        Parts: [...parts]
          .sort((a, b) => a.partNumber - b.partNumber)
          .map((p) => ({ PartNumber: p.partNumber, ETag: p.etag })),
      },
    }),
  );
}

export async function abortMultipart(key: string, uploadId: string): Promise<void> {
  await client()
    .send(new AbortMultipartUploadCommand({ Bucket: bucket(), Key: key, UploadId: uploadId }))
    .catch(() => undefined);
}

/** Returns the stored object's size, or null if the object does not exist. */
export async function headObject(key: string): Promise<{ size: number } | null> {
  try {
    const res = await client().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return { size: res.ContentLength ?? 0 };
  } catch (err) {
    const status = (err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (status === 404) return null;
    throw err;
  }
}

/** Read only the first bytes of an object (used for magic-number validation). */
export async function readHead(key: string, bytes = 64): Promise<Uint8Array> {
  const res = await client().send(new GetObjectCommand({ Bucket: bucket(), Key: key, Range: `bytes=0-${bytes - 1}` }));
  if (!res.Body) return new Uint8Array();
  return res.Body.transformToByteArray();
}

/** Fetch an object body. Deliveries are capped at Telegram's limit and run with limited concurrency. */
export async function getObjectBytes(key: string): Promise<Uint8Array> {
  const res = await client().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
  if (!res.Body) throw new Error("Stored object has no body");
  return res.Body.transformToByteArray();
}

export async function deleteObject(key: string): Promise<void> {
  await client().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

/** Time-limited private download link (used only for files too big for Telegram). */
export async function presignGet(key: string, fileName: string, expiresIn: number): Promise<string> {
  const safeName = fileName.replace(/[^\w.\- ]+/g, "_");
  return getSignedUrl(
    client(),
    new GetObjectCommand({
      Bucket: bucket(),
      Key: key,
      ResponseContentDisposition: `attachment; filename="${safeName}"`,
    }),
    { expiresIn },
  );
}
