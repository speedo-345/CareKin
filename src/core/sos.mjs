/**
 * Pure SOS contact validation and safe handoff link builders.
 * Browsers cannot silently dial, SMS, or send WhatsApp in the background;
 * these helpers produce explicit handoff URIs and accurate user disclosures.
 */

export function normalizeSosPhone(raw) {
  const input = String(raw ?? '').trim();
  if (!input) {
    return { valid: false, empty: true, dialable: '', digitsOnly: '', hasCountryCode: false, display: '' };
  }

  // Reject characters other than digits, leading +, spaces, hyphens, dots, or parentheses.
  if (!/^\+?[\d\s().-]+$/.test(input)) {
    return { valid: false, empty: false, dialable: '', digitsOnly: '', hasCountryCode: false, display: input };
  }

  const hasPlus = input.startsWith('+');
  const digitsOnly = input.replace(/\D/g, '');
  if (digitsOnly.length < 7 || digitsOnly.length > 15) {
    return { valid: false, empty: false, dialable: '', digitsOnly, hasCountryCode: hasPlus, display: input };
  }

  const dialable = hasPlus ? `+${digitsOnly}` : digitsOnly;
  return {
    valid: true,
    empty: false,
    dialable,
    digitsOnly,
    hasCountryCode: hasPlus,
    display: input
  };
}

export function buildSosMessage(profile, routineTitle) {
  const name = profile?.preferredName?.trim();
  const who = name ? `${name} (via Familiar Play)` : 'Familiar Play user';
  const activityNote = routineTitle ? ` Current activity: ${routineTitle}.` : '';
  return `SOS help request from ${who}. Please call or check in as soon as possible.${activityNote}`;
}

export function buildSosTargets(profile, routineTitle) {
  const contactName = String(profile?.sosContactName ?? '').trim();
  const parsed = normalizeSosPhone(profile?.sosContactPhone);
  const messageText = buildSosMessage(profile, routineTitle);
  const encodedBody = encodeURIComponent(messageText);

  if (!parsed.valid) {
    return {
      hasContact: false,
      invalidPhone: !parsed.empty,
      contactName,
      contactPhone: parsed.display,
      hasCountryCode: false,
      messageText,
      telHref: null,
      smsHref: null,
      whatsappHref: null
    };
  }

  return {
    hasContact: true,
    invalidPhone: false,
    contactName: contactName || 'Caregiver',
    contactPhone: parsed.display,
    dialable: parsed.dialable,
    hasCountryCode: parsed.hasCountryCode,
    messageText,
    telHref: `tel:${parsed.dialable}`,
    smsHref: `sms:${parsed.dialable}?body=${encodedBody}`,
    whatsappHref: `https://wa.me/${parsed.digitsOnly}?text=${encodedBody}`
  };
}
