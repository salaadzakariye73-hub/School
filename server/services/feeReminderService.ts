import { Student } from '../models/Student.js';
import { FeePayment } from '../models/FeePayment.js';
import { getOrCreateSettings } from '../models/SchoolSettings.js';
import {
  getOrCreateSmsSettings,
  type ISmsAutomationSettings,
  type SmsLanguage,
} from '../models/SmsAutomationSettings.js';
import {
  SmsNotificationLog,
  type SmsReminderType,
  type SmsTriggerSource,
} from '../models/SmsNotificationLog.js';
import {
  getSmsProviderStatus,
  normalizeSomaliPhone,
  sendSmsMessage,
} from './smsProvider.js';

export type FeeDueState = 'paid' | 'upcoming' | 'due' | 'overdue';

export interface FeeReminderCandidate {
  studentId: string;
  studentCode: string;
  fullName: string;
  className: string;
  parentName: string;
  parentPhoneRaw: string;
  normalizedPhone: string;
  phoneValid: boolean;
  phoneError: string;
  totalFee: number;
  paidAmount: number;
  remainingBalance: number;
  dueDate: string;
  dueState: FeeDueState;
  daysUntilDue: number;
  daysOverdue: number;
  lastRemindedAt: string | null;
  lastReminderStatus: string | null;
  withinCooldown: boolean;
  eligibleForAutoSms: boolean;
  skipReason: string;
  previewMessage: string;
}

export interface FeeReminderEvaluationResult {
  today: string;
  currencyCode: string;
  currencySymbol: string;
  schoolName: string;
  summary: {
    totalWithBalance: number;
    dueCount: number;
    overdueCount: number;
    upcomingCount: number;
    eligibleForAutoCount: number;
    cooldownSkippedCount: number;
    invalidPhoneCount: number;
  };
  candidates: FeeReminderCandidate[];
}

export interface DispatchSummary {
  totalTargeted: number;
  sentCount: number;
  simulatedCount: number;
  failedCount: number;
  skippedCount: number;
  provider: string;
}

let dispatchInProgress = false;

export function getUtcTodayYmd(referenceDate = new Date()): string {
  return referenceDate.toISOString().slice(0, 10);
}

export function diffCalendarDays(fromYmd: string, toYmd: string): number {
  const [fy, fm, fd] = fromYmd.split('-').map(Number);
  const [ty, tm, td] = toYmd.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 0;
  const a = Date.UTC(fy, fm - 1, fd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

export function formatCurrencyAmount(amount: number, symbol: string, code: string): string {
  const rounded = Math.round(amount * 100) / 100;
  const formatted = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
  if (symbol) return `${symbol}${formatted}`;
  return `${formatted} ${code}`;
}

export function renderFeeReminderMessage(options: {
  template: string;
  schoolName: string;
  parentName: string;
  studentName: string;
  studentCode: string;
  className: string;
  balanceFormatted: string;
  dueDate: string;
  daysOverdue: number;
}): string {
  const safeVal = (v: string) => v.replace(/[\r\n]+/g, ' ').trim();
  const rendered = options.template
    .replace(/\{schoolName\}/gi, safeVal(options.schoolName))
    .replace(/\{parentName\}/gi, safeVal(options.parentName || 'Parent'))
    .replace(/\{studentName\}/gi, safeVal(options.studentName))
    .replace(/\{studentId\}/gi, safeVal(options.studentCode))
    .replace(/\{className\}/gi, safeVal(options.className || 'Class'))
    .replace(/\{balance\}/gi, safeVal(options.balanceFormatted))
    .replace(/\{dueDate\}/gi, safeVal(options.dueDate))
    .replace(/\{daysOverdue\}/gi, String(Math.max(0, options.daysOverdue)));

  return rendered.slice(0, 480);
}

function selectTemplate(
  smsConfig: ISmsAutomationSettings,
  dueState: FeeDueState,
  language: SmsLanguage
): string {
  if (dueState === 'overdue') {
    return language === 'en' ? smsConfig.overdueTemplateEn : smsConfig.overdueTemplateSo;
  }
  return language === 'en' ? smsConfig.dueTemplateEn : smsConfig.dueTemplateSo;
}

export async function evaluateFeeReminderCandidates(options?: {
  todayYmd?: string;
}): Promise<FeeReminderEvaluationResult> {
  const today = options?.todayYmd || getUtcTodayYmd();

  const [schoolSettings, smsConfig, students, paymentsAgg] = await Promise.all([
    getOrCreateSettings(),
    getOrCreateSmsSettings(),
    Student.find({ status: 'Active' })
      .populate('classId', 'name tuitionFee academicYear')
      .sort({ fullName: 1 })
      .lean(),
    FeePayment.aggregate([
      { $group: { _id: '$studentId', paidAmount: { $sum: '$amount' } } },
    ]),
  ]);

  const paidMap = new Map<string, number>();
  for (const row of paymentsAgg) {
    paidMap.set(String(row._id), Number(row.paidAmount) || 0);
  }

  // Fetch recent reminder logs within cooldown window (plus last log for display)
  const cooldownMs = Math.max(1, smsConfig.repeatEveryDays) * 24 * 60 * 60 * 1000;
  const cooldownCutoff = new Date(Date.now() - cooldownMs);

  const recentLogs = await SmsNotificationLog.find({
    status: { $in: ['sent', 'simulated'] },
  })
    .sort({ sentAt: -1 })
    .select('studentId status sentAt')
    .lean();

  const lastLogByStudent = new Map<string, { sentAt: Date; status: string }>();
  for (const log of recentLogs) {
    const sid = String(log.studentId);
    if (!lastLogByStudent.has(sid)) {
      lastLogByStudent.set(sid, { sentAt: log.sentAt, status: log.status });
    }
  }

  const candidates: FeeReminderCandidate[] = [];
  let dueCount = 0;
  let overdueCount = 0;
  let upcomingCount = 0;
  let eligibleForAutoCount = 0;
  let cooldownSkippedCount = 0;
  let invalidPhoneCount = 0;

  const lang: SmsLanguage = smsConfig.defaultLanguage === 'en' ? 'en' : 'so';
  const symbol = schoolSettings.currencySymbol || '$';
  const code = schoolSettings.currencyCode || 'USD';

  for (const stu of students) {
    const cls = stu.classId as unknown as { name?: string; tuitionFee?: number } | null;
    const totalFee =
      stu.customFeeOverride !== null && stu.customFeeOverride !== undefined
        ? stu.customFeeOverride
        : cls?.tuitionFee || 0;
    const paidAmount = paidMap.get(String(stu._id)) || 0;
    const remainingBalance = Math.max(0, Math.round((totalFee - paidAmount) * 100) / 100);

    if (remainingBalance <= 0) continue;

    const studentDueDate =
      stu.feeDueDate && /^\d{4}-\d{2}-\d{2}$/.test(stu.feeDueDate)
        ? stu.feeDueDate
        : smsConfig.feeDueDate;

    const daysDiff = diffCalendarDays(today, studentDueDate);
    let dueState: FeeDueState = 'upcoming';
    let daysUntilDue = 0;
    let daysOverdue = 0;

    if (daysDiff < 0) {
      dueState = 'overdue';
      daysOverdue = Math.abs(daysDiff);
      overdueCount++;
    } else if (daysDiff <= smsConfig.remindDaysBeforeDue) {
      dueState = 'due';
      daysUntilDue = daysDiff;
      dueCount++;
    } else {
      dueState = 'upcoming';
      daysUntilDue = daysDiff;
      upcomingCount++;
    }

    const phoneCheck = normalizeSomaliPhone(stu.parentPhone || '');
    if (!phoneCheck.valid) {
      invalidPhoneCount++;
    }

    const lastLog = lastLogByStudent.get(String(stu._id)) || null;
    const withinCooldown = Boolean(lastLog && lastLog.sentAt >= cooldownCutoff);

    let eligibleForAutoSms = true;
    let skipReason = '';

    if (dueState === 'upcoming') {
      eligibleForAutoSms = false;
      skipReason = `Not due yet (${daysUntilDue}d remaining)`;
    } else if (dueState === 'due' && !smsConfig.sendDueReminders) {
      eligibleForAutoSms = false;
      skipReason = 'Due reminders disabled';
    } else if (dueState === 'overdue' && !smsConfig.sendOverdueReminders) {
      eligibleForAutoSms = false;
      skipReason = 'Overdue reminders disabled';
    } else if (!phoneCheck.valid) {
      eligibleForAutoSms = false;
      skipReason = phoneCheck.reason || 'Invalid phone number';
    } else if (withinCooldown) {
      eligibleForAutoSms = false;
      cooldownSkippedCount++;
      skipReason = `Already notified within last ${smsConfig.repeatEveryDays} day(s)`;
    }

    if (eligibleForAutoSms) {
      eligibleForAutoCount++;
    }

    const template = selectTemplate(smsConfig, dueState, lang);
    const previewMessage = renderFeeReminderMessage({
      template,
      schoolName: schoolSettings.schoolName,
      parentName: stu.parentName,
      studentName: stu.fullName,
      studentCode: stu.studentId,
      className: cls?.name || '-',
      balanceFormatted: formatCurrencyAmount(remainingBalance, symbol, code),
      dueDate: studentDueDate,
      daysOverdue,
    });

    candidates.push({
      studentId: String(stu._id),
      studentCode: stu.studentId,
      fullName: stu.fullName,
      className: cls?.name || '-',
      parentName: stu.parentName,
      parentPhoneRaw: stu.parentPhone || '',
      normalizedPhone: phoneCheck.normalized,
      phoneValid: phoneCheck.valid,
      phoneError: phoneCheck.reason,
      totalFee,
      paidAmount: Math.round(paidAmount * 100) / 100,
      remainingBalance,
      dueDate: studentDueDate,
      dueState,
      daysUntilDue,
      daysOverdue,
      lastRemindedAt: lastLog ? lastLog.sentAt.toISOString() : null,
      lastReminderStatus: lastLog ? lastLog.status : null,
      withinCooldown,
      eligibleForAutoSms,
      skipReason,
      previewMessage,
    });
  }

  // Sort overdue first (most overdue at top), then due soon, then upcoming
  const rank = { overdue: 0, due: 1, upcoming: 2, paid: 3 };
  candidates.sort((a, b) => {
    if (rank[a.dueState] !== rank[b.dueState]) {
      return rank[a.dueState] - rank[b.dueState];
    }
    if (a.dueState === 'overdue' && b.daysOverdue !== a.daysOverdue) {
      return b.daysOverdue - a.daysOverdue;
    }
    return b.remainingBalance - a.remainingBalance;
  });

  return {
    today,
    currencyCode: code,
    currencySymbol: symbol,
    schoolName: schoolSettings.schoolName,
    summary: {
      totalWithBalance: candidates.length,
      dueCount,
      overdueCount,
      upcomingCount,
      eligibleForAutoCount,
      cooldownSkippedCount,
      invalidPhoneCount,
    },
    candidates,
  };
}

export async function dispatchFeeReminders(options: {
  triggerSource: SmsTriggerSource;
  studentIds?: string[];
  forceResend?: boolean;
  customMessage?: string;
  triggeredBy?: string | null;
  triggeredByName?: string;
}): Promise<{ summary: DispatchSummary; logs: unknown[] }> {
  if (dispatchInProgress) {
    throw new Error('An SMS reminder batch is already running. Please wait a few seconds.');
  }

  dispatchInProgress = true;
  try {
    const [smsConfig, evaluation] = await Promise.all([
      getOrCreateSmsSettings(),
      evaluateFeeReminderCandidates(),
    ]);

    const targetIdSet =
      Array.isArray(options.studentIds) && options.studentIds.length > 0
        ? new Set(options.studentIds)
        : null;

    const selectedCandidates = evaluation.candidates.filter((c) => {
      if (targetIdSet) {
        return targetIdSet.has(c.studentId);
      }
      if (options.forceResend) {
        return (c.dueState === 'due' || c.dueState === 'overdue') && c.phoneValid;
      }
      return c.eligibleForAutoSms;
    });

    const providerStatus = getSmsProviderStatus();
    const lang: SmsLanguage = smsConfig.defaultLanguage === 'en' ? 'en' : 'so';
    const createdLogs: unknown[] = [];

    let sentCount = 0;
    let simulatedCount = 0;
    let failedCount = 0;
    let skippedCount = 0;

    // Process in small batches of 5 to respect SMS gateway rate limits
    const BATCH_SIZE = 5;
    for (let i = 0; i < selectedCandidates.length; i += BATCH_SIZE) {
      const batch = selectedCandidates.slice(i, i + BATCH_SIZE);

      const batchResults = await Promise.all(
        batch.map(async (candidate) => {
          const reminderType: SmsReminderType =
            options.triggerSource === 'manual_single' && candidate.dueState === 'upcoming'
              ? 'manual'
              : candidate.dueState === 'overdue'
              ? 'overdue'
              : 'due';

          const finalMessage =
            options.customMessage && options.customMessage.trim().length > 0
              ? options.customMessage.trim().slice(0, 480)
              : candidate.previewMessage;

          if (!candidate.phoneValid) {
            skippedCount++;
            const log = await SmsNotificationLog.create({
              studentId: candidate.studentId,
              studentCode: candidate.studentCode,
              studentName: candidate.fullName,
              className: candidate.className,
              parentName: candidate.parentName,
              recipientPhone: candidate.parentPhoneRaw,
              reminderType,
              dueDate: candidate.dueDate,
              balanceAmount: candidate.remainingBalance,
              currencyCode: evaluation.currencyCode,
              message: finalMessage,
              language: lang,
              triggerSource: options.triggerSource,
              provider: providerStatus.activeProvider,
              providerMessageId: '',
              status: 'skipped',
              errorMessage: candidate.phoneError || 'Missing or invalid parent phone number',
              triggeredBy: options.triggeredBy || null,
              triggeredByName: options.triggeredByName || 'Automated Scheduler',
              sentAt: new Date(),
            });
            return log;
          }

          if (!options.forceResend && targetIdSet && candidate.withinCooldown && options.triggerSource === 'manual_batch') {
            skippedCount++;
            const log = await SmsNotificationLog.create({
              studentId: candidate.studentId,
              studentCode: candidate.studentCode,
              studentName: candidate.fullName,
              className: candidate.className,
              parentName: candidate.parentName,
              recipientPhone: candidate.normalizedPhone,
              reminderType,
              dueDate: candidate.dueDate,
              balanceAmount: candidate.remainingBalance,
              currencyCode: evaluation.currencyCode,
              message: finalMessage,
              language: lang,
              triggerSource: options.triggerSource,
              provider: providerStatus.activeProvider,
              providerMessageId: '',
              status: 'skipped',
              errorMessage: `Already reminded within ${smsConfig.repeatEveryDays} day cooldown`,
              triggeredBy: options.triggeredBy || null,
              triggeredByName: options.triggeredByName || 'Automated Scheduler',
              sentAt: new Date(),
            });
            return log;
          }

          const dispatch = await sendSmsMessage({
            to: candidate.normalizedPhone,
            body: finalMessage,
            senderName: evaluation.schoolName,
          });

          if (dispatch.status === 'sent') sentCount++;
          else if (dispatch.status === 'simulated') simulatedCount++;
          else failedCount++;

          const log = await SmsNotificationLog.create({
            studentId: candidate.studentId,
            studentCode: candidate.studentCode,
            studentName: candidate.fullName,
            className: candidate.className,
            parentName: candidate.parentName,
            recipientPhone: candidate.normalizedPhone,
            reminderType,
            dueDate: candidate.dueDate,
            balanceAmount: candidate.remainingBalance,
            currencyCode: evaluation.currencyCode,
            message: finalMessage,
            language: lang,
            triggerSource: options.triggerSource,
            provider: dispatch.provider,
            providerMessageId: dispatch.messageId,
            status: dispatch.status,
            errorMessage: dispatch.errorMessage,
            triggeredBy: options.triggeredBy || null,
            triggeredByName: options.triggeredByName || 'Automated Scheduler',
            sentAt: new Date(),
          });
          return log;
        })
      );

      createdLogs.push(...batchResults);
    }

    if (options.triggerSource === 'auto_scheduler') {
      smsConfig.lastAutoRunAt = new Date();
      smsConfig.lastAutoRunSummary = `Processed ${selectedCandidates.length}: ${sentCount} sent, ${simulatedCount} simulated, ${failedCount} failed, ${skippedCount} skipped`;
      await smsConfig.save();
    }

    return {
      summary: {
        totalTargeted: selectedCandidates.length,
        sentCount,
        simulatedCount,
        failedCount,
        skippedCount,
        provider: providerStatus.activeProvider,
      },
      logs: createdLogs,
    };
  } finally {
    dispatchInProgress = false;
  }
}
