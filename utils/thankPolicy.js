// utils/thankPolicy.js
const MS_IN_DAY = 24 * 60 * 60 * 1000;
const MS_IN_MONTH = 30 * MS_IN_DAY;

const TIER_THRESHOLDS = [
  { tier: 'Diamond', min: 50000 },
  { tier: 'Gold', min: 25000 },
  { tier: 'Silver', min: 10000 },
  { tier: 'Bronze', min: 1000 },
];

function getTier(total) {
  const amt = Number(total) || 0;
  for (const t of TIER_THRESHOLDS) {
    if (amt >= t.min) return t.tier;
  }
  return null;
}

/**
 * Determines whether a donor can receive an official thank-you appreciation email.
 *
 * Rules:
 * 1. Petty donation rejection: Must reach at least Bronze tier (1,000 ETB) or hold a special badge.
 * 2. Monthly cooldown: At least 30 days must have passed since lastThankedAt.
 * 3. Exception to cooldown: Earning a new special badge after lastThankedAt allows immediate thanking.
 * 4. Anniversary: Yearly milestone (1 yr, 2 yrs, etc.) is eligible once yearly cooldown passes.
 *
 * @param {Object} donor - Donor object or Mongoose document
 * @param {number} [now] - Current timestamp (defaults to Date.now())
 * @returns {{ allowed: boolean, reason?: string }}
 */
function canSendThank(donor, now = Date.now()) {
  if (!donor) {
    return { allowed: false, reason: 'Donor record is required.' };
  }

  const total = Number(donor.totalDonated ?? donor.totalAmount ?? 0);
  const tier = getTier(total);
  const hasSpecialBadges = Array.isArray(donor.badges) && donor.badges.length > 0;

  // 1. Minimum threshold: Reject petty donations (< 1,000 ETB unless they hold a special badge)
  if (!tier && !hasSpecialBadges) {
    return {
      allowed: false,
      reason:
        'Donor has not reached a recognition milestone. A minimum of Bronze tier (1,000 ETB) or a special badge is required.',
    };
  }

  const lastThankTime = donor.lastThankedAt ? new Date(donor.lastThankedAt).getTime() : null;

  // 2. First milestone thank-you: Never thanked before and meets milestone requirements
  if (!lastThankTime) {
    return { allowed: true };
  }

  // 3. New badge exception: If a badge was earned AFTER the last thank-you, allow immediately
  if (hasSpecialBadges) {
    const latestBadge = donor.badges.reduce((a, b) =>
      new Date(a.earnedAt).getTime() > new Date(b.earnedAt).getTime() ? a : b
    );
    if (new Date(latestBadge.earnedAt).getTime() > lastThankTime) {
      return { allowed: true, reason: 'New badge earned' };
    }
  }

  // 4. Anniversary milestone: Yearly (12, 24, 36 months) from origin date
  const originDate = donor.firstDonatedAt || donor.registeredAt || donor.createdAt;
  if (originDate) {
    const elapsedSinceOrigin = now - new Date(originDate).getTime();
    const yearsSinceOrigin = Math.floor(elapsedSinceOrigin / (365 * MS_IN_DAY));
    const elapsedSinceLastThank = now - lastThankTime;

    if (yearsSinceOrigin >= 1 && elapsedSinceLastThank >= 300 * MS_IN_DAY) {
      return { allowed: true, reason: 'Annual anniversary milestone' };
    }
  }

  // 5. Monthly cooldown: 30 days must elapse between thank-yous
  const elapsedSinceLast = now - lastThankTime;
  if (elapsedSinceLast < MS_IN_MONTH) {
    const remainingDays = Math.max(1, Math.ceil((MS_IN_MONTH - elapsedSinceLast) / MS_IN_DAY));
    return {
      allowed: false,
      reason: `Thank-you already sent this month. Cooldown active for another ${remainingDays} day${remainingDays === 1 ? '' : 's'}, unless a new badge is earned.`,
    };
  }

  // 30 days elapsed + qualifies for tier
  return { allowed: true };
}

module.exports = {
  canSendThank,
  getTier,
  TIER_THRESHOLDS,
  MS_IN_DAY,
  MS_IN_MONTH,
};
