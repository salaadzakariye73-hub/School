import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import { config } from '../config.js';
import { requireDb } from '../db.js';
import { Attendance, type AttendanceStatus } from '../models/Attendance.js';
import { AttendanceQrSession } from '../models/AttendanceQrSession.js';
import { SchoolSettings } from '../models/SchoolSettings.js';
import { Student } from '../models/Student.js';
import { asString, isValidObjectId } from '../utils/sanitize.js';

const router = Router();
router.use(requireDb);

const CHECKIN_COOKIE_NAME = 'dugsiga_checkin_dev';

function parseCookies(req: Request): Record<string, string> {
  const raw = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function signDeviceToken(rawId: string): string {
  const sig = crypto
    .createHmac('sha256', config.jwtSecret)
    .update(`qr-checkin-dev:${rawId}`)
    .digest('hex');
  return `${rawId}.${sig}`;
}

function verifySignedDeviceToken(signed: string | undefined): string | null {
  if (!signed || typeof signed !== 'string') return null;
  const dot = signed.indexOf('.');
  if (dot <= 0) return null;
  const rawId = signed.slice(0, dot);
  const sig = signed.slice(dot + 1);
  if (!/^[a-f0-9]{16,64}$/i.test(rawId) || !/^[a-f0-9]{64}$/i.test(sig)) return null;
  const expected = crypto
    .createHmac('sha256', config.jwtSecret)
    .update(`qr-checkin-dev:${rawId}`)
    .digest('hex');
  const a = Buffer.from(sig, 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length) return null;
  return crypto.timingSafeEqual(a, b) ? rawId : null;
}

function hashToken(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex');
}

function setDeviceLockCookie(res: Response, signedValue: string): void {
  const maxAgeSeconds = 24 * 60 * 60;
  res.setHeader(
    'Set-Cookie',
    `${CHECKIN_COOKIE_NAME}=${encodeURIComponent(
      signedValue
    )}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

async function findSessionByTokenOrCode(rawTokenOrCode: string) {
  const cleaned = asString(rawTokenOrCode).trim();
  if (!cleaned || cleaned.length > 100) return null;

  if (/^[A-Za-z0-9]{5,10}$/.test(cleaned)) {
    return AttendanceQrSession.findOne({
      shortCode: cleaned.toUpperCase(),
      active: true,
      expiresAt: { $gt: new Date() },
    })
      .populate('classId', 'name academicYear')
      .lean();
  }

  return AttendanceQrSession.findOne({ token: cleaned })
    .populate('classId', 'name academicYear')
    .lean();
}

router.get('/:tokenOrCode', async (req, res) => {
  try {
    const tokenOrCode = asString(req.params.tokenOrCode);
    const deviceId = asString(req.headers['x-device-id'] || req.query?.deviceId).slice(0, 120);

    const session = await findSessionByTokenOrCode(tokenOrCode);
    if (!session) {
      res.status(404).json({ error: 'QR check-in session not found or has expired.' });
      return;
    }

    const cookies = parseCookies(req);
    const verifiedCookieRaw = verifySignedDeviceToken(cookies[CHECKIN_COOKIE_NAME]);
    const cookieTokenHash = verifiedCookieRaw ? hashToken(verifiedCookieRaw) : '';

    const cls = session.classId as unknown as {
      _id?: unknown;
      name?: string;
      academicYear?: string;
    } | null;
    const classId = String(cls?._id || session.classId);
    const className = cls?.name || '-';

    const isExpired = new Date(session.expiresAt).getTime() <= Date.now();
    const isActive = Boolean(session.active && !isExpired);

    const [students, attendanceDoc, sameDaySessions, settings] = await Promise.all([
      Student.find({ classId, status: 'Active' })
        .select('_id studentId fullName')
        .sort({ fullName: 1 })
        .lean(),
      Attendance.findOne({ classId, date: session.date }).lean(),
      AttendanceQrSession.find({ classId, date: session.date })
        .select('checkins')
        .lean(),
      SchoolSettings.findOne().select('schoolName').lean(),
    ]);

    const lockedForTeacher = Boolean(attendanceDoc?.lockedForTeacher);

    const checkedInIds = new Set<string>();
    let deviceLockEntry: { fullName: string; studentCode: string } | null = null;

    if (attendanceDoc) {
      for (const r of attendanceDoc.records) {
        if (r.status === 'Present' || r.status === 'Late') {
          checkedInIds.add(String(r.studentId));
        }
      }
    }

    for (const sDoc of sameDaySessions) {
      for (const entry of sDoc.checkins || []) {
        checkedInIds.add(String(entry.studentId));
        if (
          !deviceLockEntry &&
          ((deviceId && entry.deviceId === deviceId) ||
            (cookieTokenHash && entry.cookieTokenHash === cookieTokenHash))
        ) {
          deviceLockEntry = {
            fullName: entry.fullName,
            studentCode: entry.studentCode,
          };
        }
      }
    }

    res.json({
      sessionId: String(session._id),
      token: session.token,
      shortCode: session.shortCode,
      schoolName: settings?.schoolName || 'Dugsiga',
      classId,
      className,
      date: session.date,
      statusToMark: session.statusToMark,
      active: isActive && !lockedForTeacher,
      expired: isExpired,
      closed: !session.active || lockedForTeacher,
      expiresAt: session.expiresAt,
      alreadyCheckedInFromThisDevice: Boolean(deviceLockEntry),
      deviceCheckedInStudent: deviceLockEntry,
      students: students.map((st) => ({
        _id: String(st._id),
        studentCode: st.studentId,
        fullName: st.fullName,
        checkedIn: checkedInIds.has(String(st._id)),
      })),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load check-in session.';
    res.status(500).json({ error: message });
  }
});

router.post('/:tokenOrCode', async (req, res) => {
  try {
    const tokenOrCode = asString(req.params.tokenOrCode);
    const studentId = asString(req.body?.studentId);
    const deviceId = asString(req.body?.deviceId).slice(0, 120);

    if (!isValidObjectId(studentId)) {
      res.status(400).json({ error: 'Please select your name from the student list.' });
      return;
    }

    if (!deviceId || deviceId.length < 8) {
      res.status(400).json({ error: 'Valid device identifier is required.' });
      return;
    }

    const session = await findSessionByTokenOrCode(tokenOrCode);
    if (!session) {
      res.status(404).json({ error: 'QR check-in session not found or has expired.' });
      return;
    }

    if (!session.active || new Date(session.expiresAt).getTime() <= Date.now()) {
      res.status(410).json({
        error: 'This QR attendance session is closed or expired.',
      });
      return;
    }

    const cls = session.classId as unknown as { _id?: unknown; name?: string } | null;
    const classId = String(cls?._id || session.classId);
    const className = cls?.name || '-';

    const existingAttendance = await Attendance.findOne({ classId, date: session.date }).lean();
    if (existingAttendance?.lockedForTeacher) {
      res.status(403).json({
        error: 'Attendance for this class and date has already been finalized and locked.',
      });
      return;
    }

    const student = await Student.findOne({
      _id: studentId,
      classId,
      status: 'Active',
    }).lean();

    if (!student) {
      res.status(404).json({
        error: 'Selected student was not found as an Active student in this class.',
      });
      return;
    }

    const cookies = parseCookies(req);
    const existingCookieRaw = verifySignedDeviceToken(cookies[CHECKIN_COOKIE_NAME]);
    const incomingCookieHash = existingCookieRaw ? hashToken(existingCookieRaw) : '';
    const finalCookieRaw = existingCookieRaw || crypto.randomBytes(24).toString('hex');
    const finalCookieHash = hashToken(finalCookieRaw);

    // 1) Cross-session check for same class + date: block device OR duplicate student
    const sameDaySessions = await AttendanceQrSession.find({
      classId,
      date: session.date,
    })
      .select('checkins')
      .lean();

    for (const sDoc of sameDaySessions) {
      for (const entry of sDoc.checkins || []) {
        if (
          entry.deviceId === deviceId ||
          (incomingCookieHash && entry.cookieTokenHash === incomingCookieHash)
        ) {
          setDeviceLockCookie(res, signDeviceToken(finalCookieRaw));
          res.status(403).json({
            code: 'DEVICE_ALREADY_USED',
            checkedInStudentName: entry.fullName,
            error: `This device has already checked in (${entry.fullName}). Only one student per device is allowed.`,
          });
          return;
        }
        if (String(entry.studentId) === String(student._id)) {
          res.status(409).json({
            code: 'STUDENT_ALREADY_MARKED',
            error: `${student.fullName} has already been marked present for this class today.`,
          });
          return;
        }
      }
    }

    if (existingAttendance) {
      const existingRec = existingAttendance.records.find(
        (r) => String(r.studentId) === String(student._id)
      );
      if (existingRec && (existingRec.status === 'Present' || existingRec.status === 'Late')) {
        res.status(409).json({
          code: 'STUDENT_ALREADY_MARKED',
          error: `${student.fullName} has already been marked ${existingRec.status} today.`,
        });
        return;
      }
    }

    // 2) Atomic push to prevent concurrent double-tick race condition from same device or student
    const atomicFilter: Record<string, unknown> = {
      _id: session._id,
      active: true,
      expiresAt: { $gt: new Date() },
      'checkins.studentId': { $ne: student._id },
      'checkins.deviceId': { $ne: deviceId },
    };
    if (incomingCookieHash) {
      atomicFilter['checkins.cookieTokenHash'] = { $ne: incomingCookieHash };
    }

    const updatedSession = await AttendanceQrSession.findOneAndUpdate(
      atomicFilter,
      {
        $push: {
          checkins: {
            studentId: student._id,
            studentCode: student.studentId,
            fullName: student.fullName,
            deviceId,
            cookieTokenHash: finalCookieHash,
            checkedInAt: new Date(),
          },
        },
      },
      { new: true }
    );

    if (!updatedSession) {
      res.status(409).json({
        code: 'CHECKIN_REJECTED',
        error:
          'Check-in rejected: either this device already marked a student or this student is already checked in.',
      });
      return;
    }

    // 3) Sync with Attendance sheet for (classId, date)
    const doc = await Attendance.findOne({ classId, date: session.date });
    const markStatus = session.statusToMark as AttendanceStatus;

    if (!doc) {
      const classStudents = await Student.find({ classId, status: 'Active' })
        .select('_id')
        .lean();
      const records = classStudents.map((s) => {
        const isTarget = String(s._id) === String(student._id);
        return {
          studentId: s._id,
          status: (isTarget ? markStatus : 'Absent') as AttendanceStatus,
          note: isTarget ? 'Student QR Self Check-in' : '',
        };
      });
      await Attendance.create({
        classId,
        date: session.date,
        records,
        recordedBy: session.createdBy,
        lockedForTeacher: false,
        submittedAt: null,
      });
    } else {
      const idx = doc.records.findIndex((r) => String(r.studentId) === String(student._id));
      if (idx >= 0) {
        doc.records[idx].status = markStatus;
        doc.records[idx].note = 'Student QR Self Check-in';
      } else {
        doc.records.push({
          studentId: student._id,
          status: markStatus,
          note: 'Student QR Self Check-in',
        });
      }
      await doc.save();
    }

    setDeviceLockCookie(res, signDeviceToken(finalCookieRaw));

    res.json({
      ok: true,
      student: {
        _id: String(student._id),
        studentCode: student.studentId,
        fullName: student.fullName,
        className,
      },
      status: markStatus,
      date: session.date,
      checkedInAt: new Date().toISOString(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to complete check-in.';
    res.status(500).json({ error: message });
  }
});

export default router;
