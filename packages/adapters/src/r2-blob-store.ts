import type { StoredBlobObject, UserBlobStorePort } from "@vaportown/contracts";

export interface R2ObjectLike {
  readonly size: number;
  readonly httpMetadata?: { readonly contentType?: string | undefined } | undefined;
}

export interface R2ObjectBodyLike extends R2ObjectLike {
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface R2BucketLike {
  head(key: string): Promise<R2ObjectLike | null>;
  get(key: string): Promise<R2ObjectBodyLike | null>;
  put(
    key: string,
    value: Uint8Array | ArrayBuffer,
    options?: { readonly httpMetadata?: { readonly contentType?: string } },
  ): Promise<unknown>;
  delete(keys: string | string[]): Promise<void>;
}

function blobKey(accountId: string, sha256: string): string {
  return `users/${accountId}/blobs/${sha256}`;
}

export class R2UserBlobAdapter implements UserBlobStorePort {
  private readonly bucket: R2BucketLike;

  constructor(bucket: R2BucketLike) {
    this.bucket = bucket;
  }

  async head(
    accountId: string,
    sha256: string,
  ): Promise<{ readonly size: number; readonly contentType: string } | null> {
    const obj = await this.bucket.head(blobKey(accountId, sha256));
    if (!obj) return null;
    return {
      size: obj.size,
      contentType: obj.httpMetadata?.contentType || "application/octet-stream",
    };
  }

  async get(accountId: string, sha256: string): Promise<StoredBlobObject | null> {
    const obj = await this.bucket.get(blobKey(accountId, sha256));
    if (!obj) return null;
    const buf = await obj.arrayBuffer();
    const bytes = new Uint8Array(buf);
    return {
      bytes,
      size: bytes.byteLength,
      contentType: obj.httpMetadata?.contentType || "application/octet-stream",
    };
  }

  async put(
    accountId: string,
    sha256: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<void> {
    await this.bucket.put(blobKey(accountId, sha256), bytes, {
      httpMetadata: { contentType: contentType || "application/octet-stream" },
    });
  }

  async delete(accountId: string, sha256: string): Promise<void> {
    await this.bucket.delete(blobKey(accountId, sha256));
  }
}

export function createR2UserBlobAdapter(bucket: R2BucketLike): UserBlobStorePort {
  return new R2UserBlobAdapter(bucket);
}

export function createInMemoryUserBlobStore(): UserBlobStorePort {
  const store = new Map<string, StoredBlobObject>();
  return {
    async head(accountId, sha256) {
      const hit = store.get(blobKey(accountId, sha256));
      return hit ? { size: hit.size, contentType: hit.contentType } : null;
    },
    async get(accountId, sha256) {
      const hit = store.get(blobKey(accountId, sha256));
      return hit ? { ...hit, bytes: new Uint8Array(hit.bytes) } : null;
    },
    async put(accountId, sha256, bytes, contentType) {
      store.set(blobKey(accountId, sha256), {
        bytes: new Uint8Array(bytes),
        size: bytes.byteLength,
        contentType: contentType || "application/octet-stream",
      });
    },
    async delete(accountId, sha256) {
      store.delete(blobKey(accountId, sha256));
    },
  };
}
