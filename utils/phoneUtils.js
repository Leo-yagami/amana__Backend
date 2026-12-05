/**
 * Canonical Ethiopian Phone Number Utilities
 * Normalizes all representations (+251, 09, 07, spaced, unspaced)
 * into a single unified 9-digit subscriber core: [79]\d{8}
 */

/**
 * Extracts the 9-digit Ethiopian subscriber core (e.g. "968082964")
 * @param {string|null|undefined} phone
 * @returns {string|null}
 */
function extractEthiopianSubscriber(phone) {
  if (!phone || typeof phone !== 'string') return null;
  const digits = phone.replace(/\D/g, '');

  // 12 digits: 251 + 9 digits (from +251...)
  if (digits.length === 12 && digits.startsWith('251')) {
    const subscriber = digits.slice(3);
    if (/^[79]\d{8}$/.test(subscriber)) return subscriber;
  }

  // 10 digits: 0 + 9 digits (from 09... or 07...)
  if (digits.length === 10 && digits.startsWith('0')) {
    const subscriber = digits.slice(1);
    if (/^[79]\d{8}$/.test(subscriber)) return subscriber;
  }

  // 9 digits: direct subscriber (9... or 7...)
  if (digits.length === 9 && /^[79]\d{8}$/.test(digits)) {
    return digits;
  }

  return null;
}

/**
 * Normalizes to standard local ("09XXXXXXXX") or international ("+2519XXXXXXXX")
 * @param {string} phone
 * @param {'local'|'international'} [format='local']
 * @returns {string|null}
 */
function normalizeEthiopianPhone(phone, format = 'local') {
  const subscriber = extractEthiopianSubscriber(phone);
  if (!subscriber) return null;
  return format === 'international' ? `+251${subscriber}` : `0${subscriber}`;
}

/**
 * Generates an array of all equivalent phone representations
 * to query across legacy and formatted MongoDB documents
 * @param {string} phone
 * @returns {string[]}
 */
function getEthiopianPhoneVariants(phone) {
  const subscriber = extractEthiopianSubscriber(phone);
  if (!subscriber) return phone ? [phone.trim()] : [];

  return [
    `0${subscriber}`,
    `+251${subscriber}`,
    `+251 ${subscriber}`,
    `251${subscriber}`,
    subscriber,
    // Common 3-part grouping: +251 91 123 4567 or 091 123 4567
    `0${subscriber.slice(0, 2)} ${subscriber.slice(2, 5)} ${subscriber.slice(5)}`,
    `+251 ${subscriber.slice(0, 2)} ${subscriber.slice(2, 5)} ${subscriber.slice(5)}`,
  ];
}

/**
 * Validates whether string is a valid Ethiopian mobile number
 * @param {string} phone
 * @returns {boolean}
 */
function isValidEthiopianPhone(phone) {
  return extractEthiopianSubscriber(phone) !== null;
}

module.exports = {
  extractEthiopianSubscriber,
  normalizeEthiopianPhone,
  getEthiopianPhoneVariants,
  isValidEthiopianPhone,
};
