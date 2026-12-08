import { Router } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { config } from '../config.js';
import { User, type IUser, type UserRole } from '../models/User.js';
import { Student } from '../models/Student.js';
import { Teacher } from '../models/Teacher.js';
import { TeacherEmailVerification } from '../models/TeacherEmailVerification.js';
import { getOrCreateSettings } from '../models/SchoolSettings.js';
import { connectDB, getLastDbError, isDbConfigured, isDbConnected, requireDb } from '../db.js';
import { authenticateJWT, signToken, type AuthRequest } from '../middleware/auth.js';
import { asOptionalString, asString, escapeRegex } from '../utils/sanitize.js';
import {
  isResendConfigured,
  maskEmailAddress,
  sendTeacherVerificationEmail,
} from '../services/emailService.js';

const router = Router();
const VALID_ROLES: UserRole[] = ['admin', 'teacher', 'student', 'parent', 'accountant'];
const TEACHER_VERIFY_PURPOSE = 'teacher_email_verify';
const VERIFICATION_TTL_SECONDS = 600;
const MAX_VERIFICATION_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 30_000;

interface TeacherChallengePayload {
  userId: string;
  challengeId: string;
  purpose: string;
}

function hashVerificationCode(challengeId: string, code: string): string {
  return crypto
    .createHmac('sha256', config.jwtSecret)
    .update(`${challengeId}:${code}`)
    .digest('hex');
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signTeacherChallengeToken(userId: string, challengeId: string): string {
  return jwt.sign(
    { userId, challengeId, purpose: TEACHER_VERIFY_PURPOSE },
    config.jwtSecret,
    { expiresIn: VERIFICATION_TTL_SECONDS }
  );
}

async function resolveTeacherEmail(user: IUser): Promise<string | null> {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const directEmail = (user.email || '').trim().toLowerCase();
  if (directEmail && emailRegex.test(directEmail)) {
    return directEmail;
  }

  if (user.teacherRef) {
    const teacher = await Teacher.findById(user.teacherRef).select('email').lean();
    const linkedEmail = (teacher?.email || '').trim().toLowerCase();
    if (linkedEmail && emailRegex.test(linkedEmail)) {
      return linkedEmail;
    }
  }

  return null;
}

router.get('/status', async (_req, res) => {
  const configured = isDbConfigured();
  if (!configured) {
    res.json({
      dbConfigured: false,
      dbConnected: false,
      dbError: 'MONGODB_URI is not configured.',
      needsSetup: false,
    });
    return;
  }

  let connected = isDbConnected();
  if (!connected) {
    connected = await connectDB();
  }

  if (!connected) {
    res.json({
      dbConfigured: true,
      dbConnected: false,
      dbError: getLastDbError() || 'Failed to connect to MongoDB Atlas.',
      needsSetup: false,
    });
    return;
  }

  const userCount = await User.countDocuments();
  res.json({
    dbConfigured: true,
    dbConnected: true,
    dbError: null,
    needsSetup: userCount === 0,
  });
});

router.post('/setup', requireDb, async (req, res) => {
  try {
    const existingCount = await User.countDocuments();
    if (existingCount > 0) {
      res.status(403).json({
        error: 'Initial admin setup is locked because an account already exists.',
      });
      return;
    }

    const schoolName = asString(req.body?.schoolName);
    const name = asString(req.body?.name);
    const username = asOptionalString(req.body?.username)?.toLowerCase();
    const email = asString(req.body?.email).toLowerCase();
    const password = asString(req.body?.password);

    if (!name || !email || !password) {
      res.status(400).json({ error: 'Name, email, and password are required.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const adminUser = await User.create({
      name,
      username: username || undefined,
      email,
      passwordHash,
      role: 'admin',
      active: true,
    });

    const settings = await getOrCreateSettings();
    if (schoolName) {
      settings.schoolName = schoolName;
      await settings.save();
    }

    const token = signToken(adminUser);
    res.status(201).json({
      token,
      user: {
        _id: adminUser._id,
        name: adminUser.name,
        username: adminUser.username,
        email: adminUser.email,
        role: adminUser.role,
        teacherRef: adminUser.teacherRef,
        studentRef: adminUser.studentRef,
      },
      settings,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to complete admin setup.';
    res.status(500).json({ error: message });
  }
});

router.post('/login', requireDb, async (req, res) => {
  try {
    const rawIdentifier = asString(req.body?.identifier) || asString(req.body?.email) || asString(req.body?.username);
    const identifier = rawIdentifier.toLowerCase();
    const password = asString(req.body?.password);
    const expectedRole = asOptionalString(req.body?.expectedRole) as UserRole | undefined;

    if (!identifier || !password) {
      res.status(400).json({ error: 'Username / Email / Student ID and password are required.' });
      return;
    }

    let user = await User.findOne({
      $or: [{ email: identifier }, { username: identifier }],
    });

    // Also allow student login by Student.studentId if linked via studentRef
    if (!user) {
      const matchedStudent = await Student.findOne({
        studentId: new RegExp(`^${escapeRegex(rawIdentifier)}$`, 'i'),
      }).select('_id');
      if (matchedStudent) {
        user = await User.findOne({ studentRef: matchedStudent._id });
      }
    }

    if (!user) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    if (expectedRole && VALID_ROLES.includes(expectedRole) && user.role !== expectedRole) {
      res.status(403).json({
        error: `This account does not belong to the selected ${expectedRole} portal. Please select the correct login tab.`,
      });
      return;
    }

    if (!user.active) {
      res.status(403).json({ error: 'Your account has been deactivated by the School Admin.' });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    const settings = await getOrCreateSettings();

    if (user.role === 'teacher') {
      const targetEmail = await resolveTeacherEmail(user);
      if (!targetEmail) {
        res.status(400).json({
          error:
            'No Gmail/email address is registered on this teacher account. Ask the School Admin to add your email address first.',
        });
        return;
      }

      if (!isResendConfigured()) {
        res.status(503).json({
          error:
            'Email verification service (Resend) is not configured on the server. Please set RESEND_API_KEY and RESEND_FROM_EMAIL.',
        });
        return;
      }

      await TeacherEmailVerification.deleteMany({ userId: user._id, used: false });

      const challengeId = new mongoose.Types.ObjectId();
      const code = String(crypto.randomInt(100000, 1000000));
      const codeHash = hashVerificationCode(String(challengeId), code);
      const expiresAt = new Date(Date.now() + VERIFICATION_TTL_SECONDS * 1000);

      await TeacherEmailVerification.create({
        _id: challengeId,
        userId: user._id,
        email: targetEmail,
        codeHash,
        attempts: 0,
        lastSentAt: new Date(),
        expiresAt,
        used: false,
      });

      try {
        await sendTeacherVerificationEmail({
          toEmail: targetEmail,
          teacherName: user.name,
          schoolName: settings.schoolName || 'Dugsiga SMS',
          code,
          expiresMinutes: Math.round(VERIFICATION_TTL_SECONDS / 60),
        });
      } catch (emailErr: unknown) {
        await TeacherEmailVerification.deleteOne({ _id: challengeId });
        const emailMsg =
          emailErr instanceof Error ? emailErr.message : 'Failed to deliver verification email.';
        res.status(502).json({ error: emailMsg });
        return;
      }

      const challengeToken = signTeacherChallengeToken(String(user._id), String(challengeId));
      res.json({
        requiresEmailVerification: true,
        challengeToken,
        maskedEmail: maskEmailAddress(targetEmail),
        expiresInSeconds: VERIFICATION_TTL_SECONDS,
      });
      return;
    }

    const token = signToken(user);

    res.json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role,
        teacherRef: user.teacherRef,
        studentRef: user.studentRef,
        childrenRefs: user.childrenRefs || [],
      },
      settings,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Login failed.';
    res.status(500).json({ error: message });
  }
});

router.post('/verify-teacher-email', requireDb, async (req, res) => {
  try {
    const challengeToken = asString(req.body?.challengeToken);
    const code = asString(req.body?.code).replace(/\s+/g, '');

    if (!challengeToken || !/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Please enter a valid 6-digit verification code.' });
      return;
    }

    let decoded: TeacherChallengePayload;
    try {
      decoded = jwt.verify(challengeToken, config.jwtSecret) as TeacherChallengePayload;
    } catch {
      res.status(401).json({ error: 'Verification session expired. Please sign in again.' });
      return;
    }

    if (decoded.purpose !== TEACHER_VERIFY_PURPOSE || !decoded.challengeId || !decoded.userId) {
      res.status(401).json({ error: 'Invalid verification challenge token.' });
      return;
    }

    const record = await TeacherEmailVerification.findById(decoded.challengeId);
    if (!record || record.used || String(record.userId) !== String(decoded.userId)) {
      res.status(401).json({ error: 'Verification session is no longer valid. Please sign in again.' });
      return;
    }

    if (record.expiresAt.getTime() < Date.now()) {
      res.status(401).json({ error: 'Verification code has expired. Please request a new code.' });
      return;
    }

    if (record.attempts >= MAX_VERIFICATION_ATTEMPTS) {
      res.status(429).json({
        error: 'Too many failed verification attempts. Please request a new code or sign in again.',
      });
      return;
    }

    const expectedHash = hashVerificationCode(String(record._id), code);
    const matches = constantTimeEqualHex(record.codeHash, expectedHash);
    if (!matches) {
      record.attempts += 1;
      await record.save();
      const remaining = Math.max(0, MAX_VERIFICATION_ATTEMPTS - record.attempts);
      res.status(401).json({
        error:
          remaining > 0
            ? `Incorrect verification code. ${remaining} attempt(s) remaining.`
            : 'Too many failed verification attempts. Please request a new code.',
      });
      return;
    }

    const consumed = await TeacherEmailVerification.findOneAndUpdate(
      { _id: record._id, used: false },
      { $set: { used: true } },
      { new: true }
    );
    if (!consumed) {
      res.status(401).json({ error: 'Verification code was already used. Please sign in again.' });
      return;
    }

    const user = await User.findById(record.userId);
    if (!user || !user.active || user.role !== 'teacher') {
      res.status(403).json({ error: 'Account is disabled or no longer authorized.' });
      return;
    }

    const settings = await getOrCreateSettings();
    const token = signToken(user);

    res.json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role,
        teacherRef: user.teacherRef,
        studentRef: user.studentRef,
        childrenRefs: user.childrenRefs || [],
      },
      settings,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Verification failed.';
    res.status(500).json({ error: message });
  }
});

router.post('/resend-teacher-code', requireDb, async (req, res) => {
  try {
    const challengeToken = asString(req.body?.challengeToken);
    if (!challengeToken) {
      res.status(400).json({ error: 'Verification session token is required.' });
      return;
    }

    if (!isResendConfigured()) {
      res.status(503).json({
        error:
          'Email verification service (Resend) is not configured on the server. Please set RESEND_API_KEY and RESEND_FROM_EMAIL.',
      });
      return;
    }

    let decoded: TeacherChallengePayload;
    try {
      decoded = jwt.verify(challengeToken, config.jwtSecret) as TeacherChallengePayload;
    } catch {
      res.status(401).json({ error: 'Verification session expired. Please sign in again.' });
      return;
    }

    if (decoded.purpose !== TEACHER_VERIFY_PURPOSE || !decoded.challengeId || !decoded.userId) {
      res.status(401).json({ error: 'Invalid verification challenge token.' });
      return;
    }

    const record = await TeacherEmailVerification.findById(decoded.challengeId);
    if (!record || record.used || String(record.userId) !== String(decoded.userId)) {
      res.status(401).json({ error: 'Verification session is no longer active. Please sign in again.' });
      return;
    }

    const elapsed = Date.now() - record.lastSentAt.getTime();
    if (elapsed < RESEND_COOLDOWN_MS) {
      const waitSeconds = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
      res.status(429).json({
        error: `Please wait ${waitSeconds} seconds before requesting another code.`,
        retryAfterSeconds: waitSeconds,
      });
      return;
    }

    const user = await User.findById(record.userId);
    if (!user || !user.active || user.role !== 'teacher') {
      res.status(403).json({ error: 'Account is disabled or no longer authorized.' });
      return;
    }

    const settings = await getOrCreateSettings();
    const newCode = String(crypto.randomInt(100000, 1000000));
    record.codeHash = hashVerificationCode(String(record._id), newCode);
    record.attempts = 0;
    record.lastSentAt = new Date();
    record.expiresAt = new Date(Date.now() + VERIFICATION_TTL_SECONDS * 1000);
    await record.save();

    await sendTeacherVerificationEmail({
      toEmail: record.email,
      teacherName: user.name,
      schoolName: settings.schoolName || 'Dugsiga SMS',
      code: newCode,
      expiresMinutes: Math.round(VERIFICATION_TTL_SECONDS / 60),
    });

    res.json({
      ok: true,
      maskedEmail: maskEmailAddress(record.email),
      expiresInSeconds: VERIFICATION_TTL_SECONDS,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to resend verification code.';
    res.status(500).json({ error: message });
  }
});

router.get('/me', requireDb, authenticateJWT, async (req: AuthRequest, res) => {
  const settings = await getOrCreateSettings();
  res.json({
    user: req.user,
    settings,
  });
});

router.get('/profile', requireDb, authenticateJWT, async (req: AuthRequest, res) => {
  try {
    let teacherProfile = null;
    if (req.user?.role === 'teacher') {
      teacherProfile = req.user.teacherRef
        ? await Teacher.findById(req.user.teacherRef).populate('assignedClasses', 'name academicYear').lean()
        : await Teacher.findOne({ email: (req.user.email || '').toLowerCase() })
            .populate('assignedClasses', 'name academicYear')
            .lean();
    }

    res.json({
      user: req.user,
      teacherProfile,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load profile.';
    res.status(500).json({ error: message });
  }
});

router.put('/profile', requireDb, authenticateJWT, async (req: AuthRequest, res) => {
  try {
    if (req.user?.role === 'student' || req.user?.role === 'parent') {
      res.status(403).json({ error: 'Students and parents can change their password, but profile records are managed by the School Admin.' });
      return;
    }

    const user = await User.findById(req.user?._id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const name = asString(req.body?.name);
    const email = asOptionalString(req.body?.email)?.toLowerCase();
    const username = asOptionalString(req.body?.username)?.toLowerCase();
    const phone = asOptionalString(req.body?.phone);

    if (!name) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }

    if (email && email !== user.email) {
      const dup = await User.findOne({ email, _id: { $ne: user._id } });
      if (dup) {
        res.status(409).json({ error: 'Email is already in use by another account.' });
        return;
      }
      user.email = email;
    }

    if (username && username !== user.username) {
      const dup = await User.findOne({ username, _id: { $ne: user._id } });
      if (dup) {
        res.status(409).json({ error: 'Username is already in use by another account.' });
        return;
      }
      user.username = username;
    }

    user.name = name;
    await user.save();

    let teacherProfile = null;
    if (user.role === 'teacher') {
      const teacher = user.teacherRef
        ? await Teacher.findById(user.teacherRef)
        : await Teacher.findOne({ email: (user.email || '').toLowerCase() });
      if (teacher) {
        teacher.fullName = name;
        if (email) teacher.email = email;
        if (phone) teacher.phone = phone;
        await teacher.save();
        teacherProfile = await Teacher.findById(teacher._id)
          .populate('assignedClasses', 'name academicYear')
          .lean();
      }
    }

    res.json({
      user: {
        _id: user._id,
        name: user.name,
        username: user.username,
        email: user.email,
        role: user.role,
        teacherRef: user.teacherRef,
        studentRef: user.studentRef,
      },
      teacherProfile,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to update profile.';
    res.status(500).json({ error: message });
  }
});

router.post('/change-password', requireDb, authenticateJWT, async (req: AuthRequest, res) => {
  try {
    const currentPassword = asString(req.body?.currentPassword);
    const newPassword = asString(req.body?.newPassword);

    if (!currentPassword || !newPassword || newPassword.length < 6) {
      res.status(400).json({ error: 'Current password and a new password (min 6 chars) are required.' });
      return;
    }

    const user = await User.findById(req.user?._id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    await user.save();
    res.json({ message: 'Password updated successfully.' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to change password.';
    res.status(500).json({ error: message });
  }
});

export default router;
