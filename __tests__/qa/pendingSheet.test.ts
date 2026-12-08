import {
  composeStreetLine,
  isIndianPincodeShape,
  pincodeMatchesResult,
  withBuildingNumber,
} from '../../src/utils/addressLines';
import { formatWaterAmountLabel, waterLiterRowLabel } from '../../src/utils/waterLabels';
import {
  isPrakritiAssessmentDone,
  isVikritiAssessmentDone,
  shouldPromptPrakritiAssessment,
} from '../../src/utils/assessmentPrompt';
import { notificationMatchesType } from '../../src/utils/notificationFilters';
import { isWithinConsultPeriod } from '../../src/utils/consultPeriod';
import { yogaCardSubtitle } from '../../src/utils/yogaUtils';
import { itemMatchesHealthConcern } from '../../src/utils/healthConcernMatch';
import { resolveFollowupRemaining, sortDoctorsByAvailability } from '../../src/utils/doctorUtils';
import { buildIosFcmDeviceBody } from '../../src/utils/applePushPayload';

describe('address building number', () => {
  it('keeps the house number with the building name', () => {
    expect(composeStreetLine('42', 'Opus Medi', 'MG Road', 'Sector 99')).toBe(
      '42, Opus Medi',
    );
    expect(composeStreetLine('', '', 'MG Road', '')).toBe('MG Road');
  });

  it('rejects a pincode that is not a real 6-digit Indian PIN', () => {
    expect(isIndianPincodeShape('122001')).toBe(true);
    expect(isIndianPincodeShape('000000')).toBe(false);
    expect(isIndianPincodeShape('12200')).toBe(false);
    expect(pincodeMatchesResult('122001', '122001')).toBe(true);
    expect(pincodeMatchesResult('122001', '110001')).toBe(false);
  });

  it('adds a missing house number in front of a place name', () => {
    expect(withBuildingNumber('Opus Medi', '42')).toBe('42, Opus Medi');
    expect(withBuildingNumber('42, Opus Medi', '42')).toBe('42, Opus Medi');
  });
});

describe('water goal labels', () => {
  it('keeps half litres instead of rounding down to 2 L or 3 L', () => {
    expect(formatWaterAmountLabel(2500)).toBe('2.5 L');
    expect(formatWaterAmountLabel(3500)).toBe('3.5 L');
    expect(formatWaterAmountLabel(2000)).toBe('2 L');
  });

  it('labels the last glass row with the real total, not the next whole litre', () => {
    expect(waterLiterRowLabel(9, 250)).toBe('2.5 L');
    expect(waterLiterRowLabel(13, 250)).toBe('3.5 L');
  });
});

describe('assessment prompts', () => {
  it('does not ask again after prakriti or vikriti is already saved', () => {
    const done = {
      prakriti_progress: 40,
      prakriti_type: 'Pitta',
      vikriti_progress: 20,
      vikriti: 'Vata imbalance',
    };
    expect(isPrakritiAssessmentDone(done)).toBe(true);
    expect(isVikritiAssessmentDone(done)).toBe(true);
    expect(shouldPromptPrakritiAssessment(done)).toBe(false);
  });

  it('asks for prakriti only while it is unfinished', () => {
    expect(shouldPromptPrakritiAssessment({ prakriti_progress: 20 })).toBe(true);
    expect(shouldPromptPrakritiAssessment({ prakriti_progress: 100 })).toBe(false);
  });
});

describe('follow-up notification filter', () => {
  const followUp = {
    type: 'followup',
    title: 'Follow-up due',
    description: 'Book your next visit',
  };
  const order = {
    type: 'order',
    title: 'Order shipped',
    description: 'Your package is on the way',
  };

  it('keeps follow-up rows and hides other types', () => {
    expect(notificationMatchesType(followUp, 'follow_up')).toBe(true);
    expect(notificationMatchesType(order, 'follow_up')).toBe(false);
    expect(notificationMatchesType(order, 'all')).toBe(true);
  });

  it('matches follow-up wording when the type field is an appointment', () => {
    expect(
      notificationMatchesType(
        {
          type: 'appointment',
          title: 'Follow up reminder',
          description: 'Your follow-up is tomorrow',
        },
        'follow_up',
      ),
    ).toBe(true);
  });
});

describe('consultation history period', () => {
  const now = new Date('2026-12-07T10:00:00.000Z');

  it('keeps a visit from this month in the 30 day tab', () => {
    expect(
      isWithinConsultPeriod(
        { appointment_date: '2026-11-20T10:00:00.000Z' },
        'last_30_days',
        now,
      ),
    ).toBe(true);
  });

  it('drops an older visit from the 30 day tab', () => {
    expect(
      isWithinConsultPeriod(
        { appointment_date: '2026-08-01T10:00:00.000Z' },
        'last_30_days',
        now,
      ),
    ).toBe(false);
    expect(
      isWithinConsultPeriod(
        { appointment_date: '2026-08-01T10:00:00.000Z' },
        'last_6_months',
        now,
      ),
    ).toBe(true);
  });
});

describe('yoga card labels', () => {
  it('hides a description that repeats the title', () => {
    expect(yogaCardSubtitle('Morning Flow', 'Morning Flow')).toBe('');
    expect(yogaCardSubtitle('Morning Flow', '20 minutes for digestion')).toBe(
      '20 minutes for digestion',
    );
  });
});

describe('health concern matching', () => {
  it('matches a nested health category object', () => {
    expect(
      itemMatchesHealthConcern(
        { health_category: { id: 'cat-1', name: 'Digestion' } },
        { healthCategoryId: 'cat-1', strict: true },
      ),
    ).toBe(true);
  });

  it('hides a session tagged with a different disease', () => {
    expect(
      itemMatchesHealthConcern(
        { health_disease_id: 'other' },
        { healthDiseaseId: 'acidity', strict: true },
      ),
    ).toBe(false);
  });
});

describe('doctor availability order', () => {
  it('puts doctors who can take a booking ahead of the rest', () => {
    const ordered = sortDoctorsByAvailability([
      { id: 'a', has_availability: false, available_slots_count: 0 },
      { id: 'b', has_availability: true, available_slots_count: 2 },
      { id: 'c', is_available: true, available_slots_count: 5 },
    ]);
    expect(ordered.map(item => item.id)).toEqual(['c', 'b', 'a']);
  });
});

describe('follow-up booking access', () => {
  it('treats a remaining follow-up count as bookable', () => {
    expect(resolveFollowupRemaining({ followup_count: 2 })).toBe(2);
    expect(resolveFollowupRemaining({ follow_up: { remaining: 1 } })).toBe(1);
    expect(resolveFollowupRemaining({})).toBeNull();
  });
});

describe('iOS FCM device payload', () => {
  it('sends the token as an iOS Firebase registration', () => {
    expect(buildIosFcmDeviceBody('  abc123  ')).toEqual({
      fcm_token: 'abc123',
      platform: 'ios',
      provider: 'fcm',
    });
    expect(buildIosFcmDeviceBody('').fcm_token).toBe('');
  });
});
