import type { ItemRecord, MatchCandidate, ItemDTO } from './types.ts';

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'near',
  'lost',
  'found',
  'item',
  'my',
  'a',
  'an',
  'in',
  'on',
  'at',
  'of',
  'to',
  'or',
  'by',
  'is',
  'left',
  'missing',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

function daysBetween(dateA: string, dateB: string): number {
  const a = new Date(dateA).getTime();
  const b = new Date(dateB).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 999;
  return Math.abs(Math.round((a - b) / (1000 * 60 * 60 * 24)));
}

export interface RawMatchResult {
  itemAId: string;
  itemBId: string;
  score: number;
  reasons: string[];
}

export function evaluateMatchPair(lost: ItemRecord, found: ItemRecord): RawMatchResult | null {
  if (lost.type !== 'lost' || found.type !== 'found') return null;
  if (lost.status === 'Returned' || found.status === 'Returned') return null;

  let score = 0;
  const reasons: string[] = [];

  if (lost.category === found.category) {
    score += 40;
    reasons.push(`Same category (${lost.category})`);
  }

  const lostTitleTokens = new Set(tokenize(lost.title));
  const foundTitleTokens = new Set(tokenize(found.title));
  const lostDescTokens = new Set(tokenize(lost.description));
  const foundDescTokens = new Set(tokenize(found.description));

  const sharedTitle: string[] = [];
  for (const token of lostTitleTokens) {
    if (foundTitleTokens.has(token)) {
      sharedTitle.push(token);
    }
  }

  const sharedDesc: string[] = [];
  for (const token of lostDescTokens) {
    if (foundDescTokens.has(token) && !sharedTitle.includes(token)) {
      sharedDesc.push(token);
    }
  }

  if (sharedTitle.length > 0) {
    const titleScore = Math.min(35, sharedTitle.length * 18);
    score += titleScore;
    reasons.push(`Matching item keywords (${sharedTitle.slice(0, 3).join(', ')})`);
  } else if (sharedDesc.length > 0) {
    const descScore = Math.min(20, sharedDesc.length * 7);
    score += descScore;
    reasons.push(`Similar description details (${sharedDesc.slice(0, 3).join(', ')})`);
  }

  const lostLoc = lost.location.toLowerCase().trim();
  const foundLoc = found.location.toLowerCase().trim();
  if (lostLoc === foundLoc || lostLoc.includes(foundLoc) || foundLoc.includes(lostLoc)) {
    score += 20;
    reasons.push(`Same campus area (${lost.location})`);
  } else {
    const lostLocTokens = new Set(tokenize(lostLoc));
    const foundLocTokens = new Set(tokenize(foundLoc));
    const sharedLoc = [...lostLocTokens].filter((t) => foundLocTokens.has(t));
    if (sharedLoc.length > 0) {
      score += 12;
      reasons.push(`Nearby building (${sharedLoc.join(', ')})`);
    }
  }

  const dayDiff = daysBetween(lost.eventDate, found.eventDate);
  if (dayDiff <= 7) {
    score += 5;
    reasons.push(`Reported within ${dayDiff === 0 ? 'the same day' : `${dayDiff} days`}`);
  }

  if (score < 45) return null;

  return {
    itemAId: lost.id,
    itemBId: found.id,
    score: Math.min(98, score),
    reasons,
  };
}

export function computeAllMatches(items: ItemRecord[]): Map<string, Array<{ matchedId: string; score: number; reasons: string[] }>> {
  const matchMap = new Map<string, Array<{ matchedId: string; score: number; reasons: string[] }>>();

  const lostItems = items.filter((i) => i.type === 'lost' && i.status !== 'Returned');
  const foundItems = items.filter((i) => i.type === 'found' && i.status !== 'Returned');

  for (const lost of lostItems) {
    for (const found of foundItems) {
      const result = evaluateMatchPair(lost, found);
      if (!result) continue;

      const listA = matchMap.get(lost.id) ?? [];
      listA.push({ matchedId: found.id, score: result.score, reasons: result.reasons });
      matchMap.set(lost.id, listA);

      const listB = matchMap.get(found.id) ?? [];
      listB.push({ matchedId: lost.id, score: result.score, reasons: result.reasons });
      matchMap.set(found.id, listB);
    }
  }

  for (const [, list] of matchMap) {
    list.sort((a, b) => b.score - a.score);
  }

  return matchMap;
}

export function buildMatchCandidates(
  itemId: string,
  matchMap: Map<string, Array<{ matchedId: string; score: number; reasons: string[] }>>,
  itemDtoMap: Map<string, ItemDTO>,
): MatchCandidate[] {
  const raw = matchMap.get(itemId) ?? [];
  const results: MatchCandidate[] = [];
  for (const entry of raw) {
    const matchedItem = itemDtoMap.get(entry.matchedId);
    if (!matchedItem) continue;
    results.push({
      matchedItemId: entry.matchedId,
      score: entry.score,
      reasons: entry.reasons,
      matchedItem,
    });
  }
  return results;
}
