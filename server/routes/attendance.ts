import crypto from 'crypto';
import { Router } from 'express';
import { Attendance, type AttendanceStatus } from '../models/Attendance.js';
import { AttendanceQrSession } from '../models/AttendanceQrSession.js';
import { Student } from '../models/Student.js';
import { Classroom } from '../models/Classroom.js';
import { requireDb } from '../db.js';
import {
  authenticateJWT,
  getTeacherAssignedClassIds,
  requireRoles,
  type AuthRequest,
} from '../middleware/auth.js';
import { asString, escapeRegex, isValidObjectId } from '../utils/sanitize.js';

const router = Router();
router.use(requireDb, authenticateJWT, requireRoles('admin', 'teacher'));

const VALID_STATUSES: AttendanceStatus[] = ['Present', 'Absent', 'Late', 'Excused'];

export function isAttendanceLockedForTeacher(
  doc: { lockedForTeacher?: boolean; recordedBy?: unknown } | null | undefined,
  teacherUserId?: string
): boolean {
  if (!doc) return false;
  if (doc.lockedForTeacher === true) return true;
  if (doc.lockedForTeacher === false) return false;
  if (teacherUserId && String(doc.recordedBy || '') === String(teacherUserId)) return true;
  return false;
}

router.get('/', async (req: AuthRequest, res) => {
  try {
    const classId = asString(req.query?.classId);
    const date = asString(req.query?.date);

    if (!isValidObjectId(classId) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'Valid classId and date (YYYY-MM-DD) are required.' });
      return;
    }

    if (req.user?.role === 'teacher') {
      const assignedIds = await getTeacherAssignedClassIds(req.user);
      if (!assignedIds.includes(classId)) {
        res.status(403).json({ error: 'You are not assigned to this class.' });
        return;
      }
    }

    const doc = await Attendance.findOne({ classId, date }).lean();

    if (
      req.user?.role === 'teacher' &&
      doc &&
      isAttendanceLockedForTeacher(doc, String(req.user._id))
    ) {
      res.json({
        classId,
        date,
        alreadySaved: true,
        locked: true,
        lockedForTeacher: true,
        submittedAt: doc.submittedAt || doc.updatedAt || null,
        records: [],
      });
      return;
    }

    const students = await Student.find({ classId, status: 'Active' })
      .select('studentId fullName gender')
      .sort({ fullName: 1 })
      .lean();

    const recordMap = new Map<string, { status: AttendanceStatus; note: string }>();
    if (doc) {
      for (const r of doc.records) {
        recordMap.set(String(r.studentId), { status: r.status, note: r.note || '' });
      }
    }

    const rows = students.map((s) => {
      const existing = recordMap.get(String(s._id));
      return {
        studentId: String(s._id),
        studentCode: s.studentId,
        fullName: s.fullName,
        status: existing?.status || 'Present',
        note: existing?.note || '',
      };
    });

    res.json({
      classId,
      date,
      alreadySaved: Boolean(doc),
      locked: false,
      lockedForTeacher: Boolean(doc?.lockedForTeacher),
      submittedAt: doc?.submittedAt || null,
      records: rows,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load attendance.';
    res.status(500).json({ error: message });
  }
});

router.put('/', async (req: AuthRequest, res) => {
  try {
    const classId = asString(req.body?.classId);
    const date = asString(req.body?.date);
    const rawRecords = Array.isArray(req.body?.records) ? req.body.records : [];

    if (!isValidObjectId(classId) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'Valid classId and date (YYYY-MM-DD) are required.' });
      return;
    }

    const isTeacher = req.user?.role === 'teacher';
    if (isTeacher) {
      const assignedIds = await getTeacherAssignedClassIds(req.user!);
      if (!assignedIds.includes(classId)) {
        res.status(403).json({ error: 'You are not assigned to this class.' });
        return;
      }
    }

    const classroom = await Classroom.findById(classId);
    if (!classroom) {
      res.status(404).json({ error: 'Class not found.' });
      return;
    }

    const existing = await Attendance.findOne({ classId, date }).lean();
    if (isTeacher && existing && isAttendanceLockedForTeacher(existing, String(req.user?._id))) {
      res.status(403).json({
        error:
          'Attendance for this class and date has already been submitted and is locked. Contact the School Admin for changes.',
      });
      return;
    }

    const cleanedRecords: Array<{ studentId: string; status: AttendanceStatus; note: string }> = [];
    for (const item of rawRecords) {
      const sid = asString(item?.studentId);
      const status = asString(item?.status) as AttendanceStatus;
      const note = asString(item?.note);
      if (isValidObjectId(sid) && VALID_STATUSES.includes(status)) {
        cleanedRecords.push({ studentId: sid, status, note });
      }
    }

    const nextLocked = isTeacher ? true : Boolean(existing?.lockedForTeacher);
    const nextSubmittedAt = isTeacher ? new Date() : existing?.submittedAt || null;

    const saved = await Attendance.findOneAndUpdate(
      { classId, date },
      {
        classId,
        date,
        records: cleanedRecords,
        recordedBy: req.user?._id,
        lockedForTeacher: nextLocked,
        submittedAt: nextSubmittedAt,
      },
      { upsert: true, new: true, runValidators: true }
    );

    if (isTeacher) {
      res.json({
        classId,
        date,
        alreadySaved: true,
        locked: true,
        lockedForTeacher: true,
        submittedAt: saved.submittedAt || new Date(),
      });
      return;
    }

    res.json(saved);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to save attendance.';
    res.status(500).json({ error: message });
  }
});

router.patch('/unlock', requireRoles('admin'), async (req: AuthRequest, res) => {
  try {
    const classId = asString(req.body?.classId);
    const date = asString(req.body?.date);

    if (!isValidObjectId(classId) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'Valid classId and date (YYYY-MM-DD) are required.' });
      return;
    }

    const updated = await Attendance.findOneAndUpdate(
      { classId, date },
      { lockedForTeacher: false },
      { new: true }
    );
    if (!updated) {
      res.status(404).json({ error: 'Attendance record not found.' });
      return;
    }

    res.json({ ok: true, lockedForTeacher: false });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to unlock attendance.';
    res.status(500).json({ error: message });
  }
});

function parseScannedStudentCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 120) return '';
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { studentId?: unknown; id?: unknown };
      if (typeof parsed.studentId === 'string' && parsed.studentId.trim()) {
        return parsed.studentId.trim();
      }
      if (typeof parsed.id === 'string' && parsed.id.trim()) {
        return parsed.id.trim();
      }
    } catch {
      // Fall through to plain code handling
    }
  }
  const prefixes = ['DUGSIGA-STU:', 'DUGSIGA:', 'STU:'];
  const upper = trimmed.toUpperCase();
  for (const p of prefixes) {
    if (upper.startsWith(p) && p !== 'STU:') {
      return trimmed.slice(p.length).trim();
    }
  }
  return trimmed;
}

router.post('/scan', async (req: AuthRequest, res) => {
  try {
    const rawCode = asString(req.body?.code);
    const date = asString(req.body?.date);
    const filterClassId = asString(req.body?.classId);
    const requestedStatus = asString(req.body?.status, 'Present') as AttendanceStatus;
    const note = asString(req.body?.note, 'QR/Barcode Scan');

    const code = parseScannedStudentCode(rawCode);
    if (!code) {
      res.status(400).json({ error: 'Valid Student ID or QR code is required.' });
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'Valid date (YYYY-MM-DD) is required.' });
      return;
    }

    const scanStatus: AttendanceStatus = VALID_STATUSES.includes(requestedStatus)
      ? requestedStatus
      : 'Present';

    if (filterClassId && !isValidObjectId(filterClassId)) {
      res.status(400).json({ error: 'Invalid class filter ID.' });
      return;
    }

    const queryFilter = isValidObjectId(code)
      ? { $or: [{ _id: code }, { studentId: { $regex: `^${escapeRegex(code)}$`, $options: 'i' } }] }
      : { studentId: { $regex: `^${escapeRegex(code)}$`, $options: 'i' } };

    const student = await Student.findOne(queryFilter)
      .populate('classId', 'name academicYear')
      .lean();

    if (!student) {
      res.status(404).json({ error: `No student found matching ID "${code}".` });
      return;
    }

    if (student.status !== 'Active') {
      res.status(400).json({
        error: `${student.fullName} (${student.studentId}) has status "${student.status}" and is not Active.`,
      });
      return;
    }

    const cls = student.classId as unknown as { _id?: unknown; name?: string } | null;
    const studentClassId = String(cls?._id || student.classId || '');
    const studentClassName = cls?.name || '-';

    if (!isValidObjectId(studentClassId)) {
      res.status(400).json({ error: 'Student is not assigned to a valid class.' });
      return;
    }

    if (filterClassId && studentClassId !== filterClassId) {
      res.status(400).json({
        error: `${student.fullName} (${student.studentId}) belongs to "${studentClassName}", not the selected class filter.`,
      });
      return;
    }

    const isTeacher = req.user?.role === 'teacher';
    if (isTeacher) {
      const assignedIds = await getTeacherAssignedClassIds(req.user!);
      if (!assignedIds.includes(studentClassId)) {
        res.status(403).json({
          error: `You are not assigned to ${studentClassName} (${student.fullName}).`,
        });
        return;
      }
    }

    let doc = await Attendance.findOne({ classId: studentClassId, date });

    if (isTeacher && doc && isAttendanceLockedForTeacher(doc, String(req.user?._id))) {
      res.status(403).json({
        error: `Attendance for ${studentClassName} on ${date} is already locked. Contact the School Admin.`,
      });
      return;
    }

    let alreadyMarked = false;

    if (!doc) {
      const classStudents = await Student.find({ classId: studentClassId, status: 'Active' })
        .select('_id')
        .lean();

      const records = classStudents.map((s) => {
        const isTarget = String(s._id) === String(student._id);
        return {
          studentId: s._id,
          status: (isTarget ? scanStatus : 'Absent') as AttendanceStatus,
          note: isTarget ? note.slice(0, 120) : '',
        };
      });

      if (!records.some((r) => String(r.studentId) === String(student._id))) {
        records.push({
          studentId: student._id,
          status: scanStatus,
          note: note.slice(0, 120),
        });
      }

      doc = await Attendance.create({
        classId: studentClassId,
        date,
        records,
        recordedBy: req.user?._id,
        lockedForTeacher: false,
        submittedAt: null,
      });
    } else {
      const idx = doc.records.findIndex(
        (r) => String(r.studentId) === String(student._id)
      );

      if (idx >= 0) {
        if (doc.records[idx].status === scanStatus) {
          alreadyMarked = true;
        } else {
          doc.records[idx].status = scanStatus;
          doc.records[idx].note = note.slice(0, 120);
          doc.recordedBy = req.user?._id as typeof doc.recordedBy;
          await doc.save();
        }
      } else {
        doc.records.push({
          studentId: student._id,
          status: scanStatus,
          note: note.slice(0, 120),
        });
        doc.recordedBy = req.user?._id as typeof doc.recordedBy;
        await doc.save();
      }
    }

    const counts = { total: doc.records.length, present: 0, late: 0, absent: 0, excused: 0 };
    for (const r of doc.records) {
      if (r.status === 'Present') counts.present += 1;
      else if (r.status === 'Late') counts.late += 1;
      else if (r.status === 'Absent') counts.absent += 1;
      else if (r.status === 'Excused') counts.excused += 1;
    }

    res.json({
      ok: true,
      alreadyMarked,
      student: {
        _id: String(student._id),
        studentId: student.studentId,
        fullName: student.fullName,
        photoUrl: student.photoUrl || '',
        classId: studentClassId,
        className: studentClassName,
      },
      status: scanStatus,
      date,
      scannedAt: new Date().toISOString(),
      classSummary: counts,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to process attendance scan.';
    res.status(500).json({ error: message });
  }
});

router.get('/scan-summary', async (req: AuthRequest, res) => {
  try {
    const date = asString(req.query?.date);
    const classId = asString(req.query?.classId);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'Valid date (YYYY-MM-DD) is required.' });
      return;
    }

    const filter: Record<string, unknown> = { date };
    if (req.user?.role === 'teacher') {
      const assignedIds = await getTeacherAssignedClassIds(req.user);
      if (classId) {
        if (!assignedIds.includes(classId)) {
          res.status(403).json({ error: 'You are not assigned to this class.' });
          return;
        }
        filter.classId = classId;
      } else {
        filter.classId = { $in: assignedIds };
      }
    } else if (classId && isValidObjectId(classId)) {
      filter.classId = classId;
    }

    const docs = await Attendance.find(filter)
      .populate('classId', 'name')
      .lean();

    const visibleDocs =
      req.user?.role === 'teacher'
        ? docs.filter((d) => !isAttendanceLockedForTeacher(d, String(req.user?._id)))
        : docs;

    let present = 0;
    let late = 0;
    let absent = 0;
    let excused = 0;

    const classProgress = visibleDocs.map((d) => {
      const cls = d.classId as unknown as { _id?: unknown; name?: string } | null;
      let cPresent = 0;
      let cLate = 0;
      let cAbsent = 0;
      let cExcused = 0;
      for (const r of d.records) {
        if (r.status === 'Present') cPresent += 1;
        else if (r.status === 'Late') cLate += 1;
        else if (r.status === 'Absent') cAbsent += 1;
        else if (r.status === 'Excused') cExcused += 1;
      }
      present += cPresent;
      late += cLate;
      absent += cAbsent;
      excused += cExcused;

      return {
        classId: String(cls?._id || d.classId),
        className: cls?.name || '-',
        total: d.records.length,
        present: cPresent,
        late: cLate,
        absent: cAbsent,
        excused: cExcused,
      };
    });

    res.json({
      date,
      totals: {
        present,
        late,
        absent,
        excused,
        checkedIn: present + late,
      },
      classProgress,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load scan summary.';
    res.status(500).json({ error: message });
  }
});

router.get('/report', async (req: AuthRequest, res) => {
  try {
    const mode = req.query?.mode === 'daily' ? 'daily' : 'monthly';
    const classId = asString(req.query?.classId);
    const date = asString(req.query?.date);
    const month = asString(req.query?.month);

    const filter: Record<string, unknown> = {};

    if (req.user?.role === 'teacher') {
      const assignedIds = await getTeacherAssignedClassIds(req.user);
      if (classId) {
        if (!assignedIds.includes(classId)) {
          res.status(403).json({ error: 'You are not assigned to this class.' });
          return;
        }
        filter.classId = classId;
      } else {
        filter.classId = { $in: assignedIds };
      }
    } else if (classId && isValidObjectId(classId)) {
      filter.classId = classId;
    }

    if (mode === 'daily') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        res.status(400).json({ error: 'Valid date (YYYY-MM-DD) is required for daily report.' });
        return;
      }
      filter.date = date;
    } else {
      if (!/^\d{4}-\d{2}$/.test(month)) {
        res.status(400).json({ error: 'Valid month (YYYY-MM) is required for monthly report.' });
        return;
      }
      filter.date = { $regex: `^${month}` };
    }

    const rawAttendanceDocs = await Attendance.find(filter)
      .populate('classId', 'name')
      .sort({ date: -1 })
      .lean();

    let hiddenLockedSessions = 0;
    const attendanceDocs =
      req.user?.role === 'teacher'
        ? rawAttendanceDocs.filter((doc) => {
            if (isAttendanceLockedForTeacher(doc, String(req.user?._id))) {
              hiddenLockedSessions += 1;
              return false;
            }
            return true;
          })
        : rawAttendanceDocs;

    const studentFilter: Record<string, unknown> = {};
    if (filter.classId) {
      studentFilter.classId = filter.classId;
    }

    const students = await Student.find(studentFilter)
      .populate('classId', 'name')
      .sort({ fullName: 1 })
      .lean();

    const studentStats = new Map<
      string,
      {
        studentId: string;
        studentCode: string;
        fullName: string;
        className: string;
        Present: number;
        Absent: number;
        Late: number;
        Excused: number;
        totalDays: number;
      }
    >();

    for (const s of students) {
      const cls = s.classId as unknown as { name?: string } | null;
      studentStats.set(String(s._id), {
        studentId: String(s._id),
        studentCode: s.studentId,
        fullName: s.fullName,
        className: cls?.name || '-',
        Present: 0,
        Absent: 0,
        Late: 0,
        Excused: 0,
        totalDays: 0,
      });
    }

    let totalPresent = 0;
    let totalAbsent = 0;
    let totalLate = 0;
    let totalExcused = 0;

    for (const doc of attendanceDocs) {
      for (const rec of doc.records) {
        const entry = studentStats.get(String(rec.studentId));
        if (entry) {
          entry[rec.status] += 1;
          entry.totalDays += 1;
        }
        if (rec.status === 'Present') totalPresent += 1;
        if (rec.status === 'Absent') totalAbsent += 1;
        if (rec.status === 'Late') totalLate += 1;
        if (rec.status === 'Excused') totalExcused += 1;
      }
    }

    const rows = Array.from(studentStats.values()).map((r) => ({
      ...r,
      attendanceRate:
        r.totalDays > 0 ? Math.round(((r.Present + r.Late) / r.totalDays) * 1000) / 10 : 0,
    }));

    const grandTotal = totalPresent + totalAbsent + totalLate + totalExcused;

    res.json({
      mode,
      period: mode === 'daily' ? date : month,
      sessionsCount: attendanceDocs.length,
      hiddenLockedSessions,
      summary: {
        Present: totalPresent,
        Absent: totalAbsent,
        Late: totalLate,
        Excused: totalExcused,
        totalMarks: grandTotal,
        overallRate:
          grandTotal > 0 ? Math.round(((totalPresent + totalLate) / grandTotal) * 1000) / 10 : 0,
      },
      rows,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to generate attendance report.';
    res.status(500).json({ error: message });
  }
});

function generateShortCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return code;
}

async function formatQrSessionPayload(session: {
  _id: unknown;
  token: string;
  shortCode: string;
  classId: unknown;
  date: string;
  statusToMark: 'Present' | 'Late';
  active: boolean;
  expiresAt: Date | string;
  createdByName: string;
  checkins?: Array<{
    studentId: unknown;
    studentCode: string;
    fullName: string;
    checkedInAt: Date | string;
  }>;
}) {
  const cls = session.classId as unknown as { _id?: unknown; name?: string } | null;
  const classId = String(cls?._id || session.classId);
  const className = cls?.name || '-';
  const totalActiveStudents = await Student.countDocuments({ classId, status: 'Active' });

  const checkins = (session.checkins || [])
    .slice()
    .sort((a, b) => new Date(b.checkedInAt).getTime() - new Date(a.checkedInAt).getTime())
    .map((c) => ({
      studentId: String(c.studentId),
      studentCode: c.studentCode,
      fullName: c.fullName,
      checkedInAt: new Date(c.checkedInAt).toISOString(),
    }));

  return {
    _id: String(session._id),
    token: session.token,
    shortCode: session.shortCode,
    classId,
    className,
    date: session.date,
    statusToMark: session.statusToMark,
    active: Boolean(session.active && new Date(session.expiresAt).getTime() > Date.now()),
    expiresAt: new Date(session.expiresAt).toISOString(),
    createdByName: session.createdByName,
    totalStudents: totalActiveStudents,
    checkedInCount: checkins.length,
    checkins,
  };
}

router.post('/qr-session', async (req: AuthRequest, res) => {
  try {
    const classId = asString(req.body?.classId);
    const date = asString(req.body?.date);
    const statusToMark = req.body?.statusToMark === 'Late' ? 'Late' : 'Present';
    const rawDuration = Number(req.body?.durationMinutes);
    const durationMinutes =
      Number.isFinite(rawDuration) && rawDuration >= 5 && rawDuration <= 360
        ? Math.round(rawDuration)
        : 60;

    if (!isValidObjectId(classId) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'Valid classId and date (YYYY-MM-DD) are required.' });
      return;
    }

    const isTeacher = req.user?.role === 'teacher';
    if (isTeacher) {
      const assignedIds = await getTeacherAssignedClassIds(req.user!);
      if (!assignedIds.includes(classId)) {
        res.status(403).json({ error: 'You are not assigned to this class.' });
        return;
      }
    }

    const classroom = await Classroom.findById(classId).lean();
    if (!classroom) {
      res.status(404).json({ error: 'Class not found.' });
      return;
    }

    const existingAttendance = await Attendance.findOne({ classId, date }).lean();
    if (isTeacher && existingAttendance && isAttendanceLockedForTeacher(existingAttendance, String(req.user?._id))) {
      res.status(403).json({
        error: 'Attendance for this class and date has already been locked.',
      });
      return;
    }

    // Close any previous active sessions for this same class+date if status changes or forceNew is requested
    const forceNew = Boolean(req.body?.forceNew);
    const existingActive = await AttendanceQrSession.findOne({
      classId,
      date,
      active: true,
      expiresAt: { $gt: new Date() },
    })
      .populate('classId', 'name')
      .lean();

    if (existingActive && !forceNew && existingActive.statusToMark === statusToMark) {
      res.json(await formatQrSessionPayload(existingActive));
      return;
    }

    if (existingActive) {
      await AttendanceQrSession.updateMany(
        { classId, date, active: true },
        { active: false }
      );
    }

    const token = crypto.randomBytes(24).toString('hex');
    const shortCode = generateShortCode();
    const expiresAt = new Date(Date.now() + durationMinutes * 60 * 1000);

    const created = await AttendanceQrSession.create({
      token,
      shortCode,
      classId,
      date,
      statusToMark,
      active: true,
      expiresAt,
      createdBy: req.user!._id,
      createdByName: req.user!.name,
      checkins: [],
    });

    const populated = await AttendanceQrSession.findById(created._id)
      .populate('classId', 'name')
      .lean();

    res.status(201).json(await formatQrSessionPayload(populated!));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to start QR attendance session.';
    res.status(500).json({ error: message });
  }
});

router.get('/qr-session', async (req: AuthRequest, res) => {
  try {
    const classId = asString(req.query?.classId);
    const date = asString(req.query?.date);

    if (!isValidObjectId(classId) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'Valid classId and date (YYYY-MM-DD) are required.' });
      return;
    }

    if (req.user?.role === 'teacher') {
      const assignedIds = await getTeacherAssignedClassIds(req.user);
      if (!assignedIds.includes(classId)) {
        res.status(403).json({ error: 'You are not assigned to this class.' });
        return;
      }
    }

    const session = await AttendanceQrSession.findOne({
      classId,
      date,
      active: true,
      expiresAt: { $gt: new Date() },
    })
      .sort({ createdAt: -1 })
      .populate('classId', 'name')
      .lean();

    if (!session) {
      res.json({ session: null });
      return;
    }

    res.json({ session: await formatQrSessionPayload(session) });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load QR session.';
    res.status(500).json({ error: message });
  }
});

router.patch('/qr-session/:id/close', async (req: AuthRequest, res) => {
  try {
    const id = asString(req.params.id);
    if (!isValidObjectId(id)) {
      res.status(400).json({ error: 'Invalid session ID.' });
      return;
    }

    const session = await AttendanceQrSession.findById(id);
    if (!session) {
      res.status(404).json({ error: 'QR session not found.' });
      return;
    }

    if (req.user?.role === 'teacher') {
      const assignedIds = await getTeacherAssignedClassIds(req.user);
      if (!assignedIds.includes(String(session.classId))) {
        res.status(403).json({ error: 'You are not assigned to this class.' });
        return;
      }
    }

    session.active = false;
    await session.save();
    res.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to close QR session.';
    res.status(500).json({ error: message });
  }
});

export default router;
