import mongoose, { type Document, Schema, type Types } from 'mongoose';
import type { Sport } from './User';

export type TeamStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn';

export interface IPlayerRosterItem {
  name: string;
  rollNo: string;
  position: string;
}

export interface ITeam extends Document {
  name: string;
  shortName: string;
  tournament: Types.ObjectId;
  sport: Sport;
  department: string;
  captain: Types.ObjectId;
  captainName: string;
  captainRollNo: string;
  players: IPlayerRosterItem[];
  status: TeamStatus;
  seed?: number;
  wins: number;
  losses: number;
  draws: number;
  recentForm: Array<'W' | 'L' | 'D'>;
  createdAt: Date;
  updatedAt: Date;
}

const playerSchema = new Schema<IPlayerRosterItem>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    rollNo: { type: String, required: true, trim: true, uppercase: true, maxlength: 30 },
    position: { type: String, trim: true, default: 'Player', maxlength: 50 },
  },
  { _id: true }
);

const teamSchema = new Schema<ITeam>(
  {
    name: {
      type: String,
      required: [true, 'Team name is required'],
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    shortName: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      minlength: 2,
      maxlength: 4,
    },
    tournament: {
      type: Schema.Types.ObjectId,
      ref: 'Tournament',
      required: true,
    },
    sport: {
      type: String,
      enum: ['Cricket', 'Football', 'Valorant', 'BGMI', 'Badminton', 'Table Tennis'],
      required: true,
    },
    department: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    captain: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    captainName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    captainRollNo: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 30,
    },
    players: {
      type: [playerSchema],
      default: [],
      validate: {
        validator: (arr: IPlayerRosterItem[]) => arr.length >= 1 && arr.length <= 20,
        message: 'Player roster must contain between 1 and 20 players',
      },
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'withdrawn'],
      default: 'pending',
    },
    seed: {
      type: Number,
      min: 1,
    },
    wins: { type: Number, default: 0, min: 0 },
    losses: { type: Number, default: 0, min: 0 },
    draws: { type: Number, default: 0, min: 0 },
    recentForm: {
      type: [String],
      enum: ['W', 'L', 'D'],
      default: [],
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
        return ret;
      },
    },
  }
);

// Prevent duplicate team names inside the same tournament
teamSchema.index({ tournament: 1, name: 1 }, { unique: true });
teamSchema.index({ tournament: 1, status: 1 });
teamSchema.index({ captain: 1 });

export const TeamModel =
  mongoose.models.Team || mongoose.model<ITeam>('Team', teamSchema);
