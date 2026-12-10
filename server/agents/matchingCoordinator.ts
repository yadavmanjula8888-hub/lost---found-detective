import type {
  ItemRecord,
  MatchPriority,
  MatchRecord,
  NotificationType,
} from '../../shared/types.ts';
import { createId, mutateDb, readDb } from '../db.ts';
import { compareItemDescriptions } from './descriptionMatchingAgent.ts';
import { compareItemImages } from './imageMatchingAgent.ts';
import { compareLocationAndDate } from './locationDateAgent.ts';
import { createNotificationInDb } from './notificationAgent.ts';

export function classifyMatchPriority(score: number): MatchPriority {
  if (score >= 80) return 'high';
  if (score >= 60) return 'review';
  return 'low';
}

export async function scoreItemPair(
  lostItem: ItemRecord,
  foundItem: ItemRecord
): Promise<Omit<MatchRecord, 'id' | 'createdAt' | 'updatedAt' | 'status'>> {
  const [imageResult, descResult] = await Promise.all([
    compareItemImages(lostItem, foundItem),
    compareItemDescriptions(lostItem, foundItem),
  ]);
  const locDate = compareLocationAndDate(lostItem, foundItem);

  let rawScore =
    imageResult.score * 0.4 +
    descResult.score * 0.3 +
    locDate.locationScore * 0.2 +
    locDate.dateScore * 0.1;

  // Safeguard: do not match unrelated items simply because names look vaguely alike
  if (lostItem.category !== foundItem.category && locDate.locationScore < 40) {
    rawScore = Math.min(rawScore, 42);
  }
  if (locDate.locationScore <= 10) {
    rawScore = Math.min(rawScore, 55);
  }

  const overallScore = Math.max(0, Math.min(100, Math.round(rawScore)));
  const priority = classifyMatchPriority(overallScore);

  const explanation =
    priority === 'high'
      ? `High-priority possible match (${overallScore}/100) across visual, description, location, and date signals. Ownership verification is still required before handover.`
      : priority === 'review'
      ? `Review-tier possible match (${overallScore}/100). Partial overlap detected; human verification or clarification recommended.`
      : `Low-priority match (${overallScore}/100). Significant differences in category, location, date, or appearance.`;

  return {
    lostItemId: lostItem.id,
    foundItemId: foundItem.id,
    overallScore,
    imageScore: imageResult.score,
    descriptionScore: descResult.score,
    locationScore: locDate.locationScore,
    dateScore: locDate.dateScore,
    priority,
    imageComparison: imageResult.comparison,
    descriptionComparison: descResult.comparison,
    locationComparison: locDate.locationComparison,
    dateComparison: locDate.dateComparison,
    explanation,
    aiPowered: imageResult.aiPowered || descResult.aiPowered,
  };
}

export async function runMatchingForItem(targetItemId: string): Promise<MatchRecord[]> {
  const target = await readDb((db) => db.items.find((i) => i.id === targetItemId));
  if (!target || target.status === 'recovered' || target.status === 'closed' || target.status === 'expired') {
    return [];
  }

  const oppositeType = target.type === 'lost' ? 'found' : 'lost';
  const candidates = await readDb((db) =>
    db.items.filter(
      (i) =>
        i.type === oppositeType &&
        i.id !== target.id &&
        i.status !== 'recovered' &&
        i.status !== 'closed' &&
        i.status !== 'expired' &&
        (i.category === target.category ||
          i.city.trim().toLowerCase() === target.city.trim().toLowerCase())
    )
  );

  const results: MatchRecord[] = [];

  for (const candidate of candidates.slice(0, 10)) {
    const lostItem = target.type === 'lost' ? target : candidate;
    const foundItem = target.type === 'found' ? target : candidate;

    const scored = await scoreItemPair(lostItem, foundItem);

    // Store meaningful matches (>= 50) or update an existing match pair
    const saved = await mutateDb((db) => {
      const existingIdx = db.matches.findIndex(
        (m) => m.lostItemId === lostItem.id && m.foundItemId === foundItem.id
      );

      if (scored.overallScore < 45 && existingIdx === -1) {
        return null;
      }

      const now = new Date().toISOString();
      let record: MatchRecord;

      if (existingIdx >= 0) {
        record = {
          ...db.matches[existingIdx],
          ...scored,
          updatedAt: now,
        };
        db.matches[existingIdx] = record;
      } else {
        record = {
          id: createId('match'),
          ...scored,
          status: 'pending',
          createdAt: now,
          updatedAt: now,
        };
        db.matches.unshift(record);
      }

      // Update item status if >= 60 and still active
      if (record.overallScore >= 60) {
        const lostRef = db.items.find((i) => i.id === lostItem.id);
        const foundRef = db.items.find((i) => i.id === foundItem.id);
        if (lostRef && lostRef.status === 'active') {
          lostRef.status = 'possible_match_found';
          lostRef.updatedAt = now;
        }
        if (foundRef && foundRef.status === 'active') {
          foundRef.status = 'possible_match_found';
          foundRef.updatedAt = now;
        }

        // Prevent duplicate notifications for the same match
        const notifyUser = (userId: string, item: ItemRecord, peer: ItemRecord) => {
          if (userId.startsWith('catalog_sample_')) return;
          createNotificationInDb(db, {
            userId,
            type: 'match_found' as NotificationType,
            title: `Possible Match Found (${record.overallScore}%)`,
            message: `Your ${item.type} item "${item.itemName}" matched "${peer.itemName}" in ${peer.city} (${record.overallScore}% similarity).`,
            relatedItemId: item.id,
            relatedMatchId: record.id,
          });
        };

        notifyUser(lostItem.userId, lostItem, foundItem);
        notifyUser(foundItem.userId, foundItem, lostItem);
      }

      return record;
    });

    if (saved) {
      results.push(saved);
    }
  }

  return results;
}

export async function runGlobalMatching(): Promise<MatchRecord[]> {
  const activeLost = await readDb((db) =>
    db.items.filter(
      (i) =>
        i.type === 'lost' &&
        i.status !== 'recovered' &&
        i.status !== 'closed' &&
        i.status !== 'expired'
    )
  );
  const allMatches: MatchRecord[] = [];
  for (const lost of activeLost.slice(0, 12)) {
    const itemMatches = await runMatchingForItem(lost.id);
    allMatches.push(...itemMatches);
  }
  return allMatches;
}
