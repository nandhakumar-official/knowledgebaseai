import mongoose from 'mongoose';
import { SiteStats } from '../models/SiteStats';
import { User } from '../models/User';

export interface PublicSiteStats {
  totalVisits: number;
  uniqueVisitors: number;
  registeredMembers: number;
}

const GLOBAL_KEY = 'global';

function isMongoReady(): boolean {
  return mongoose.connection.readyState === 1;
}

export async function getPublicSiteStats(): Promise<PublicSiteStats> {
  if (!isMongoReady()) {
    return { totalVisits: 0, uniqueVisitors: 0, registeredMembers: 0 };
  }

  const [stats, registeredMembers] = await Promise.all([
    SiteStats.findOne({ key: GLOBAL_KEY }).lean(),
    User.countDocuments(),
  ]);

  return {
    totalVisits: stats?.totalVisits ?? 0,
    uniqueVisitors: stats?.uniqueVisitors ?? 0,
    registeredMembers,
  };
}

export async function recordSiteVisit(isReturningVisitor: boolean): Promise<PublicSiteStats> {
  if (!isMongoReady()) {
    return { totalVisits: 0, uniqueVisitors: 0, registeredMembers: 0 };
  }

  const incUpdate = isReturningVisitor
    ? { totalVisits: 1 }
    : { totalVisits: 1, uniqueVisitors: 1 };

  const [stats, registeredMembers] = await Promise.all([
    SiteStats.findOneAndUpdate(
      { key: GLOBAL_KEY },
      {
        $setOnInsert: { key: GLOBAL_KEY },
        $inc: incUpdate,
      },
      { upsert: true, new: true },
    ).lean(),
    User.countDocuments(),
  ]);

  return {
    totalVisits: stats?.totalVisits ?? 0,
    uniqueVisitors: stats?.uniqueVisitors ?? 0,
    registeredMembers,
  };
}
