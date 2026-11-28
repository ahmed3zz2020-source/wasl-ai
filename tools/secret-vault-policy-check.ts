// ============================================================
// WASL AI — wave 10 (w10-4) — the policy of the secret vault
// ------------------------------------------------------------
// ⭐⭐⭐ WHAT THIS FILE DOES
//   It reads the POLICY of the secret vault from the repository —
//   the abstract rules (the paths that are refused · the mode of the
//   file · the ceiling of the age of a key · the fingerprint of the
//   audit log) — and it proves two different things:
//     ⭐⭐⭐ the policy is COMPLETE (no axis of it is empty), and
//     ⭐⭐⭐ the CODE of the repository ENFORCES the part of it that
//          the code can enforce (the constants of the module of the
//          vault are read and compared with the policy).
//   ⭐⭐ It NEVER reads a vault: the policy stands on its own, so the
//     guard is green whether a vault exists on the machine or not.
//   ⭐⭐⭐ THE QUESTION THAT STAYS WITH THE OWNER
//     "Is there a vault?" is NOT the business of this tool. The tool
//     `tools/secret-vault.ts` keeps its exit code 2 and its state,
//     and the guard of the policy says nothing about it.
// ⭐⭐ THE POLICY LIVES IN THE DOCUMENT
//   `docs/wave10/operations/VAULT-POLICY.md` — the block between the
//   markers `VAULT-POLICY:BEGIN` and `VAULT-POLICY:END`, and the
//   JSON inside that block is the machine form of the policy.
// ⭐⭐⭐ THE THREE AXES OF THE POLICY (and the defect of each one)
//   ① the PATHS that are refused — the tree of the repository is one
//      of them ⇒ the defect is `policy_paths_not_refused`
//   ② the MODE of the file — 0600 and nothing wider ⇒ the defect
//      is `policy_mode_too_wide`
//   ③ the CEILING of the age of a key — a number of days, per key ⇒
//      ⇒ the defect is `policy_rotation_without_ceiling`
// ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT
//   0 = the policy is complete and the code enforces it
//   1 = the policy is incomplete (or the code does not enforce it)
//   2 = a bad call (a missing option, an unknown argument)
// ⛔ IT IS READ-ONLY: it reads two files and it prints.
// ⛔ It never writes the repository, never opens a network, never
//   opens a database and never reads a secret.
// ⛔ It uses the built-ins of Node only (no dependency).
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// ============================================================
// ⭐ The constants of the policy
// ============================================================

/** ⭐⭐⭐ The marker that opens the block of the policy. */
export const POLICY_BEGIN = 'VAULT-POLICY:BEGIN';

/** ⭐⭐⭐ The marker that closes the block of the policy. */
export const POLICY_END = 'VAULT-POLICY:END';

/** ⭐ The document that holds the policy (relative to the root of the repository). */
export const DEFAULT_POLICY_DOCUMENT = path.join(
  'docs',
  'wave10',
  'operations',
  'VAULT-POLICY.md',
);

/** ⭐⭐⭐ The version of the policy that this tool understands. */
export const POLICY_VERSION = 1;

/** ⭐⭐⭐ The mode of the file of the vault (and the widest mode that is accepted). */
export const VAULT_POLICY_MODE = 0o600;

/** ⭐⭐⭐ The biggest ceiling of the age of a key that this tool accepts (a year). */
export const MAX_CEILING_DAYS = 365;

/** ⭐⭐⭐ The unit of the ceiling of the age of a key. */
export const CEILING_UNIT = 'days';

/** ⭐⭐⭐ The path that the policy must refuse: the tree of the repository. */
export const REPOSITORY_TREE = 'repository_tree';

/** ⭐⭐⭐ The location that the policy must declare for the vault. */
export const OUTSIDE_THE_REPOSITORY = 'outside_the_repository';

/** ⭐⭐⭐ What the audit log of the vault may carry. */
export const FINGERPRINT_ONLY = 'fingerprint_only';

/** ⭐⭐⭐ The way a key is asked for (by its fingerprint, never by its text). */
export const BY_FINGERPRINT = 'fingerprint_not_value';

/** ⭐⭐⭐ The algorithm of the fingerprint that the policy declares. */
export const POLICY_FINGERPRINT_ALGORITHM = 'sha256';

/** ⭐⭐⭐ The number of the hexadecimal characters of the fingerprint. */
export const POLICY_FINGERPRINT_HEX_LENGTH = 64;

/** ⭐⭐⭐ The module of the vault that the policy says enforces it. */
export const VAULT_MODULE_PATH = path.join('server', 'config', 'secret-vault.ts');

/**
 * ⭐⭐⭐ THE CODES OF THE DEFECTS (stable ⇒ a report can be counted by them).
 * ⭐⭐ Every code names ONE thing that is missing or one thing that is wrong.
 */
export const VAULT_POLICY_CODES = Object.freeze({
  documentMissing: 'policy_document_missing',
  blockMissing: 'policy_block_missing',
  blockInvalid: 'policy_block_invalid',
  versionUnknown: 'policy_version_unknown',
  shapeInvalid: 'policy_shape_invalid',
  pathsNotRefused: 'policy_paths_not_refused',
  modeTooWide: 'policy_mode_too_wide',
  rotationWithoutCeiling: 'policy_rotation_without_ceiling',
  auditCarriesValue: 'policy_audit_carries_value',
  fingerprintNotRequired: 'policy_fingerprint_not_required',
  externalService: 'policy_external_service',
  keyInvalid: 'policy_key_invalid',
  sourceMissing: 'policy_source_missing',
  pathsNotEnforced: 'policy_paths_not_enforced',
  modeNotEnforced: 'policy_mode_not_enforced',
  modeMismatch: 'policy_mode_mismatch',
  fingerprintNotEnforced: 'policy_fingerprint_not_enforced',
  enforcementUnreadable: 'policy_enforcement_unreadable',
});

// ============================================================
// ⭐ The model
// ============================================================

/** ⭐⭐⭐ One defect of the policy (the code is the contract of the report). */
export interface PolicyDefect {
  /** ⭐ The code of the defect (it is one of the codes above). */
  readonly code: string;
  /** ⭐ The place of the policy that the defect is about. */
  readonly subject: string;
  /** ⭐ The sentence that says what is missing or what is wrong. */
  readonly detail: string;
}

/** ⭐⭐⭐ What the code of the repository enforces today. */
export interface EnforcedFacts {
  /** ⭐⭐ The mode of the file that the code writes. */
  readonly file_mode: number;
  /** ⭐⭐ The modes that the code accepts. */
  readonly accepted_modes: readonly number[];
  /** ⭐⭐ Does the code refuse a path that is inside the tree of the repository? */
  readonly inside_tree_refused: boolean;
  /** ⭐⭐ The algorithm of the fingerprint that the code proves. */
  readonly fingerprint_algorithm: string;
  /** ⭐⭐ The number of the hexadecimal characters of that fingerprint. */
  readonly fingerprint_hex_length: number;
  /** ⭐⭐ The name of the constant that carries the ceiling of the age of a key (null when there is none). */
  readonly age_ceiling_constant: string | null;
}

/** ⭐⭐⭐ The report of one run of the guard. */
export interface PolicyReport {
  /** ⭐ Is the policy complete and enforced? */
  readonly ok: boolean;
  /** ⭐ The root of the repository that was read. */
  readonly root: string;
  /** ⭐ The document that the policy was read from. */
  readonly policy_document: string;
  /** ⭐ The defects that were found (empty when the policy is sound). */
  readonly defects: readonly PolicyDefect[];
  /** ⭐⭐ The names of the keys that the policy governs. */
  readonly governed_keys: readonly string[];
  /** ⭐⭐ The ceiling of the age of a key that the policy declares (null when it declares none). */
  readonly ceiling_days: number | null;
  /** ⭐⭐ What the code enforces (null when the code could not be read). */
  readonly enforced: EnforcedFacts | null;
  /** ⭐⭐ The observations that are NOT defects (they are decisions of the owner). */
  readonly notes: readonly string[];
  /** ⭐⭐ The number of the checks that were made. */
  readonly checks: number;
}

// ============================================================
// ⭐ The small readers (every one of them refuses a wrong shape)
// ============================================================

/** ⭐ Is the value an object (and not an array and not null)? */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** ⭐ The value as a string (null when it is not a string). */
function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/** ⭐ The value as a number (null when it is not a number). */
function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** ⭐ The value as a boolean (null when it is not a boolean). */
function asBoolean(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

/** ⭐ The value as a list of strings (null when one of them is not a string). */
function asStringList(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') return null;
    out.push(item);
  }
  return out;
}

/** ⭐⭐⭐ The octal mode of a text ("0600" ⇒ 384) (null when it is not a mode). */
export function parseOctalMode(value: unknown): number | null {
  const text = asString(value);
  if (text === null) return null;
  const trimmed = text.trim();
  if (!/^[0-7]{3,4}$/.test(trimmed)) return null;
  return Number.parseInt(trimmed, 8);
}

/** ⭐⭐⭐ The mode as the text of it ("0600"). */
export function octalMode(mode: number): string {
  return mode.toString(8).padStart(4, '0');
}

/** ⭐⭐⭐ Is the mode wider than 0600 (a bit of the group or of the other)? */
export function isWideMode(mode: number): boolean {
  return (mode & 0o077) !== 0 || mode > VAULT_POLICY_MODE;
}

/** ⭐⭐⭐ Is the ceiling a real one (a whole number of days, inside the bound)? */
export function isRealCeiling(value: unknown): boolean {
  const days = asNumber(value);
  if (days === null) return false;
  if (!Number.isInteger(days)) return false;
  return days >= 1 && days <= MAX_CEILING_DAYS;
}

// ============================================================
// ⭐⭐⭐ THE CHECK OF THE POLICY (the pure half)
// ============================================================

/**
 * ⭐⭐⭐ Check the policy of the vault and return every defect that it holds.
 * ⭐⭐ The function is PURE: it reads nothing and it writes nothing.
 * ⭐⭐ A policy that holds no defect is COMPLETE, whatever the vault is.
 */
export function checkVaultPolicy(policy: unknown): readonly PolicyDefect[] {
  const defects: PolicyDefect[] = [];
  const add = (code: string, subject: string, detail: string): void => {
    defects.push({ code, subject, detail });
  };

  if (!isObject(policy)) {
    add(VAULT_POLICY_CODES.shapeInvalid, 'the policy', 'the policy is not an object');
    return defects;
  }

  const version = asNumber(policy['version']);
  if (version !== POLICY_VERSION) {
    add(
      VAULT_POLICY_CODES.versionUnknown,
      'the policy',
      `the version of the policy must be ${POLICY_VERSION} (it is ${version === null ? 'missing' : version})`,
    );
  }

  const vault = isObject(policy['vault']) ? policy['vault'] : undefined;
  if (vault === undefined) {
    add(VAULT_POLICY_CODES.shapeInvalid, 'vault', 'the policy has no object of the rules of the vault');
  } else {
    // ⭐⭐⭐ AXIS ① — the paths that are refused.
    const location = asString(vault['location']);
    if (location !== OUTSIDE_THE_REPOSITORY) {
      add(
        VAULT_POLICY_CODES.pathsNotRefused,
        'vault.location',
        `the vault must live ${OUTSIDE_THE_REPOSITORY} (the policy says ${location ?? 'nothing'})`,
      );
    }
    const refused = asStringList(vault['refuses_paths']);
    if (refused === null) {
      add(
        VAULT_POLICY_CODES.pathsNotRefused,
        'vault.refuses_paths',
        'the policy does not say which paths are refused',
      );
    } else if (!refused.includes(REPOSITORY_TREE)) {
      add(
        VAULT_POLICY_CODES.pathsNotRefused,
        'vault.refuses_paths',
        `the policy must refuse ${REPOSITORY_TREE} (it refuses ${refused.length === 0 ? 'nothing' : refused.join(', ')})`,
      );
    }

    // ⭐⭐⭐ AXIS ② — the mode of the file.
    const fileMode = parseOctalMode(vault['file_mode']);
    if (fileMode === null) {
      add(
        VAULT_POLICY_CODES.modeTooWide,
        'vault.file_mode',
        'the mode of the file of the vault is missing or is not an octal number',
      );
    } else if (fileMode !== VAULT_POLICY_MODE) {
      add(
        VAULT_POLICY_CODES.modeTooWide,
        'vault.file_mode',
        `the mode of the file of the vault must be ${octalMode(VAULT_POLICY_MODE)} (the policy says ${octalMode(fileMode)})`,
      );
    }
    const accepted = asStringList(vault['accepted_file_modes']);
    if (accepted === null) {
      add(
        VAULT_POLICY_CODES.modeTooWide,
        'vault.accepted_file_modes',
        'the policy does not say which modes are accepted',
      );
    } else {
      for (const item of accepted) {
        const mode = parseOctalMode(item);
        if (mode === null) {
          add(
            VAULT_POLICY_CODES.modeTooWide,
            'vault.accepted_file_modes',
            `the accepted mode ${item} is not an octal number`,
          );
          continue;
        }
        if (isWideMode(mode)) {
          add(
            VAULT_POLICY_CODES.modeTooWide,
            'vault.accepted_file_modes',
            `the accepted mode ${octalMode(mode)} is wider than ${octalMode(VAULT_POLICY_MODE)}`,
          );
        }
      }
    }

    // ⭐⭐⭐ The audit log carries the fingerprint only.
    const audit = isObject(vault['audit_log']) ? vault['audit_log'] : undefined;
    const carries = asString(audit?.['carries']);
    const recordsOld = asBoolean(audit?.['records_old_fingerprint']);
    if (carries !== FINGERPRINT_ONLY || recordsOld !== false) {
      add(
        VAULT_POLICY_CODES.auditCarriesValue,
        'vault.audit_log',
        `the audit log must carry ${FINGERPRINT_ONLY} and never the fingerprint of the old value (it carries ${carries ?? 'nothing'} and it records the old one: ${recordsOld === null ? 'missing' : String(recordsOld)})`,
      );
    }

    // ⭐⭐⭐ The key is asked for by its fingerprint.
    const fingerprint = isObject(vault['fingerprint']) ? vault['fingerprint'] : undefined;
    const askedBy = asString(fingerprint?.['asked_by']);
    if (askedBy !== BY_FINGERPRINT) {
      add(
        VAULT_POLICY_CODES.fingerprintNotRequired,
        'vault.fingerprint.asked_by',
        `the key must be asked for ${BY_FINGERPRINT} (the policy says ${askedBy ?? 'nothing'})`,
      );
    }
    const algorithm = asString(fingerprint?.['algorithm']);
    if (algorithm !== POLICY_FINGERPRINT_ALGORITHM) {
      add(
        VAULT_POLICY_CODES.fingerprintNotRequired,
        'vault.fingerprint.algorithm',
        `the algorithm of the fingerprint must be ${POLICY_FINGERPRINT_ALGORITHM} (the policy says ${algorithm ?? 'nothing'})`,
      );
    }
    const hexLength = asNumber(fingerprint?.['hex_length']);
    if (hexLength !== POLICY_FINGERPRINT_HEX_LENGTH) {
      add(
        VAULT_POLICY_CODES.fingerprintNotRequired,
        'vault.fingerprint.hex_length',
        `the fingerprint must hold ${POLICY_FINGERPRINT_HEX_LENGTH} hexadecimal characters (the policy says ${hexLength ?? 'nothing'})`,
      );
    }

    // ⭐⭐⭐ No service outside the machine of the operator.
    const external = asBoolean(vault['external_service']);
    if (external !== false) {
      add(
        VAULT_POLICY_CODES.externalService,
        'vault.external_service',
        `the vault must not call a service outside (the policy says ${external === null ? 'nothing' : String(external)})`,
      );
    }
  }

  // ⭐⭐⭐ AXIS ③ — the ceiling of the age of a key.
  const rotation = isObject(policy['rotation']) ? policy['rotation'] : undefined;
  const unit = asString(rotation?.['ceiling_unit']);
  if (unit !== CEILING_UNIT) {
    add(
      VAULT_POLICY_CODES.rotationWithoutCeiling,
      'rotation.ceiling_unit',
      `the ceiling must be counted in ${CEILING_UNIT} (the policy says ${unit ?? 'nothing'})`,
    );
  }
  const maxAge = asNumber(rotation?.['max_age_days']);
  if (!isRealCeiling(maxAge)) {
    add(
      VAULT_POLICY_CODES.rotationWithoutCeiling,
      'rotation.max_age_days',
      `the ceiling of the age of a key must be a whole number of days between 1 and ${MAX_CEILING_DAYS} (the policy says ${maxAge ?? 'nothing'})`,
    );
  }
  const everyKey = asBoolean(rotation?.['every_key_has_a_ceiling']);
  if (everyKey !== true) {
    add(
      VAULT_POLICY_CODES.rotationWithoutCeiling,
      'rotation.every_key_has_a_ceiling',
      'the policy must say that every key carries a ceiling of its age',
    );
  }

  // ⭐⭐⭐ Every key of the policy carries a ceiling of its own age.
  const keys = Array.isArray(policy['keys']) ? policy['keys'] : null;
  if (keys === null) {
    add(VAULT_POLICY_CODES.keyInvalid, 'keys', 'the policy does not list the keys it governs');
  } else if (keys.length === 0) {
    add(VAULT_POLICY_CODES.keyInvalid, 'keys', 'the policy governs no key');
  } else {
    const seen = new Set<string>();
    keys.forEach((key, index) => {
      const entry = isObject(key) ? key : undefined;
      const name = asString(entry?.['name']);
      if (name === null || !/^[A-Z][A-Z0-9_]*$/.test(name)) {
        add(
          VAULT_POLICY_CODES.keyInvalid,
          `keys[${index}].name`,
          `the name of a key must be a name of an environment variable (it is ${name ?? 'missing'})`,
        );
        return;
      }
      if (seen.has(name)) {
        add(
          VAULT_POLICY_CODES.keyInvalid,
          `keys[${index}].name`,
          `the key ${name} is listed twice`,
        );
        return;
      }
      seen.add(name);
      const ceiling = asNumber(entry?.['max_age_days']);
      if (!isRealCeiling(ceiling)) {
        add(
          VAULT_POLICY_CODES.rotationWithoutCeiling,
          `keys[${index}].max_age_days`,
          `the key ${name} has no ceiling of its age (it is ${ceiling ?? 'missing'})`,
        );
      }
    });
  }

  return defects;
}

// ============================================================
// ⭐⭐⭐ THE CROSS-CHECK (the policy against the code)
// ============================================================

/**
 * ⭐⭐⭐ Compare the policy with what the code of the repository enforces.
 * ⭐⭐ The function is PURE: it reads nothing and it writes nothing.
 * ⭐⭐ A difference between the policy and the code is a DEFECT ⇒
 * ⭐⭐ a policy that nobody enforces is a promise, not a rule.
 */
export function crossCheckEnforcement(
  policy: unknown,
  facts: EnforcedFacts,
): readonly PolicyDefect[] {
  const defects: PolicyDefect[] = [];
  const add = (code: string, subject: string, detail: string): void => {
    defects.push({ code, subject, detail });
  };

  const vault =
    isObject(policy) && isObject(policy['vault']) ? policy['vault'] : undefined;
  const policyMode = parseOctalMode(vault?.['file_mode']);
  if (policyMode !== null && policyMode !== facts.file_mode) {
    add(
      VAULT_POLICY_CODES.modeMismatch,
      'the mode of the file',
      `the policy says ${octalMode(policyMode)} and the code writes ${octalMode(facts.file_mode)}`,
    );
  }
  for (const mode of facts.accepted_modes) {
    if (isWideMode(mode)) {
      add(
        VAULT_POLICY_CODES.modeNotEnforced,
        'the accepted modes',
        `the code accepts the mode ${octalMode(mode)} and it is wider than ${octalMode(VAULT_POLICY_MODE)}`,
      );
    }
  }
  if (!facts.inside_tree_refused) {
    add(
      VAULT_POLICY_CODES.pathsNotEnforced,
      'the paths of the vault',
      'the code does not refuse a path that is inside the tree of the repository',
    );
  }
  const fingerprint =
    vault !== undefined && isObject(vault['fingerprint']) ? vault['fingerprint'] : undefined;
  const algorithm = asString(fingerprint?.['algorithm']);
  if (algorithm !== null && algorithm !== facts.fingerprint_algorithm) {
    add(
      VAULT_POLICY_CODES.fingerprintNotEnforced,
      'the algorithm of the fingerprint',
      `the policy says ${algorithm} and the code proves ${facts.fingerprint_algorithm}`,
    );
  }
  const hexLength = asNumber(fingerprint?.['hex_length']);
  if (hexLength !== null && hexLength !== facts.fingerprint_hex_length) {
    add(
      VAULT_POLICY_CODES.fingerprintNotEnforced,
      'the length of the fingerprint',
      `the policy says ${hexLength} and the code proves ${facts.fingerprint_hex_length}`,
    );
  }
  return defects;
}

// ============================================================
// ⭐ The reading of the document of the policy
// ============================================================

/** ⭐⭐⭐ The block of the document that holds the policy (null when it is absent). */
export function extractPolicyBlock(markdown: string): string | null {
  const lines = markdown.split(/\r?\n/);
  const begin = lines.findIndex((line) => line.includes(POLICY_BEGIN));
  if (begin < 0) return null;
  const end = lines.findIndex((line, index) => index > begin && line.includes(POLICY_END));
  if (end < 0) return null;
  return lines.slice(begin + 1, end).join('\n');
}

/** ⭐⭐⭐ The JSON inside the block of the policy (null when there is none). */
export function extractJsonBlock(block: string): string | null {
  const match = /```json\s*\n([\s\S]*?)```/.exec(block);
  return match ? (match[1] ?? null) : null;
}

/**
 * ⭐⭐⭐ Read the policy out of the document.
 * ⭐⭐ The document is the machine form of the policy ⇒ the tool
 * ⭐⭐ never has to guess what the rules are.
 */
export function parsePolicyDocument(
  markdown: string,
): { readonly ok: true; readonly policy: unknown } | {
  readonly ok: false;
  readonly code: string;
  readonly detail: string;
} {
  const block = extractPolicyBlock(markdown);
  if (block === null) {
    return {
      ok: false,
      code: VAULT_POLICY_CODES.blockMissing,
      detail: `the document has no block between the markers ${POLICY_BEGIN} and ${POLICY_END}`,
    };
  }
  const json = extractJsonBlock(block);
  if (json === null) {
    return {
      ok: false,
      code: VAULT_POLICY_CODES.blockInvalid,
      detail: 'the block of the policy holds no JSON',
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (error) {
    return {
      ok: false,
      code: VAULT_POLICY_CODES.blockInvalid,
      detail: `the JSON of the policy cannot be read (${String((error as Error)?.message ?? error)})`,
    };
  }
  return { ok: true, policy: parsed };
}

// ============================================================
// ⭐⭐⭐ The reading of the code that enforces the policy
// ============================================================

/**
 * ⭐⭐⭐ Read what the code of the repository enforces today.
 * ⭐⭐ The module of the vault is READ, never written ⇒ and it is
 * ⭐⭐ read from the root of the run ⇒ so the tool works in the
 * ⭐⭐ repository and in a copy of it.
 */
export async function readEnforcedFacts(root: string): Promise<EnforcedFacts> {
  const modulePath = path.join(root, VAULT_MODULE_PATH);
  const loaded = (await import(pathToFileURL(modulePath).href)) as Record<string, unknown>;
  const fileMode = asNumber(loaded['VAULT_FILE_MODE']);
  const acceptedModes = asNumberList(loaded['ALLOWED_VAULT_MODES']);
  const isInside = loaded['isInsideRepository'];
  const algorithm = asString(loaded['FINGERPRINT_ALGORITHM']);
  const hexLength = asNumber(loaded['FINGERPRINT_HEX_LENGTH']);
  if (fileMode === null || acceptedModes === null || algorithm === null || hexLength === null) {
    throw new Error(`the module of the vault does not hold its constants (${modulePath})`);
  }
  const refused =
    typeof isInside === 'function'
      ? (isInside as (target: string, base: string) => boolean)(
          path.join(root, '.local', 'vault.json'),
          root,
        )
      : false;
  const ageCeiling = Object.keys(loaded).find((name) => /MAX.*AGE|AGE.*MAX/.test(name)) ?? null;
  return {
    file_mode: fileMode,
    accepted_modes: acceptedModes,
    inside_tree_refused: refused,
    fingerprint_algorithm: algorithm,
    fingerprint_hex_length: hexLength,
    age_ceiling_constant: ageCeiling,
  };
}

/** ⭐⭐⭐ The value as a list of numbers (null when it is not one). */
function asNumberList(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  const out: number[] = [];
  for (const item of value) {
    if (typeof item !== 'number' || !Number.isFinite(item)) return null;
    out.push(item);
  }
  return out;
}

// ============================================================
// ⭐⭐⭐ THE RUN OF THE GUARD
// ============================================================

/** ⭐⭐⭐ The options of one run. */
export interface PolicyCheckOptions {
  /** ⭐ The root of the repository that is read. */
  readonly root: string;
  /** ⭐ The document of the policy (null ⇒ the default one of the root). */
  readonly policyDocument?: string | null;
}

/**
 * ⭐⭐⭐ Read the policy, check it, and compare it with the code.
 * ⭐⭐ The vault of the machine is NOT read and NOT needed.
 */
export async function runPolicyCheck(options: PolicyCheckOptions): Promise<PolicyReport> {
  const root = path.resolve(options.root);
  const document = path.resolve(
    options.policyDocument ?? path.join(root, DEFAULT_POLICY_DOCUMENT),
  );
  const defects: PolicyDefect[] = [];
  const notes: string[] = [];
  let policy: unknown = null;
  let governed: string[] = [];
  let ceiling: number | null = null;

  let markdown: string;
  try {
    markdown = fs.readFileSync(document, 'utf8');
  } catch {
    defects.push({
      code: VAULT_POLICY_CODES.documentMissing,
      subject: 'the document of the policy',
      detail: `the document of the policy cannot be read (${document})`,
    });
    return {
      ok: false,
      root,
      policy_document: document,
      defects,
      governed_keys: [],
      ceiling_days: null,
      enforced: null,
      notes,
      checks: 1,
    };
  }

  const parsed = parsePolicyDocument(markdown);
  if (!parsed.ok) {
    defects.push({ code: parsed.code, subject: 'the document of the policy', detail: parsed.detail });
    return {
      ok: false,
      root,
      policy_document: document,
      defects,
      governed_keys: [],
      ceiling_days: null,
      enforced: null,
      notes,
      checks: 1,
    };
  }
  policy = parsed.policy;

  const policyDefects = checkVaultPolicy(policy);
  defects.push(...policyDefects);

  if (isObject(policy)) {
    const keys = Array.isArray(policy['keys']) ? policy['keys'] : [];
    governed = keys
      .map((key) => (isObject(key) ? asString(key['name']) : null))
      .filter((name): name is string => name !== null);
    const rotation = isObject(policy['rotation']) ? policy['rotation'] : undefined;
    const maxAge = asNumber(rotation?.['max_age_days']);
    ceiling = maxAge !== null && isRealCeiling(maxAge) ? maxAge : null;
  }

  let facts: EnforcedFacts | null = null;
  try {
    facts = await readEnforcedFacts(root);
  } catch (error) {
    defects.push({
      code: VAULT_POLICY_CODES.enforcementUnreadable,
      subject: 'the code of the vault',
      detail: `the code of the vault cannot be read (${String((error as Error)?.message ?? error)})`,
    });
  }
  if (facts !== null) {
    defects.push(...crossCheckEnforcement(policy, facts));
    if (facts.age_ceiling_constant === null) {
      notes.push(
        'the policy declares a ceiling of the age of a key and the code of the vault does not enforce it yet (the decision of the owner)',
      );
    }
  }

  // ⭐⭐⭐ The sources of the policy must be on the disk (the trace of every rule).
  if (isObject(policy) && isObject(policy['sources'])) {
    for (const [name, value] of Object.entries(policy['sources'])) {
      const source = asString(value);
      if (source === null) {
        defects.push({
          code: VAULT_POLICY_CODES.sourceMissing,
          subject: `sources.${name}`,
          detail: 'the source of a rule of the policy is not a path',
        });
        continue;
      }
      if (!fs.existsSync(path.join(root, source))) {
        defects.push({
          code: VAULT_POLICY_CODES.sourceMissing,
          subject: `sources.${name}`,
          detail: `the source of a rule of the policy is not on the disk (${source})`,
        });
      }
    }
  }

  return {
    ok: defects.length === 0,
    root,
    policy_document: document,
    defects,
    governed_keys: governed,
    ceiling_days: ceiling,
    enforced: facts,
    notes,
    checks: policyDefects.length + (facts === null ? 0 : 1),
  };
}

/** ⭐⭐⭐ THE EXIT CODE IS THE CONTRACT. */
export function exitCodeFor(report: PolicyReport): number {
  return report.ok ? 0 : 1;
}

// ============================================================
// ⭐ The rendering — the lines the owner reads
// ============================================================

/** ⭐⭐⭐ The report as the lines of the terminal. */
export function renderReport(report: PolicyReport): string {
  const lines: string[] = [];
  lines.push('WASL AI — the policy of the secret vault (read-only)');
  lines.push('');
  lines.push(`  the policy: ${report.policy_document}`);
  lines.push(`  the root: ${report.root}`);
  lines.push(`  the state: ${report.ok ? 'complete' : 'incomplete'}`);
  lines.push(`  the keys it governs: ${report.governed_keys.length}`);
  lines.push(
    `  the ceiling of the age of a key: ${report.ceiling_days === null ? 'none' : `${report.ceiling_days} days`}`,
  );
  lines.push(`  the defects: ${report.defects.length}`);
  for (const defect of report.defects) {
    lines.push(`  ✗ ${defect.code} — ${defect.subject}: ${defect.detail}`);
  }
  for (const note of report.notes) {
    lines.push(`  · ${note}`);
  }
  lines.push('');
  lines.push('  the vault of the machine is NOT part of this check (the question of its existence is the decision of the owner)');
  lines.push('');
  return lines.join('\n');
}

// ============================================================
// ⭐ The command line
// ============================================================

const USAGE = [
  'usage: node --experimental-strip-types tools/secret-vault-policy-check.ts [--root <path>] [--policy <path>] [--json]',
  '',
  '  --root      the root of the repository (default: the parent of tools/)',
  '  --policy    the document that holds the policy (default: <root>/docs/wave10/operations/VAULT-POLICY.md)',
  '  --json      print the report as JSON (for a script that reads it)',
  '',
  '⛔ the command is READ-ONLY: it reads the policy and the code of the vault and it prints.',
  '⛔ the exit code is 0 a complete policy · 1 an incomplete policy · 2 a bad call.',
].join('\n');

/** ⭐⭐⭐ Run the guard and return the exit code. */
export async function main(argv: readonly string[]): Promise<number> {
  let root = path.resolve(import.meta.dirname, '..');
  let policyDocument: string | null = null;
  let asJson = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]!;
    if (argument === '--json') {
      asJson = true;
      continue;
    }
    if (argument === '--root' || argument === '--policy') {
      const value = argv[index + 1];
      if (value === undefined) {
        process.stderr.write(`vault_policy_bad_call: ${argument} needs a path\n`);
        return 2;
      }
      if (argument === '--root') root = path.resolve(value);
      else policyDocument = path.resolve(value);
      index += 1;
      continue;
    }
    if (argument === '--help' || argument === '-h') {
      process.stdout.write(`${USAGE}\n`);
      return 0;
    }
    process.stderr.write(`vault_policy_bad_call: unknown argument \`${argument}\`\n${USAGE}\n`);
    return 2;
  }

  const report = await runPolicyCheck({ root, policyDocument });
  const code = exitCodeFor(report);
  if (asJson) {
    process.stdout.write(`${JSON.stringify({ ...report, exit_code: code }, null, 2)}\n`);
  } else {
    process.stdout.write(renderReport(report));
  }
  return code;
}

/**
 * ⭐⭐⭐ Is this file the one the command ran?
 * ⭐⭐ The comparison goes through the REAL path of both sides ⇒
 * ⭐⭐ so the tool answers even when it is called by a link ⇒ ⭐⭐ and
 * ⭐⭐ it never answers when it is only imported.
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
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      process.stderr.write(`vault_policy_failed: ${String((error as Error)?.message ?? error)}\n`);
      process.exitCode = 2;
    },
  );
}
