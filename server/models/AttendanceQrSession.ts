import mongoose, { Schema, Document } from 'mongoose';
import type { AttendanceStatus } from './Attendance.js';

export interface IAttendanceQrCheckin {
  studentId: mongoose.Types.ObjectId;
  studentCode: string;
  fullName: string;
  deviceId: string;
  cookieTokenHash: string;
  checkedInAt: Date;
}

export interface IAttendanceQrSession extends Document {
  token: string;
  shortCode: string;
  classId: mongoose.Types.ObjectId;
  date: string;
  statusToMark: Extract<AttendanceStatus, 'Present' | 'Late'>;
  active: boolean;
  expiresAt: Date;
  createdBy: mongoose.Types.ObjectId;
  createdByName: string;
  checkins: IAttendanceQrCheckin[];
  createdAt: Date;
  updatedAt: Date;
}

const AttendanceQrCheckinSchema = new Schema<IAttendanceQrCheckin>(
  {
    studentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true },
    studentCode: { type: String, required: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    deviceId: { type: String, required: true, trim: true },
    cookieTokenHash: { type: String, default: '', trim: true },
    checkedInAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const AttendanceQrSessionSchema = new Schema<IAttendanceQrSession>(
  {
    token: { type: String, required: true, unique: true, index: true },
    shortCode: { type: String, required: true, uppercase: true, trim: true, index: true },
    classId: { type: Schema.Types.ObjectId, ref: 'Classroom', required: true, index: true },
    date: { type: String, required: true, trim: true, index: true },
    statusToMark: { type: String, enum: ['Present', 'Late'], default: 'Present' },
    active: { type: Boolean, default: true },
    expiresAt: { type: Date, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdByName: { type: String, required: true, trim: true },
    checkins: { type: [AttendanceQrCheckinSchema], default: [] },
  },
  { timestamps: true }
);

AttendanceQrSessionSchema.index({ classId: 1, date: 1, active: 1 });
AttendanceQrSessionSchema.index({ classId: 1, date: 1, 'checkins.deviceId': 1 });
AttendanceQrSessionSchema.index({ classId: 1, date: 1, 'checkins.cookieTokenHash': 1 });
AttendanceQrSessionSchema.index({ classId: 1, date: 1, 'checkins.studentId': 1 });

export const AttendanceQrSession = mongoose.model<IAttendanceQrSession>(
  'AttendanceQrSession',
  AttendanceQrSessionSchema
);
