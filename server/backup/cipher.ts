// ============================================================
// WASL AI — FOUNDATION BUILD 02 — PHASE 02 (D-069) — M-69
// the backup cipher and the manifest
// ------------------------------------------------------------
// ⭐ WHY THE BACKUP IS ENCRYPTED
//   A dump holds the whole database: the messages, the conversations,
//   the customers and the password hashes. A dump that lies on the
//   disk in clear text is a copy of the production data outside of the
//   database, with the protection of the file system only.
//   ⭐ The artifact is therefore encrypted with AES-256-GCM and the
//     clear text file is deleted right after: only the encrypted
//     artifact stays.
// ⭐ THE MANIFEST
//   Every backup writes a manifest next to it: the hash of the clear
//   text dump, the hash of the encrypted file, the size, the schema
//   version and the fingerprint of the key. The manifest is what makes
//   a corrupted or a replaced artifact DETECTABLE.
// ⛔ THE KEY
//   The key never enters the repository and never enters a manifest:
//   only its fingerprint (the first 16 hex characters of its SHA-256)
//   is written down, so the operator can tell which key a backup was
//   taken with. ⛔ The local key file is a SYNTHETIC local secret
//   (0600); a production key belongs to a secret manager, which is an
//   owner decision and is NOT implemented here.
// ⭐⭐ THE MANIFEST OF WAVE 05 (w5-4)
//   The manifest carries the number of rows of every table of the
//   copy, next to the hashes and the sizes.
//   The restore compares them BEFORE it writes and again AFTER it
//   restored: a copy that does not hold the rows it promised is
//   refused, not published as a success.
// ⛔ NOTHING LEAVES THE MACHINE: there is no upload, no copy to a
//   cloud service and no network call in this module.
// ============================================================

import crypto from 'node:crypto';

import { isKnownManifestVersion } from './safety.ts';

export const BACKUP_CIPHER = 'aes-256-gcm';
export const BACKUP_MAGIC = 'WLSLBK01';
/**
 * ⭐⭐ FOUNDATION BUILD 03 / PHASE 01 (M-72): the STREAMING format.
 * ⭐ The first format kept the authentication tag right after the
 *   header, so the tag had to be known BEFORE the content was written:
 *   that is only possible when the whole dump is held in memory.
 * ⭐ The second format puts the tag at the END, so the content can be
 *   encrypted and written chunk by chunk while the dump streams.
 * ⭐ The first format is still READ (an artifact taken before this
 *   change stays restorable): the magic decides the layout.
 */
export const BACKUP_MAGIC_V2 = 'WLSLBK02';
/**
 * ⭐⭐ WAVE 05 (w5-4): the manifest of the version 2.
 * ⭐ The version 1 carried the hashes, the sizes and the fingerprint
 *   of the key.
 * ⭐ The version 2 adds the number of rows of every table, so the
 *   restore can prove that the copy holds what it promised.
 * ⭐ A manifest of the version 1 is still READ: the restore accepts
 *   it and says that it carries no row counts.
 */
export const BACKUP_MANIFEST_VERSION = 2;

const IV_LENGTH = 12;
const TAG_LENGTH = 16;

export interface BackupManifest {
  readonly manifest_version: number;
  readonly created_at: string;
  readonly database: string;
  readonly schema_version: string | null;
  /** ⭐ The SHA-256 of the CLEAR TEXT dump. */
  readonly plain_sha256: string;
  /** ⭐ The SHA-256 of the ENCRYPTED artifact. */
  readonly artifact_sha256: string;
  readonly plain_bytes: number;
  readonly artifact_bytes: number;
  readonly cipher: string;
  /** ⭐ The fingerprint of the key (never the key). */
  readonly key_fingerprint: string;
  /** ⭐ The measured duration of the dump, in milliseconds. */
  readonly dump_duration_ms: number;
  /**
   * ⭐⭐ WAVE 05 (w5-4): the number of rows of every table of the copy.
   * ⭐ It is ABSENT in a manifest of the version 1 (an old backup).
   */
  readonly table_row_counts?: Readonly<Record<string, number>>;
  /** ⭐⭐ The sum of the rows of every table (null when it is unknown). */
  readonly total_rows?: number | null;
  /**
   * ⭐⭐⭐ WAVE 05 (w5-4): the source did NOT change while the copy was
   *   made (the rows measured before the dump are the rows measured
   *   after it).
   * ⛔ When it is false the rows of the manifest describe a moving
   *   source, so the restore reports a difference as a WARNING and not
   *   as a failure.
   */
  readonly table_row_counts_stable?: boolean;
}

/**
 * ⭐⭐ The manifest as the tools read it: the row counts are always
 *   there, even when the manifest of the version 1 does not hold them.
 */
export interface NormalizedManifest extends BackupManifest {
  readonly table_row_counts: Readonly<Record<string, number>>;
  readonly total_rows: number | null;
}

/** ⭐⭐ Sum the rows of every table (null when there is nothing to sum). */
export function totalRowCount(rowCounts: Readonly<Record<string, number>>): number | null {
  const names = Object.keys(rowCounts);
  if (names.length === 0) return null;
  let total = 0;
  for (const name of names) total += rowCounts[name] ?? 0;
  return total;
}

/**
 * ⭐⭐ Read a manifest from the disk and check its shape.
 * ⛔ A manifest of an unknown version is REFUSED: a file this build
 *   cannot read must never be trusted.
 * ⭐ The row counts of a manifest of the version 1 are empty.
 */
export function normalizeManifest(value: unknown): NormalizedManifest {
  if (typeof value !== 'object' || value === null) {
    throw new Error('backup_manifest_invalid');
  }
  const record = value as Record<string, unknown>;
  const version = Number(record['manifest_version']);
  if (!Number.isInteger(version) || !isKnownManifestVersion(version)) {
    throw new Error('backup_manifest_version_unknown');
  }
  const rawCounts = record['table_row_counts'];
  const table_row_counts: Record<string, number> = {};
  if (typeof rawCounts === 'object' && rawCounts !== null) {
    for (const [table, count] of Object.entries(rawCounts as Record<string, unknown>)) {
      const value_ = Number(count);
      if (Number.isInteger(value_) && value_ >= 0) table_row_counts[table] = value_;
    }
  }
  const total = record['total_rows'];
  const stable = record['table_row_counts_stable'];
  return {
    ...(record as unknown as BackupManifest),
    manifest_version: version,
    table_row_counts,
    total_rows: total === null || total === undefined ? totalRowCount(table_row_counts) : Number(total),
    table_row_counts_stable: stable === undefined ? true : Boolean(stable),
  };
}

/** ⭐ The SHA-256 of a buffer (hex). */
export function sha256(data: Buffer): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

/** ⭐ The fingerprint of a key: the first 16 characters of its hash. */
export function keyFingerprint(key: Buffer): string {
  return sha256(key).slice(0, 16);
}

/** ⭐ Derive the encryption key from a passphrase (the local one). */
export function deriveKey(passphrase: string): Buffer {
  return crypto.scryptSync(passphrase, 'wasl-local-backup-v1', 32, {
    N: 16384,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
}

/**
 * ⭐⭐ FOUNDATION BUILD 03 / PHASE 01 (M-72): the STREAMING encryptor.
 * ⭐ The content is encrypted and released chunk by chunk, so a dump
 *   of any size is written without ever being held in memory.
 * ⭐ The layout of the artifact is:
 *   magic (8) + iv (12) + ciphertext (N) + tag (16)
 * ⭐ The tag is at the END because it is only known once the whole
 *   content has been encrypted.
 */
export interface ArtifactEncryptor {
  /** ⭐ The header that opens the artifact (the magic and the iv). */
  readonly header: Buffer;
  /** ⭐ Encrypt one chunk and return what may be written to the disk. */
  update(chunk: Buffer): Buffer;
  /** ⭐ Close the cipher: the last block and the authentication tag. */
  finalize(): Buffer;
}

export function createArtifactEncryptor(key: Buffer): ArtifactEncryptor {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(BACKUP_CIPHER, key, iv, { authTagLength: TAG_LENGTH });
  return {
    header: Buffer.concat([Buffer.from(BACKUP_MAGIC_V2, 'ascii'), iv]),
    update(chunk: Buffer): Buffer {
      return cipher.update(chunk);
    },
    finalize(): Buffer {
      const last = cipher.final();
      const tag = cipher.getAuthTag();
      return Buffer.concat([last, tag]);
    },
  };
}

/**
 * ⭐⭐ The STREAMING decryptor (the mirror of the encryptor above).
 * ⭐ The caller reads the head of the artifact, then feeds the body to
 *   `update` and the tag to `finalize`.
 */
export interface ArtifactDecryptor {
  update(chunk: Buffer): Buffer;
  finalize(): Buffer;
}

export function createArtifactDecryptor(
  key: Buffer,
  parts: { readonly iv: Buffer; readonly tag: Buffer },
): ArtifactDecryptor {
  const decipher = crypto.createDecipheriv(BACKUP_CIPHER, key, parts.iv, {
    authTagLength: TAG_LENGTH,
  });
  decipher.setAuthTag(parts.tag);
  return {
    update(chunk: Buffer): Buffer {
      return decipher.update(chunk);
    },
    finalize(): Buffer {
      try {
        return decipher.final();
      } catch {
        // ⛔ The tag does not match: the artifact was modified or the key
        //   is not the one of the backup.
        throw new Error('backup_artifact_tampered');
      }
    },
  };
}

/**
 * ⭐ Encrypt an artifact (AES-256-GCM).
 * ⭐ The format is: magic (8) + iv (12) + tag (16) + ciphertext.
 * ⛔ This is the BUFFER form: it holds the whole content in memory.
 *   The backup path uses the streaming encryptor above instead.
 */
export function encryptArtifact(plain: Buffer, key: Buffer): Buffer {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(BACKUP_CIPHER, key, iv, { authTagLength: TAG_LENGTH });
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([Buffer.from(BACKUP_MAGIC, 'ascii'), iv, tag, ciphertext]);
}

/**
 * ⭐ Decrypt an artifact and verify its authentication tag.
 * ⛔ A wrong key or a modified file raises: the GCM tag is checked
 *   before the content is used.
 * ⭐ Both layouts are accepted: the magic of the artifact decides.
 */
export function decryptArtifact(artifact: Buffer, key: Buffer): Buffer {
  const header = BACKUP_MAGIC.length;
  if (artifact.length < header + IV_LENGTH + TAG_LENGTH) {
    throw new Error('backup_artifact_truncated');
  }
  const magic = artifact.subarray(0, header).toString('ascii');
  if (magic === BACKUP_MAGIC_V2) {
    // ⭐ The streaming layout: the tag is the last 16 bytes.
    const iv = artifact.subarray(header, header + IV_LENGTH);
    const tag = artifact.subarray(artifact.length - TAG_LENGTH);
    const ciphertext = artifact.subarray(header + IV_LENGTH, artifact.length - TAG_LENGTH);
    const decipher = crypto.createDecipheriv(BACKUP_CIPHER, key, iv, { authTagLength: TAG_LENGTH });
    decipher.setAuthTag(tag);
    try {
      return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    } catch {
      throw new Error('backup_artifact_tampered');
    }
  }
  if (magic !== BACKUP_MAGIC) {
    throw new Error('backup_artifact_not_encrypted');
  }
  const iv = artifact.subarray(header, header + IV_LENGTH);
  const tag = artifact.subarray(header + IV_LENGTH, header + IV_LENGTH + TAG_LENGTH);
  const ciphertext = artifact.subarray(header + IV_LENGTH + TAG_LENGTH);
  const decipher = crypto.createDecipheriv(BACKUP_CIPHER, key, iv, { authTagLength: TAG_LENGTH });
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch {
    // ⛔ The tag does not match: the artifact was modified or the key
    //   is not the one of the backup.
    throw new Error('backup_artifact_tampered');
  }
}

/** ⭐ Build the manifest of a backup. */
export function buildManifest(input: {
  readonly database: string;
  readonly schemaVersion: string | null;
  readonly plain: Buffer;
  readonly artifact: Buffer;
  readonly key: Buffer;
  readonly dumpDurationMs: number;
  /** ⭐⭐ WAVE 05 (w5-4): the number of rows of every table. */
  readonly tableRowCounts?: Readonly<Record<string, number>>;
  /** ⭐⭐ WAVE 05 (w5-4): the source did not change during the copy. */
  readonly tableRowCountsStable?: boolean;
}): BackupManifest {
  const table_row_counts = { ...(input.tableRowCounts ?? {}) };
  return {
    manifest_version: BACKUP_MANIFEST_VERSION,
    created_at: new Date().toISOString(),
    database: input.database,
    schema_version: input.schemaVersion,
    plain_sha256: sha256(input.plain),
    artifact_sha256: sha256(input.artifact),
    plain_bytes: input.plain.length,
    artifact_bytes: input.artifact.length,
    cipher: BACKUP_CIPHER,
    key_fingerprint: keyFingerprint(input.key),
    dump_duration_ms: input.dumpDurationMs,
    table_row_counts,
    total_rows: totalRowCount(table_row_counts),
    table_row_counts_stable: input.tableRowCountsStable ?? true,
  };
}

/**
 * ⭐⭐ FOUNDATION BUILD 03 / PHASE 01 (M-72): the manifest of a
 *   STREAMING backup.
 * ⭐ The hashes and the sizes are measured while the content streams,
 *   so the manifest is built without ever holding the dump in memory.
 * ⭐⭐ WAVE 05 (w5-4): the number of rows of every table is part of
 *   the manifest, so the restore can prove the copy.
 */
export function buildStreamingManifest(input: {
  readonly database: string;
  readonly schemaVersion: string | null;
  readonly plainSha256: string;
  readonly artifactSha256: string;
  readonly plainBytes: number;
  readonly artifactBytes: number;
  readonly key: Buffer;
  readonly dumpDurationMs: number;
  /** ⭐⭐ WAVE 05 (w5-4): the number of rows of every table. */
  readonly tableRowCounts?: Readonly<Record<string, number>>;
  /** ⭐⭐ WAVE 05 (w5-4): the source did not change during the copy. */
  readonly tableRowCountsStable?: boolean;
}): BackupManifest {
  const table_row_counts = { ...(input.tableRowCounts ?? {}) };
  return {
    manifest_version: BACKUP_MANIFEST_VERSION,
    created_at: new Date().toISOString(),
    database: input.database,
    schema_version: input.schemaVersion,
    plain_sha256: input.plainSha256,
    artifact_sha256: input.artifactSha256,
    plain_bytes: input.plainBytes,
    artifact_bytes: input.artifactBytes,
    cipher: BACKUP_CIPHER,
    key_fingerprint: keyFingerprint(input.key),
    dump_duration_ms: input.dumpDurationMs,
    table_row_counts,
    total_rows: totalRowCount(table_row_counts),
    table_row_counts_stable: input.tableRowCountsStable ?? true,
  };
}

/** ⭐ The name of the manifest of an artifact. */
export function manifestPathOf(artifactPath: string): string {
  return `${artifactPath}.manifest.json`;
}
