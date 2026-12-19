import mongoose, { type Document, Schema } from 'mongoose';

export interface ISiteStats {
  key: string;
  totalVisits: number;
  uniqueVisitors: number;
  updatedAt: Date;
}

export interface SiteStatsDocument extends ISiteStats, Document {}

const siteStatsSchema = new Schema<SiteStatsDocument>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'global',
    },
    totalVisits: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    uniqueVisitors: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true },
);

export const SiteStats = mongoose.model<SiteStatsDocument>('SiteStats', siteStatsSchema);
