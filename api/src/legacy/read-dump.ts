import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import mongoose from 'mongoose';
import type { LegacyAttendance, LegacyUser } from './legacy-types.js';

const USERS_FILE = 'users.bson';
const ATTENDANCES_FILE = 'attendances.bson';
/** Bytes of the int32 length that starts every BSON document. */
const BSON_LENGTH_BYTES = 4;

/** Reads every document of a mongodump .bson file (documents stored back to back). */
export function readBsonFile<T>(file: string): T[] {
  const buffer = readFileSync(file);
  const docs: T[] = [];
  for (let offset = 0; offset + BSON_LENGTH_BYTES <= buffer.length; ) {
    const length = buffer.readInt32LE(offset);
    if (length <= 0 || offset + length > buffer.length) throw new Error(`${file} is truncated or not a BSON dump`);
    docs.push(mongoose.mongo.BSON.deserialize(buffer.subarray(offset, offset + length)) as T);
    offset += length;
  }
  return docs;
}

/**
 * The folder holding users.bson and attendances.bson: the given folder itself or one
 * level below it, so both `dump/` and `dump/repa/` work.
 */
export function findDumpFolder(root: string): string {
  const hasBoth = (dir: string) => existsSync(join(dir, USERS_FILE)) && existsSync(join(dir, ATTENDANCES_FILE));
  if (hasBoth(root)) return root;
  const candidates = readdirSync(root)
    .map((name) => join(root, name))
    .filter((dir) => statSync(dir).isDirectory() && hasBoth(dir));
  if (candidates.length === 1) return candidates[0]!;
  if (candidates.length > 1) throw new Error(`Several dumps found in ${root}; pass one of: ${candidates.join(', ')}`);
  throw new Error(`No ${USERS_FILE} and ${ATTENDANCES_FILE} found in ${root} or its subfolders`);
}

export interface LegacyDump {
  folder: string;
  users: LegacyUser[];
  attendances: LegacyAttendance[];
}

export function readLegacyDump(root: string): LegacyDump {
  const folder = findDumpFolder(root);
  return {
    folder,
    users: readBsonFile<LegacyUser>(join(folder, USERS_FILE)),
    attendances: readBsonFile<LegacyAttendance>(join(folder, ATTENDANCES_FILE)),
  };
}
