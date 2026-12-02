import { Student } from '../models/Student.js';
import { User } from '../models/User.js';
import { AttendanceQrSession } from '../models/AttendanceQrSession.js';
import { SmsNotificationLog } from '../models/SmsNotificationLog.js';

const LEGACY_STU_PREFIX_REGEX = /^STU-\d{4}-(.+)$/i;

/**
 * Formats a positive integer student number using the 01-1000++ rule:
 * 1 -> "01", 9 -> "09", 10 -> "10", 99 -> "99", 100 -> "100", 1000 -> "1000", 1001 -> "1001"
 */
export function formatSequentialStudentId(num: number): string {
  const safe = Number.isFinite(num) && num >= 1 ? Math.floor(num) : 1;
  return String(safe).padStart(2, '0');
}

/**
 * Extracts a numeric student sequence if the ID is purely digits ("01", "105", "1000")
 * or a legacy STU-YYYY-XXX string whose prefix is being stripped.
 */
export function extractNumericStudentSequence(rawId: string): number | null {
  const clean = rawId.trim();
  if (/^\d+$/.test(clean)) {
    const parsed = Number.parseInt(clean, 10);
    return parsed >= 1 ? parsed : null;
  }
  const legacyMatch = clean.match(LEGACY_STU_PREFIX_REGEX);
  if (legacyMatch && /^\d+$/.test(legacyMatch[1].trim())) {
    const parsed = Number.parseInt(legacyMatch[1].trim(), 10);
    return parsed >= 1 ? parsed : null;
  }
  return null;
}

/**
 * Computes the next available 01-1000++ student ID given a set of existing IDs.
 */
export function computeNextSequentialStudentId(existingIds: Iterable<string>): string {
  const usedLower = new Set<string>();
  let maxSeq = 0;

  for (const raw of existingIds) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    usedLower.add(clean.toLowerCase());
    const num = extractNumericStudentSequence(clean);
    if (num !== null && num > maxSeq) {
      maxSeq = num;
    }
  }

  let candidate = maxSeq + 1;
  while (usedLower.has(formatSequentialStudentId(candidate).toLowerCase())) {
    candidate += 1;
  }
  return formatSequentialStudentId(candidate);
}

/**
 * Queries all existing students in MongoDB and returns the next available 01-1000++ ID.
 */
export async function getNextSequentialStudentIdFromDb(): Promise<string> {
  const docs = await Student.find({}, 'studentId').lean();
  return computeNextSequentialStudentId(docs.map((d) => String(d.studentId || '')));
}

let normalizationCompleted = false;
let normalizationInFlight: Promise<{ updatedCount: number }> | null = null;

/**
 * In-place migration: strips legacy "STU-YYYY-" prefix (e.g. "STU-2026-001" -> "01")
 * from existing students while keeping every student's _id and number intact.
 */
export async function normalizeLegacyStudentIds(force = false): Promise<{ updatedCount: number }> {
  if (normalizationCompleted && !force) {
    return { updatedCount: 0 };
  }
  if (normalizationInFlight) {
    return normalizationInFlight;
  }

  normalizationInFlight = (async () => {
    try {
      const legacyStudents = await Student.find({ studentId: LEGACY_STU_PREFIX_REGEX })
        .select('_id studentId')
        .lean();

      if (legacyStudents.length === 0) {
        normalizationCompleted = true;
        return { updatedCount: 0 };
      }

      const allStudents = await Student.find({}).select('studentId').lean();
      const occupiedLower = new Set<string>(
        allStudents.map((s) => String(s.studentId || '').trim().toLowerCase())
      );

      let updatedCount = 0;

      for (const stu of legacyStudents) {
        const oldId = String(stu.studentId || '').trim();
        const match = oldId.match(LEGACY_STU_PREFIX_REGEX);
        if (!match) continue;

        const rawSuffix = match[1].trim();
        if (!rawSuffix) continue;

        const candidates: string[] = [];
        if (/^\d+$/.test(rawSuffix)) {
          const parsed = Number.parseInt(rawSuffix, 10);
          if (parsed >= 1) {
            candidates.push(formatSequentialStudentId(parsed));
          }
        }
        if (!candidates.includes(rawSuffix)) {
          candidates.push(rawSuffix);
        }

        const chosen = candidates.find(
          (cand) => cand.toLowerCase() !== oldId.toLowerCase() && !occupiedLower.has(cand.toLowerCase())
        );

        if (!chosen) continue;

        const res = await Student.updateOne(
          { _id: stu._id, studentId: oldId },
          { $set: { studentId: chosen } }
        );

        if (res.modifiedCount > 0) {
          occupiedLower.delete(oldId.toLowerCase());
          occupiedLower.add(chosen.toLowerCase());
          updatedCount += 1;

          // Keep linked student User login username synced if it matched the old ID
          const newUsername = chosen.toLowerCase();
          const usernameTaken = await User.exists({
            username: newUsername,
            studentRef: { $ne: stu._id },
          });
          if (!usernameTaken) {
            await User.updateMany(
              { studentRef: stu._id, username: oldId.toLowerCase() },
              { $set: { username: newUsername } }
            );
          }

          await Promise.all([
            AttendanceQrSession.updateMany(
              { 'checkins.studentId': stu._id },
              { $set: { 'checkins.$[elem].studentCode': chosen } },
              { arrayFilters: [{ 'elem.studentId': stu._id }] }
            ),
            SmsNotificationLog.updateMany(
              { studentId: stu._id },
              { $set: { studentCode: chosen } }
            ),
          ]);
        }
      }

      normalizationCompleted = true;
      return { updatedCount };
    } finally {
      normalizationInFlight = null;
    }
  })();

  return normalizationInFlight;
}
