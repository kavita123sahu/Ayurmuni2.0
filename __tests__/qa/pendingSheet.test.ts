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
  hasReachedHomeSection,
} from '../../src/utils/assessmentPrompt';
import { notificationMatchesType } from '../../src/utils/notificationFilters';
import { isWithinConsultPeriod } from '../../src/utils/consultPeriod';
import { yogaCardSubtitle } from '../../src/utils/yogaUtils';
import { itemMatchesHealthConcern } from '../../src/utils/healthConcernMatch';
import { getDoctorNotifyState, isDoctorVerified, resolveFollowupRemaining, sortDoctorsByAvailability } from '../../src/utils/doctorUtils';
import { buildIosFcmDeviceBody } from '../../src/utils/applePushPayload';
import { isProductInfoStickyVisible } from '../../src/utils/productStickyBar';
import { extractOtpDigits } from '../../src/utils/otpAutofill';
import { formatWallClock } from '../../src/utils/clockTime';
import { getYogaSessionBreakdown } from '../../src/utils/yogaUtils';
import { prakritiQuestProgress } from '../../src/components/Questionnaire/questProgress';
import { isMetaConfigured } from '../../src/config/thirdParty';
import {
  getAppointmentShareMessage,
  getAppointmentShareUrl,
  getCarePlanShareMessage,
  getCarePlanShareUrl,
  getDoctorShareMessage,
  getDoctorShareUrl,
  getProductShareMessage,
  getProductShareUrl,
} from '../../src/utils/shareMessage';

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

describe('prakriti quest counter', () => {
  const keys = Array.from({ length: 16 }, (_, i) => String(i + 1));

  it('starts at question 1 of 16 with nothing answered', () => {
    expect(
      prakritiQuestProgress({
        questionCount: 16,
        stepKey: 'knowPrakriti',
        questionKeys: [],
        answeredKeys: [],
      }),
    ).toMatchObject({
      current: 1,
      total: 16,
      answered: 0,
      remaining: 16,
      percent: 0,
      label: 'Question 1 of 16',
    });
  });

  it('resumes on the next unanswered question', () => {
    expect(
      prakritiQuestProgress({
        questionCount: 16,
        stepKey: '6',
        questionKeys: keys,
        answeredKeys: ['1', '2', '3', '4', '5'],
      }),
    ).toMatchObject({
      current: 6,
      total: 16,
      answered: 5,
      remaining: 11,
      percent: 31,
      label: 'Question 6 of 16',
    });
  });
});

describe('yoga session breakdown', () => {
  it('reads every pose from the session payload', () => {
    const rows = getYogaSessionBreakdown({
      title: 'Morning flow',
      data: {
        pose_list: [
          { name: 'Tadasana', duration_minutes: 2 },
          { pose_name: 'Warrior II', start_time: '0:45' },
        ],
      },
    });
    expect(rows.map(row => row.title)).toEqual(['Tadasana', 'Warrior II']);
    expect(rows[0].time).toBe('2 min');
    expect(rows[1].time).toBe('0:45');
  });
});

describe('12-hour clock labels', () => {
  it('shows 6:00 PM instead of 18:00', () => {
    expect(formatWallClock('18:00')).toBe('6:00 PM');
    expect(formatWallClock('18.00')).toBe('6:00 PM');
    expect(formatWallClock('18:00:00')).toBe('6:00 PM');
    expect(formatWallClock('6:00 PM')).toBe('6:00 PM');
    expect(formatWallClock('09:15')).toBe('9:15 AM');
  });
});

describe('doctor verified flag', () => {
  it('reads is_verified from list and nested doctor payloads', () => {
    expect(isDoctorVerified({ is_verified: true })).toBe(true);
    expect(isDoctorVerified({ doctor: { is_verified: true } })).toBe(true);
    expect(isDoctorVerified({ is_verified: false })).toBe(false);
    expect(isDoctorVerified({})).toBe(false);
  });
});

describe('doctor notify flag', () => {
  it('reads is_notify from the doctors list payload', () => {
    expect(getDoctorNotifyState({ is_notify: true })).toBe(true);
    expect(getDoctorNotifyState({ is_notify: false })).toBe(false);
    expect(getDoctorNotifyState({ is_notified: true })).toBe(true);
    expect(getDoctorNotifyState({})).toBe(false);
  });
});

describe('home prakriti prompt timing', () => {
  it('waits until the medicine section enters the list', () => {
    expect(hasReachedHomeSection(0, 700, 900)).toBe(false);
    expect(hasReachedHomeSection(220, 700, 900)).toBe(true);
    expect(hasReachedHomeSection(0, 0, 100)).toBe(false);
  });
});

describe('Meta credentials', () => {
  it('treats the production app id and client token as configured', () => {
    expect(isMetaConfigured()).toBe(true);
  });
});

describe('product details sticky purchase bar', () => {
  it('stays pinned while product information is still on screen', () => {
    expect(
      isProductInfoStickyVisible({
        scrollY: 0,
        viewportHeight: 800,
        productInfoEndY: 1600,
        stickyBarHeight: 80,
      }),
    ).toBe(true);
  });

  it('hides when the product information section ends', () => {
    expect(
      isProductInfoStickyVisible({
        scrollY: 900,
        viewportHeight: 800,
        productInfoEndY: 1600,
        stickyBarHeight: 80,
      }),
    ).toBe(false);
  });

  it('hides the overlay once the inline bar above Trending reaches the screen', () => {
    expect(
      isProductInfoStickyVisible({
        scrollY: 880,
        viewportHeight: 800,
        productInfoEndY: 1600,
        stickyBarHeight: 80,
      }),
    ).toBe(false);
  });
});

describe('OTP autofill digits', () => {
  it('reads a 4-digit code from a full SMS body', () => {
    expect(extractOtpDigits('Your Ayurmuni OTP is 4821. Do not share it.')).toBe(
      '4821',
    );
    expect(extractOtpDigits('4821')).toBe('4821');
  });
});

describe('module share messages', () => {
  it('shares product name, size, price, and url', () => {
    expect(
      getProductShareMessage({
        name: 'Ashwagandha',
        size: '60 capsules',
        price: 299,
        url: getProductShareUrl('var-1'),
      }),
    ).toBe(
      [
        'Product: Ashwagandha',
        'Size: 60 capsules',
        'Price: ₹299',
        'https://www.ayurmuni.com/products/var-1',
      ].join('\n'),
    );
  });

  it('shares doctor and care plan details with a direct url', () => {
    expect(
      getDoctorShareMessage({
        name: 'Dr. Meera',
        specialty: 'Ayurveda',
        fee: 499,
        url: getDoctorShareUrl('doc-1'),
      }),
    ).toContain('https://www.ayurmuni.com/doctors/doc-1');
    expect(
      getCarePlanShareMessage({
        name: 'Wellness Care',
        duration: '90 days validity',
        price: 1999,
        url: getCarePlanShareUrl('pkg-2'),
      }),
    ).toBe(
      [
        'Care Plan: Wellness Care',
        '90 days validity',
        'Price: ₹1999',
        'https://www.ayurmuni.com/packages/pkg-2',
      ].join('\n'),
    );
  });

  it('shares an appointment url that opens the appointment screen', () => {
    expect(getAppointmentShareUrl('apt-123')).toBe(
      'https://www.ayurmuni.com/appointment/apt-123',
    );
    expect(
      getAppointmentShareMessage({
        doctorName: 'Dr. Meera',
        date: 'Friday, 01 January 2027',
        time: '10:00 AM',
        appointmentId: 'apt-123',
      }),
    ).toContain('https://www.ayurmuni.com/appointment/apt-123');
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
