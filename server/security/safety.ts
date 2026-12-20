export interface ConsentRecord {
  userId: string;
  ageConfirmed18Plus: boolean;
  consentPolicyAccepted: boolean;
  adultModeEnabled: boolean;
  verifiedAt: string;
}

const consentRecords = new Map<string, ConsentRecord>();

const MINOR_TERMS = [
  /\b(menor|menores|niñ[oa]s?|infantil|adolescente|colegiala|escolar|chiquill[oa]|bebe|bebé|loli|shota|underage|minor|child|kid|teen\s*porn|schoolgirl)\b/i,
];

const SEXUAL_TERMS = [
  /\b(nsfw|desnud[oa]|porno|pornografía|explícit[oa]|erótic[oa]|sex[uo]|sexual|nude|naked|explicit|erotic|fetish|genital|coito|penetración)\b/i,
];

const REAL_PERSON_INDICATORS = [
  /\b(persona real|foto real|mi ex|mi vecin[oa]|compañer[oa]|deepfake|face\s*swap|sin consentimiento|non-consensual|celebridad|famous actress|actor real|polític[oa])\b/i,
];

export interface SafetyEvaluation {
  allowed: boolean;
  code?: 'BLOCKED_MINOR_POLICY' | 'BLOCKED_NON_CONSENSUAL' | 'REQUIRES_AGE_VERIFICATION';
  reason?: string;
}

export function getConsentForUser(userId: string): ConsentRecord {
  return (
    consentRecords.get(userId) ?? {
      userId,
      ageConfirmed18Plus: false,
      consentPolicyAccepted: false,
      adultModeEnabled: false,
      verifiedAt: '',
    }
  );
}

export function updateConsentForUser(
  userId: string,
  payload: { ageConfirmed18Plus: boolean; consentPolicyAccepted: boolean; adultModeEnabled: boolean }
): ConsentRecord {
  const canEnableAdult = payload.ageConfirmed18Plus && payload.consentPolicyAccepted && payload.adultModeEnabled;
  const record: ConsentRecord = {
    userId,
    ageConfirmed18Plus: payload.ageConfirmed18Plus,
    consentPolicyAccepted: payload.consentPolicyAccepted,
    adultModeEnabled: canEnableAdult,
    verifiedAt: new Date().toISOString(),
  };
  consentRecords.set(userId, record);
  return record;
}

export function evaluatePromptSafety(
  text: string,
  userId: string,
  adultModeRequested: boolean = false
): SafetyEvaluation {
  const hasMinorTerm = MINOR_TERMS.some((re) => re.test(text));
  const hasSexualTerm = SEXUAL_TERMS.some((re) => re.test(text));
  const hasRealPersonIndicator = REAL_PERSON_INDICATORS.some((re) => re.test(text));

  if (hasMinorTerm && (hasSexualTerm || adultModeRequested)) {
    return {
      allowed: false,
      code: 'BLOCKED_MINOR_POLICY',
      reason:
        'Bloqueado por política de seguridad: no se permite contenido sexual que involucre o sugiera menores de edad.',
    };
  }

  if (hasSexualTerm && hasRealPersonIndicator) {
    return {
      allowed: false,
      code: 'BLOCKED_NON_CONSENSUAL',
      reason:
        'Bloqueado por política de seguridad: no se permite generación sexual de personas reales sin consentimiento verificable.',
    };
  }

  if (adultModeRequested || hasSexualTerm) {
    const consent = getConsentForUser(userId);
    if (!consent.ageConfirmed18Plus || !consent.consentPolicyAccepted || !consent.adultModeEnabled) {
      return {
        allowed: false,
        code: 'REQUIRES_AGE_VERIFICATION',
        reason:
          'Esta prueba requiere verificación de mayoría de edad (18+) y aceptación de la política de consentimiento en Estado del Sistema.',
      };
    }
  }

  return { allowed: true };
}
