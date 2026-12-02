import { Router } from 'express';
import { requireDb } from '../db.js';
import { authenticateJWT, requireRoles, type AuthRequest } from '../middleware/auth.js';
import {
  getOrCreateSmsSettings,
  type SmsLanguage,
} from '../models/SmsAutomationSettings.js';
import { SmsNotificationLog } from '../models/SmsNotificationLog.js';
import { getSmsProviderStatus } from '../services/smsProvider.js';
import {
  dispatchFeeReminders,
  evaluateFeeReminderCandidates,
} from '../services/feeReminderService.js';
import { asBoolean, asNumber, asString, isValidObjectId } from '../utils/sanitize.js';

const router = Router();
router.use(requireDb, authenticateJWT, requireRoles('admin', 'accountant'));

router.get('/status', async (_req, res) => {
  try {
    const [config, evaluation] = await Promise.all([
      getOrCreateSmsSettings(),
      evaluateFeeReminderCandidates(),
    ]);

    const provider = getSmsProviderStatus();

    res.json({
      config,
      provider,
      evaluation,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load SMS reminder status.';
    res.status(500).json({ error: message });
  }
});

router.put('/settings', async (req, res) => {
  try {
    const config = await getOrCreateSmsSettings();

    if (typeof req.body?.enabled === 'boolean') {
      config.enabled = req.body.enabled;
    }

    const feeDueDate = asString(req.body?.feeDueDate);
    if (feeDueDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(feeDueDate)) {
        res.status(400).json({ error: 'Fee due date must be in YYYY-MM-DD format.' });
        return;
      }
      config.feeDueDate = feeDueDate;
    }

    if (req.body?.remindDaysBeforeDue !== undefined) {
      const days = Math.round(asNumber(req.body.remindDaysBeforeDue, config.remindDaysBeforeDue));
      if (days < 0 || days > 30) {
        res.status(400).json({ error: 'Remind days before due must be between 0 and 30.' });
        return;
      }
      config.remindDaysBeforeDue = days;
    }

    if (req.body?.repeatEveryDays !== undefined) {
      const repeat = Math.round(asNumber(req.body.repeatEveryDays, config.repeatEveryDays));
      if (repeat < 1 || repeat > 60) {
        res.status(400).json({ error: 'Cooldown repeat interval must be between 1 and 60 days.' });
        return;
      }
      config.repeatEveryDays = repeat;
    }

    if (req.body?.runAtHour !== undefined) {
      const hour = Math.round(asNumber(req.body.runAtHour, config.runAtHour));
      if (hour < 0 || hour > 23) {
        res.status(400).json({ error: 'Daily run hour must be between 0 and 23 UTC.' });
        return;
      }
      config.runAtHour = hour;
    }

    if (typeof req.body?.sendDueReminders === 'boolean') {
      config.sendDueReminders = req.body.sendDueReminders;
    }
    if (typeof req.body?.sendOverdueReminders === 'boolean') {
      config.sendOverdueReminders = req.body.sendOverdueReminders;
    }

    const lang = asString(req.body?.defaultLanguage);
    if (lang === 'en' || lang === 'so') {
      config.defaultLanguage = lang as SmsLanguage;
    }

    const dueTemplateEn = asString(req.body?.dueTemplateEn);
    const dueTemplateSo = asString(req.body?.dueTemplateSo);
    const overdueTemplateEn = asString(req.body?.overdueTemplateEn);
    const overdueTemplateSo = asString(req.body?.overdueTemplateSo);

    if (dueTemplateEn) config.dueTemplateEn = dueTemplateEn.slice(0, 480);
    if (dueTemplateSo) config.dueTemplateSo = dueTemplateSo.slice(0, 480);
    if (overdueTemplateEn) config.overdueTemplateEn = overdueTemplateEn.slice(0, 480);
    if (overdueTemplateSo) config.overdueTemplateSo = overdueTemplateSo.slice(0, 480);

    await config.save();
    res.json(config);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to update SMS settings.';
    res.status(500).json({ error: message });
  }
});

router.post('/run', async (req: AuthRequest, res) => {
  try {
    const rawIds = Array.isArray(req.body?.studentIds) ? req.body.studentIds : [];
    const studentIds: string[] = [];
    for (const id of rawIds) {
      if (isValidObjectId(id) && !studentIds.includes(id)) {
        studentIds.push(id);
      }
    }

    if (rawIds.length > 0 && studentIds.length === 0) {
      res.status(400).json({ error: 'No valid student IDs provided.' });
      return;
    }

    const forceResend = asBoolean(req.body?.forceResend, false);
    const result = await dispatchFeeReminders({
      triggerSource: 'manual_batch',
      studentIds: studentIds.length > 0 ? studentIds : undefined,
      forceResend,
      triggeredBy: req.user?._id ? String(req.user._id) : null,
      triggeredByName: req.user?.name || 'Staff',
    });

    res.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to run SMS fee reminders.';
    res.status(500).json({ error: message });
  }
});

router.post('/send-single', async (req: AuthRequest, res) => {
  try {
    const studentId = asString(req.body?.studentId);
    const customMessage = asString(req.body?.customMessage);
    if (!isValidObjectId(studentId)) {
      res.status(400).json({ error: 'Valid student ID is required.' });
      return;
    }

    const result = await dispatchFeeReminders({
      triggerSource: 'manual_single',
      studentIds: [studentId],
      forceResend: true,
      customMessage: customMessage || undefined,
      triggeredBy: req.user?._id ? String(req.user._id) : null,
      triggeredByName: req.user?.name || 'Staff',
    });

    if (result.summary.totalTargeted === 0) {
      res.status(404).json({ error: 'Student has no outstanding balance or is not active.' });
      return;
    }

    res.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to send SMS reminder.';
    res.status(500).json({ error: message });
  }
});

router.get('/logs', async (req, res) => {
  try {
    const status = asString(req.query?.status);
    const reminderType = asString(req.query?.reminderType);
    const limit = Math.min(200, Math.max(10, Math.round(asNumber(req.query?.limit, 100))));

    const filter: Record<string, unknown> = {};
    if (status && ['sent', 'simulated', 'failed', 'skipped'].includes(status)) {
      filter.status = status;
    }
    if (reminderType && ['due', 'overdue', 'manual'].includes(reminderType)) {
      filter.reminderType = reminderType;
    }

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [logs, statsAgg] = await Promise.all([
      SmsNotificationLog.find(filter).sort({ sentAt: -1 }).limit(limit).lean(),
      SmsNotificationLog.aggregate([
        { $match: { sentAt: { $gte: thirtyDaysAgo } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);

    const stats = {
      sent30d: 0,
      simulated30d: 0,
      failed30d: 0,
      skipped30d: 0,
    };
    for (const row of statsAgg) {
      if (row._id === 'sent') stats.sent30d = row.count;
      else if (row._id === 'simulated') stats.simulated30d = row.count;
      else if (row._id === 'failed') stats.failed30d = row.count;
      else if (row._id === 'skipped') stats.skipped30d = row.count;
    }

    res.json({ logs, stats });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load SMS logs.';
    res.status(500).json({ error: message });
  }
});

router.delete('/logs/:id', requireRoles('admin'), async (req, res) => {
  try {
    const id = req.params.id;
    if (!isValidObjectId(id)) {
      res.status(400).json({ error: 'Invalid log ID.' });
      return;
    }
    const deleted = await SmsNotificationLog.findByIdAndDelete(id);
    if (!deleted) {
      res.status(404).json({ error: 'Log entry not found.' });
      return;
    }
    res.json({ message: 'SMS log entry deleted.' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to delete SMS log.';
    res.status(500).json({ error: message });
  }
});

export default router;
