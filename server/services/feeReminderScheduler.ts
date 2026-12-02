import { isDbConnected } from '../db.js';
import { getOrCreateSmsSettings } from '../models/SmsAutomationSettings.js';
import { dispatchFeeReminders, getUtcTodayYmd } from './feeReminderService.js';

let schedulerTimer: NodeJS.Timeout | null = null;
let tickRunning = false;

export async function runScheduledCheckIfDue(): Promise<void> {
  if (tickRunning || !isDbConnected()) return;
  tickRunning = true;
  try {
    const settings = await getOrCreateSmsSettings();
    if (!settings.enabled) return;

    const now = new Date();
    const todayYmd = getUtcTodayYmd(now);
    const currentHour = now.getUTCHours();

    if (currentHour < settings.runAtHour) return;

    if (settings.lastAutoRunAt) {
      const lastRunYmd = getUtcTodayYmd(new Date(settings.lastAutoRunAt));
      if (lastRunYmd === todayYmd) {
        return; // Already ran today
      }
    }

    const result = await dispatchFeeReminders({
      triggerSource: 'auto_scheduler',
      triggeredBy: null,
      triggeredByName: 'Automated Scheduler',
    });

    if (result.summary.totalTargeted > 0) {
      console.log(
        `[SMS Fee Scheduler] Dispatched ${result.summary.totalTargeted} reminders (sent=${result.summary.sentCount}, simulated=${result.summary.simulatedCount}, failed=${result.summary.failedCount})`
      );
    }
  } catch (err) {
    console.error('[SMS Fee Scheduler] Error during scheduled check:', err);
  } finally {
    tickRunning = false;
  }
}

export function startFeeReminderScheduler(): void {
  if (schedulerTimer) return;

  // Initial check 10 seconds after server boot, then every 15 minutes
  const initialDelay = setTimeout(() => {
    void runScheduledCheckIfDue();
  }, 10_000);
  if (typeof initialDelay.unref === 'function') {
    initialDelay.unref();
  }

  schedulerTimer = setInterval(() => {
    void runScheduledCheckIfDue();
  }, 15 * 60 * 1000);

  if (typeof schedulerTimer.unref === 'function') {
    schedulerTimer.unref();
  }
}
