import mongoose, { Schema, Document } from 'mongoose';

export type SmsLanguage = 'en' | 'so';

export interface ISmsAutomationSettings extends Document {
  enabled: boolean;
  feeDueDate: string;
  remindDaysBeforeDue: number;
  repeatEveryDays: number;
  runAtHour: number;
  sendDueReminders: boolean;
  sendOverdueReminders: boolean;
  defaultLanguage: SmsLanguage;
  dueTemplateEn: string;
  dueTemplateSo: string;
  overdueTemplateEn: string;
  overdueTemplateSo: string;
  lastAutoRunAt?: Date | null;
  lastAutoRunSummary: string;
  updatedAt: Date;
}

export const DEFAULT_DUE_TEMPLATE_EN =
  'Dear {parentName}, reminder that school fees of {balance} for {studentName} ({className}) are due on {dueDate}. Thank you. - {schoolName}';

export const DEFAULT_DUE_TEMPLATE_SO =
  'Salaan {parentName}, waxaa ku xusuusinaynaa in lacagta dugsiga ee {studentName} ({className}) ay ku eg tahay {dueDate}. Haraaga dhiman waa {balance}. Mahadsanid. - {schoolName}';

export const DEFAULT_OVERDUE_TEMPLATE_EN =
  'Notice: Dear {parentName}, school fees of {balance} for {studentName} ({className}) are overdue since {dueDate} ({daysOverdue} days). Please settle promptly. - {schoolName}';

export const DEFAULT_OVERDUE_TEMPLATE_SO =
  'Ogeysiis: {parentName}, lacagta dugsiga ee {studentName} ({className}) way dhaaftay waqtigii ({dueDate}, {daysOverdue} maalin). Fadlan bixi {balance}. - {schoolName}';

function getDefaultDueDate(): string {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  // Default to the last day of the current UTC month
  const lastDay = new Date(Date.UTC(year, month + 1, 0));
  return lastDay.toISOString().slice(0, 10);
}

const SmsAutomationSettingsSchema = new Schema<ISmsAutomationSettings>(
  {
    enabled: { type: Boolean, default: true },
    feeDueDate: { type: String, required: true, trim: true, default: getDefaultDueDate },
    remindDaysBeforeDue: { type: Number, min: 0, max: 30, default: 3 },
    repeatEveryDays: { type: Number, min: 1, max: 60, default: 7 },
    runAtHour: { type: Number, min: 0, max: 23, default: 6 },
    sendDueReminders: { type: Boolean, default: true },
    sendOverdueReminders: { type: Boolean, default: true },
    defaultLanguage: { type: String, enum: ['en', 'so'], default: 'so' },
    dueTemplateEn: { type: String, trim: true, default: DEFAULT_DUE_TEMPLATE_EN },
    dueTemplateSo: { type: String, trim: true, default: DEFAULT_DUE_TEMPLATE_SO },
    overdueTemplateEn: { type: String, trim: true, default: DEFAULT_OVERDUE_TEMPLATE_EN },
    overdueTemplateSo: { type: String, trim: true, default: DEFAULT_OVERDUE_TEMPLATE_SO },
    lastAutoRunAt: { type: Date, default: null },
    lastAutoRunSummary: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

export const SmsAutomationSettings = mongoose.model<ISmsAutomationSettings>(
  'SmsAutomationSettings',
  SmsAutomationSettingsSchema
);

export async function getOrCreateSmsSettings(): Promise<ISmsAutomationSettings> {
  let settings = await SmsAutomationSettings.findOne();
  if (!settings) {
    settings = await SmsAutomationSettings.create({
      enabled: true,
      feeDueDate: getDefaultDueDate(),
      remindDaysBeforeDue: 3,
      repeatEveryDays: 7,
      runAtHour: 6,
      sendDueReminders: true,
      sendOverdueReminders: true,
      defaultLanguage: 'so',
      dueTemplateEn: DEFAULT_DUE_TEMPLATE_EN,
      dueTemplateSo: DEFAULT_DUE_TEMPLATE_SO,
      overdueTemplateEn: DEFAULT_OVERDUE_TEMPLATE_EN,
      overdueTemplateSo: DEFAULT_OVERDUE_TEMPLATE_SO,
      lastAutoRunAt: null,
      lastAutoRunSummary: '',
    });
  }
  return settings;
}
