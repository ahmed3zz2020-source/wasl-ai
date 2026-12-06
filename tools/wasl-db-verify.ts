// ============================================================
// WASL AI — FOUNDATION BUILD 02 — PHASE 02 (D-069) — M-69
// WAVE 05 (w5-4): the backup verification tool
// ------------------------------------------------------------
// ⭐ Verify a backup artifact without restoring it:
//   npm run db:verify -- <artifact file>
// ⭐ The tool answers three questions:
//     1) is the artifact intact (the hash of the encrypted file)?
//   2) is the clear text inside intact (the GCM tag and the hash)?
//   3) is the file private enough (the mode of the file)?
// ⭐⭐ WAVE 05 (w5-4): it answers two more:
//     4) does the manifest agree with the artifact (the fingerprint
//        of the key, the cipher, the hashes and the sizes)?
//     5) how many rows did the copy promise?
// ⛔ It never writes to the database and it never leaves the machine.
// ⛔ A manifest of an unknown version is REFUSED: a file this build
//   cannot read must never be reported as verified.
// ⛔ A backup that is not verified is not a backup: the drill of the
//   restore calls the same checks.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';

import {
  assertBackupPermissions,
  readBackupKey,
  verifyBackup,
} from './wasl-db-backup.ts';
import {
  manifestPathOf,
  normalizeManifest,
  type NormalizedManifest,
} from '../server/backup/cipher.ts';

export interface VerifyReport {
  readonly artifact: string;
  readonly manifest: string;
  readonly verified: boolean;
  readonly plainBytes: number;
  readonly keyFingerprint: string | null;
  readonly schemaVersion: string | null;
  readonly createdAt: string | null;
  readonly mode: string;
  /** ⭐⭐ WAVE 05: the version of the manifest. */
  readonly manifestVersion: number;
  /** ⭐⭐ WAVE 05: the database the copy was taken from. */
  readonly sourceDatabase: string | null;
  /** ⭐⭐ WAVE 05: the number of rows of every table of the copy. */
  readonly tableRowCounts: Readonly<Record<string, number>>;
  /** ⭐⭐ WAVE 05: the sum of the rows of the copy. */
  readonly totalRows: number | null;
}

export function runVerify(artifactFile: string): VerifyReport {
  const manifestFile = manifestPathOf(artifactFile);
  const { key } = readBackupKey();
  const verified = verifyBackup(artifactFile, manifestFile, key);
  assertBackupPermissions(artifactFile);
  const manifest: NormalizedManifest = normalizeManifest(
    JSON.parse(fs.readFileSync(manifestFile, 'utf8')) as unknown,
  );
  return {
    artifact: artifactFile,
    manifest: manifestFile,
    verified: true,
    plainBytes: verified.plainBytes,
    keyFingerprint: verified.manifest.key_fingerprint,
    schemaVersion: verified.manifest.schema_version,
    createdAt: verified.manifest.created_at,
    mode: (fs.statSync(artifactFile).mode & 0o777).toString(8),
    manifestVersion: manifest.manifest_version,
    sourceDatabase: manifest.database ?? null,
    tableRowCounts: manifest.table_row_counts,
    totalRows: manifest.total_rows,
  };
}

/**
 * ⭐⭐⭐ IS THIS FILE THE ONE THE COMMAND CALLED?
 * ⭐⭐⭐ The two paths are compared AFTER the real path of each one
 * ⭐⭐⭐ ⇒ the tool answers even when it is called through a link ⇒
 * ⭐⭐⭐ ⇒ (and a link is a normal way to call a tool) ⇒ ⇒ ⇒ and it
 * ⭐⭐⭐ never answers when it is only imported.
 */
export function isEntryPoint(entry: string | undefined = process.argv[1]): boolean {
  if (entry === undefined) return false;
  try {
    return fs.realpathSync(entry) === fs.realpathSync(import.meta.filename);
  } catch {
    return path.resolve(entry) === path.resolve(import.meta.filename);
  }
}

if (isEntryPoint()) {
  const artifact = process.argv[2];
  if (!artifact) {
    process.stderr.write('usage: npm run db:verify -- <artifact file>\n');
    process.exitCode = 1;
  } else {
    try {
      process.stdout.write(`${JSON.stringify(runVerify(artifact), null, 2)}\n`);
    } catch (error) {
      process.stderr.write(`verify failed: ${(error as Error).message}\n`);
      process.exitCode = 1;
    }
  }
}
