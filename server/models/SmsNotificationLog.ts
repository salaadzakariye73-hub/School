import mongoose, { Schema, Document } from 'mongoose';

export type SmsReminderType = 'due' | 'overdue' | 'manual';
export type SmsTriggerSource = 'auto_scheduler' | 'manual_batch' | 'manual_single';
export type SmsProviderType = 'twilio' | 'africastalking' | 'webhook' | 'simulator';
export type SmsDeliveryStatus = 'sent' | 'simulated' | 'failed' | 'skipped';

export interface ISmsNotificationLog extends Document {
  studentId: mongoose.Types.ObjectId;
  studentCode: string;
  studentName: string;
  className: string;
  parentName: string;
  recipientPhone: string;
  reminderType: SmsReminderType;
  dueDate: string;
  balanceAmount: number;
  currencyCode: string;
  message: string;
  language: 'en' | 'so';
  triggerSource: SmsTriggerSource;
  provider: SmsProviderType;
  providerMessageId: string;
  status: SmsDeliveryStatus;
  errorMessage: string;
  triggeredBy?: mongoose.Types.ObjectId | null;
  triggeredByName: string;
  sentAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const SmsNotificationLogSchema = new Schema<ISmsNotificationLog>(
  {
    studentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true },
    studentCode: { type: String, required: true, trim: true },
    studentName: { type: String, required: true, trim: true },
    className: { type: String, default: '-', trim: true },
    parentName: { type: String, default: '', trim: true },
    recipientPhone: { type: String, default: '', trim: true },
    reminderType: { type: String, enum: ['due', 'overdue', 'manual'], required: true },
    dueDate: { type: String, default: '', trim: true },
    balanceAmount: { type: Number, required: true, min: 0 },
    currencyCode: { type: String, default: 'USD', trim: true },
    message: { type: String, required: true, trim: true },
    language: { type: String, enum: ['en', 'so'], default: 'so' },
    triggerSource: {
      type: String,
      enum: ['auto_scheduler', 'manual_batch', 'manual_single'],
      required: true,
    },
    provider: {
      type: String,
      enum: ['twilio', 'africastalking', 'webhook', 'simulator'],
      required: true,
    },
    providerMessageId: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: ['sent', 'simulated', 'failed', 'skipped'],
      required: true,
    },
    errorMessage: { type: String, default: '', trim: true },
    triggeredBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    triggeredByName: { type: String, default: 'Automated Scheduler', trim: true },
    sentAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

SmsNotificationLogSchema.index({ studentId: 1, sentAt: -1 });
SmsNotificationLogSchema.index({ status: 1, sentAt: -1 });
SmsNotificationLogSchema.index({ sentAt: -1 });

export const SmsNotificationLog = mongoose.model<ISmsNotificationLog>(
  'SmsNotificationLog',
  SmsNotificationLogSchema
);
