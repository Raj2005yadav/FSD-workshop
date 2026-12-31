import mongoose, { type Document, Schema } from 'mongoose';

export type UserRole = 'organiser' | 'scorer' | 'fan';

export type Sport =
  | 'Cricket'
  | 'Football'
  | 'Valorant'
  | 'BGMI'
  | 'Badminton'
  | 'Table Tennis';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  rollNo: string;
  branch: string;
  section: string;
  semester: string;
  favoriteSport: Sport;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false,
    },
    role: {
      type: String,
      enum: ['organiser', 'scorer', 'fan'],
      default: 'fan',
      required: true,
    },
    rollNo: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'TBD',
      maxlength: 30,
    },
    branch: {
      type: String,
      trim: true,
      default: 'CSE – Data Science',
      maxlength: 80,
    },
    section: {
      type: String,
      trim: true,
      default: 'CSE-DS-C',
      maxlength: 40,
    },
    semester: {
      type: String,
      trim: true,
      default: 'Semester III',
      maxlength: 40,
    },
    favoriteSport: {
      type: String,
      enum: ['Cricket', 'Football', 'Valorant', 'BGMI', 'Badminton', 'Table Tennis'],
      default: 'Cricket',
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret: Record<string, unknown>) => {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.passwordHash;
        return ret;
      },
    },
  }
);

userSchema.index({ role: 1 });
userSchema.index({ rollNo: 1 });

export const UserModel =
  mongoose.models.User || mongoose.model<IUser>('User', userSchema);
