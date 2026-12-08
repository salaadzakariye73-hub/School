import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface ITeacherEmailVerification extends Document {
  userId: Types.ObjectId;
  email: string;
  codeHash: string;
  attempts: number;
  lastSentAt: Date;
  expiresAt: Date;
  used: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const teacherEmailVerificationSchema = new Schema<ITeacherEmailVerification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    lastSentAt: { type: Date, required: true, default: Date.now },
    expiresAt: { type: Date, required: true },
    used: { type: Boolean, default: false },
  },
  { timestamps: true }
);

teacherEmailVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const TeacherEmailVerification = mongoose.model<ITeacherEmailVerification>(
  'TeacherEmailVerification',
  teacherEmailVerificationSchema
);
