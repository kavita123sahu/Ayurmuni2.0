import { createStructuredDocumentPdf, type PdfTextSection, type StructuredDocumentPdfInput } from './documentPdfLayout';
import { formatRupee } from './currencyUtils';
import {
  getMedicineDiscountPercent,
  getMedicineGstPercent,
  getPrescribedPackagePricing,
  getPrescribedPackages,
  getPrescriptionConsultationFee,
  getPrescriptionPaidTotal,
  getPrescriptionPaymentLines,
  splitInclusiveGst,
} from './prescriptionPricing';
import {
  buildBillToBlock,
  buildShipToBlock,
  buildWellnessFromBlock,
  mergeWithInvoiceSellerDefaults,
} from './documentPdfDataUtils';
import {
  formatConsultationId,
  formatPrescriptionId,
} from './formatDisplayId';
import { getDoctorLocationLine } from './doctorSlipUtils';
import { getDoctorReferrals } from '../services/DoctorReferralService';
import { getAppointmentDetail } from '../services/ConsultServce';
import {
  collectPrescriptionReferrals,
  extractReferralList,
  getPrescriptionReferralLines,
  referralMatchesAppointment,
  type DoctorReferral,
} from './doctorReferralUtils';
import {
  formatIssuedLabel,
  getAllergiesList,
  getConcernText,
  getDiagnosisText,
  getDietAdvice,
  getDoList,
  getDontList,
  getFollowUpInfo,
  getMedicineItems,
  getMedicineMrp,
  getMedicineQuantity,
  getMedicineScheduleChips,
  getMedicineUnitPrice,
  getPastIllnessText,
  getFamilyHistoryText,
  getPersonalHistoryLines,
  getGynaecologicalLines,
  getPaymentAmount,
  getRecommendedDietPlans,
  getSuggestionList,
  getSymptomDescription,
  normalizePrescriptionPayload,
  parseAmount,
} from './prescriptionDetailUtils';

const pick = (...values: any[]) => {
  for (const value of values) {
    if (value == null) continue;
    const text = String(value).trim();
    if (text) return text;
  }
  return '';
};

const money = (value: number | string | undefined | null) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return '-';
  return num.toFixed(2);
};

const buildMedicineTableRow = (med: any, index: number) => {
  const name = pick(
    med?.medicine_name,
    med?.name,
    med?.product_name,
    med?.title,
  ) || `Medicine ${index + 1}`;

  const subtitle = pick(
    med?.product_name,
    med?.description,
    med?.brand_name,
    med?.composition,
  );
  const subtitleLine =
    subtitle && subtitle.toLowerCase() !== name.toLowerCase()
      ? ` (${subtitle})`
      : '';

  const chips = getMedicineScheduleChips(med);
  const schedule = chips.map(c => `${c.caption}: ${c.label}`).join(', ');
  const instruction = pick(
    med?.instruction,
    med?.instructions,
    med?.notes,
    med?.advice,
  );

  const unitPrice = getMedicineUnitPrice(med);
  const unitMrp = getMedicineMrp(med);
  const qty = getMedicineQuantity(med);
  const lineTotal = unitPrice != null ? unitPrice * qty : null;
  const lineMrp = (unitMrp ?? unitPrice ?? 0) * qty;
  const gstPercent = getMedicineGstPercent(med);
  const discountPercent = getMedicineDiscountPercent(med, unitMrp, unitPrice);
  const split =
    lineTotal != null
      ? splitInclusiveGst(lineTotal, gstPercent)
      : { taxable: 0, tax: 0 };
  const mrpNote =
    unitMrp != null && unitPrice != null && unitMrp > unitPrice
      ? `MRP ${money(unitMrp)}`
      : '';
  const discountNote =
    discountPercent > 0
      ? `${Number(discountPercent.toFixed(2))}% off`
      : '';
  const gstNote = gstPercent > 0 ? `GST ${Number(gstPercent.toFixed(2))}%` : '';

  const description = [
    name + subtitleLine,
    schedule,
    instruction,
    mrpNote,
    discountNote,
    gstNote,
  ]
    .filter(Boolean)
    .join(' | ');

  return {
    sno: index + 1,
    description,
    qty: String(qty),
    rate: unitPrice != null ? money(unitPrice) : '-',
    taxableValue: lineTotal != null ? money(split.taxable) : '-',
    tax: lineTotal != null ? money(split.tax) : '-',
    total: lineTotal != null ? money(lineTotal) : '-',
    qtyNum: qty,
    lineTotalNum: lineTotal ?? 0,
    lineMrpNum: lineTotal != null ? lineMrp : 0,
    lineTaxableNum: lineTotal != null ? split.taxable : 0,
    lineTaxNum: lineTotal != null ? split.tax : 0,
    gstPercent,
  };
};

const rupee = (value: number) => formatRupee(value, { decimals: 2 });

const signedRupee = (value: number | string) => {
  const n = Number(value);
  return n < 0 ? `- ${rupee(Math.abs(n))}` : formatRupee(value, { decimals: 2 });
};

const buildPackageTableRow = (
  pkg: ReturnType<typeof getPrescribedPackagePricing>,
  index: number,
) => {
  const discountPercent =
    pkg.discount > 0 && pkg.original ? (pkg.discount / pkg.original) * 100 : 0;
  const description = [
    `Package Plan: ${pkg.name}`,
    pkg.category,
    pkg.validityDays ? `Validity: ${pkg.validityDays} days` : '',
    pkg.discount > 0 ? `MRP ${money(pkg.original)}` : '',
    discountPercent > 0 ? `${Number(discountPercent.toFixed(2))}% off` : '',
    pkg.gst > 0 && pkg.gstPercent > 0 ? `GST ${Number(pkg.gstPercent.toFixed(2))}%` : '',
  ]
    .filter(Boolean)
    .join(' | ');
  const planTotal = pkg.total != null ? pkg.total - pkg.platformFee : null;
  const rows = [
    {
      sno: index + 1,
      description,
      qty: '1',
      rate: pkg.selling != null ? money(pkg.selling) : '-',
      taxableValue: pkg.selling != null ? money(pkg.selling) : '-',
      tax: planTotal != null ? money(pkg.gst) : '-',
      total: planTotal != null ? money(planTotal) : '-',
      qtyNum: 1,
      lineTotalNum: planTotal ?? 0,
      lineMrpNum: planTotal != null ? (pkg.original ?? pkg.selling ?? 0) : 0,
      lineTaxableNum: planTotal != null ? pkg.selling ?? 0 : 0,
      lineTaxNum: planTotal != null ? pkg.gst : 0,
      gstPercent: pkg.gstPercent,
    },
  ];
  if (pkg.platformFee > 0 && planTotal != null) {
    rows.push({
      sno: index + 2,
      description: `Platform fee (${pkg.name})`,
      qty: '1',
      rate: money(pkg.platformFee),
      taxableValue: money(pkg.platformFee),
      tax: money(0),
      total: money(pkg.platformFee),
      qtyNum: 0,
      lineTotalNum: pkg.platformFee,
      lineMrpNum: 0,
      lineTaxableNum: pkg.platformFee,
      lineTaxNum: 0,
      gstPercent: 0,
    });
  }
  return rows;
};

const buildPatientBillTo = (data: any, patient: any) => {
  const block = buildBillToBlock({
    ...data,
    patient_name: pick(patient?.patient_name, patient?.name),
    patient,
  });

  const demo = [
    patient?.age != null ? `Age ${patient.age}` : '',
    patient?.gender ? String(patient.gender) : '',
    patient?.relation ? String(patient.relation) : '',
  ]
    .filter(Boolean)
    .join(' · ');

  if (demo) {
    block.lines.splice(1, 0, demo);
  }

  return block;
};

const buildPatientShipTo = (patient: any): StructuredDocumentPdfInput['shipTo'] => {
  if (!patient) return null;
  const name = pick(patient?.patient_name, patient?.name);
  const address =
    typeof patient?.address === 'string'
      ? patient.address
      : [
          patient?.address?.address_line_1,
          patient?.address?.city,
          patient?.address?.state,
          patient?.pincode,
        ]
          .filter(Boolean)
          .join(', ');

  const lines = [name, address].filter(Boolean);
  if (!lines.length) return null;
  return { title: 'Ship To', lines };
};

const pushSection = (
  sections: PdfTextSection[],
  title: string,
  lines: string[],
  bullet = false,
) => {
  const filtered = lines.map(l => String(l).trim()).filter(Boolean);
  if (filtered.length) {
    sections.push({ title, lines: filtered, bullet });
  }
};

const buildPaymentMeta = (data: any, appointment: any) => {
  const method = pick(
    data?.payment?.payment_method,
    data?.payment?.mode,
    appointment?.payment?.payment_method,
  );
  const status = pick(
    data?.payment?.payment_status,
    data?.payment?.status,
    appointment?.payment?.payment_status,
    appointment?.payment?.status,
  );

  const parts = [
    method ? `Method: ${method}` : '',
    status ? `Status: ${status}` : '',
  ].filter(Boolean);

  return parts.join(' · ') || '-';
};

const consultationFeeLabel = (data: any) => {
  const amount = getPrescriptionConsultationFee(data);
  return amount != null ? money(amount) : '';
};

const paidTotalLabel = (data: any) => {
  const amount = getPrescriptionPaidTotal(data) ?? parseAmount(getPaymentAmount(data));
  return amount != null ? money(amount) : '';
};

const resolvePrescriptionReferrals = async (
  data: any,
  lookupIds: Array<string | null | undefined>,
): Promise<DoctorReferral[]> => {
  const fromPayload = collectPrescriptionReferrals(data);
  const ids = lookupIds.map(id => String(id || '').trim()).filter(Boolean);
  if (!ids.length) return fromPayload;

  try {
    const loadType = async (referralType: 'doctor' | 'allopathy') => {
      let rows: DoctorReferral[] = [];
      for (const appointmentId of ids) {
        const response = await getDoctorReferrals({
          referral_type: referralType,
          appointment_id: appointmentId,
          page: 1,
          page_size: 50,
        });
        rows = extractReferralList(response).filter(item =>
          referralMatchesAppointment(item, ids),
        );
        if (rows.length) break;
      }
      if (!rows.length) {
        const fallback = await getDoctorReferrals({
          referral_type: referralType,
          page: 1,
          page_size: 100,
        });
        rows = extractReferralList(fallback).filter(item =>
          referralMatchesAppointment(item, ids),
        );
      }
      return rows.filter(item => {
        const type = String(item?.referral_type || '').trim().toLowerCase();
        return !type || type === referralType;
      });
    };
    const [doctorRows, allopathyRows] = await Promise.all([
      loadType('doctor'),
      loadType('allopathy'),
    ]);
    let merged = collectPrescriptionReferrals({
      referrals: [...fromPayload, ...doctorRows, ...allopathyRows],
    });
    if (!merged.length) {
      for (const lookupId of ids) {
        try {
          const detail = await getAppointmentDetail(lookupId);
          merged = collectPrescriptionReferrals(detail?.data ?? detail);
          if (merged.length) break;
        } catch {
          // Try the next appointment / consultation id.
        }
      }
    }
    return merged;
  } catch {
    return fromPayload;
  }
};

/** Full prescription PDF — mirrors PrescriptionDetail screen content. */
export async function buildPrescriptionPdfFromData(
  data: any,
): Promise<Uint8Array> {
  const normalized = normalizePrescriptionPayload(data);
  const prescription = normalized.prescription;
  const doctor = normalized.doctor ?? data?.doctor ?? {};
  const patient = normalized.patient ?? data?.patient ?? {};
  const appointment = normalized.appointment ?? data?.appointment ?? {};

  const doctorName = pick(
    doctor?.doctor_name,
    doctor?.name,
    doctor?.full_name,
    data?.info?.doctor_name,
  );
  const specialization = Array.isArray(doctor?.doctor_specialization)
    ? doctor.doctor_specialization.join(', ')
    : pick(doctor?.doctor_specialization, doctor?.specialization);

  const medicines = getMedicineItems(prescription);
  console.log('PRESCRIPTION_PDF_ITEMS =>', JSON.stringify(medicines));
  const medicineRows = medicines.map(buildMedicineTableRow);
  const medicineTotalSum = medicineRows.reduce((sum, row) => sum + row.lineTotalNum, 0);
  const medicineMrpSum = medicineRows.reduce((sum, row) => sum + row.lineMrpNum, 0);
  const medicineTaxableSum = medicineRows.reduce((sum, row) => sum + row.lineTaxableNum, 0);
  const medicineTaxSum = medicineRows.reduce((sum, row) => sum + row.lineTaxNum, 0);
  const totalQty = medicineRows.reduce((sum, row) => sum + row.qtyNum, 0);
  console.log('PRESCRIPTION_PDF_TOTALS =>', {
    totalQty,
    medicineMrpSum,
    medicineTotalSum,
  });

  const packages = getPrescribedPackages(data, prescription).map(getPrescribedPackagePricing);
  const packageRows = packages.reduce<ReturnType<typeof buildPackageTableRow>>(
    (rows, pkg) => [...rows, ...buildPackageTableRow(pkg, medicineRows.length + rows.length)],
    [],
  );
  const tableRows = [...medicineRows, ...packageRows];
  const tableTotalSum = tableRows.reduce((sum, row) => sum + row.lineTotalNum, 0);
  const tableTaxableSum = tableRows.reduce((sum, row) => sum + row.lineTaxableNum, 0);
  const tableTaxSum = tableRows.reduce((sum, row) => sum + row.lineTaxNum, 0);
  const tableQty = tableRows.reduce((sum, row) => sum + row.qtyNum, 0);

  const lineItems =
    tableRows.length > 0
      ? tableRows.map(
          ({
            lineTotalNum: _t,
            lineMrpNum: _m,
            lineTaxableNum: _x,
            lineTaxNum: _g,
            qtyNum: _q,
            gstPercent: _p,
            ...row
          }) => row,
        )
      : [
          {
            sno: 1,
            description: 'No medicines prescribed',
            qty: '-',
            rate: '-',
            taxableValue: '-',
            tax: '-',
            total: '-',
          },
        ];

  const concernText = getConcernText(data);
  const diagnosisText = getDiagnosisText(prescription);
  const symptomText = getSymptomDescription(prescription);
  // Match Prescription Detail UI — chief complaint uses symptom/chief fields first
  const chiefComplaint = symptomText || concernText;
  const appointmentNotes = pick(
    appointment?.appointment_notes,
    data?.appointment_notes,
  );
  const followUp = getFollowUpInfo(prescription, appointment);
  const dietPlans = getRecommendedDietPlans(data);
  const dietItems = getDietAdvice(prescription);
  const doItems = getDoList(prescription);
  const dontItems = getDontList(prescription);
  const suggestions = getSuggestionList(prescription);
  const allergies = getAllergiesList(prescription);
  const pastIllnessText = getPastIllnessText(prescription);
  const familyHistoryText = getFamilyHistoryText(prescription);
  const personalHistory = getPersonalHistoryLines(prescription);
  const gynaecological = getGynaecologicalLines(prescription);
  const doctorLocation = getDoctorLocationLine(doctor);
  const referralRows = await resolvePrescriptionReferrals(data, [
    normalized.appointmentId,
    appointment?.appointment_id,
    appointment?.id,
    data?.appointment_id,
    normalized.consultationId,
    appointment?.consultation_id,
    data?.consultation_id,
  ]);
  const referralLines = getPrescriptionReferralLines(referralRows);

  const sections: PdfTextSection[] = [];

  if (referralLines.length) {
    pushSection(sections, 'Referral', referralLines);
  }

  if (chiefComplaint) {
    pushSection(sections, 'Chief Complaint', [chiefComplaint]);
  }

  if (allergies.length) {
    pushSection(sections, 'Allergies', allergies, true);
  }

  if (pastIllnessText) {
    pushSection(sections, 'Past Illness', [pastIllnessText]);
  }

  if (familyHistoryText) {
    pushSection(sections, 'Family History', [familyHistoryText]);
  }

  if (personalHistory.length) {
    pushSection(sections, 'Personal History', personalHistory);
  }

  if (gynaecological.length) {
    pushSection(sections, 'Gynaecological History', gynaecological);
  }

  if (
    diagnosisText &&
    diagnosisText.toLowerCase() !== chiefComplaint.toLowerCase()
  ) {
    pushSection(sections, 'Diagnosis', [diagnosisText]);
  }

  if (appointmentNotes) {
    pushSection(sections, 'Notes', [appointmentNotes]);
  }

  if (dietPlans.length) {
    pushSection(
      sections,
      'Recommended Diet Plans',
      dietPlans.map(d =>
        [
          pick(d?.name, d?.title, d?.diet_name) || 'Diet Plan',
          d?.avg_daily_calories != null
            ? `~${Math.round(Number(d.avg_daily_calories))} kcal/day`
            : '',
          d?.meals_per_day != null ? `${d.meals_per_day} meals/day` : '',
        ]
          .filter(Boolean)
          .join(' · '),
      ),
      true,
    );
  }

  if (packages.length) {
    pushSection(
      sections,
      'Recommended Care Plans',
      packages.map(pkg =>
        [
          pkg.name,
          pkg.category,
          pkg.selling != null ? rupee(pkg.selling) : '',
          pkg.validityDays ? `${pkg.validityDays} days validity` : '',
        ]
          .filter(Boolean)
          .join(' · '),
      ),
      true,
    );
  }

  if (dietItems.length) {
    pushSection(sections, 'Diet Advice', dietItems, true);
  }

  if (suggestions.length) {
    pushSection(sections, 'Patient Instructions', suggestions, true);
  }

  if (doItems.length || dontItems.length) {
    if (doItems.length) {
      pushSection(sections, "Do's", doItems, true);
    }
    if (dontItems.length) {
      pushSection(sections, "Don'ts", dontItems, true);
    }
  }

  if (followUp.hasContent) {
    const followLines = [
      followUp.dateLabel ? `Date: ${followUp.dateLabel}` : '',
      followUp.reason ? `Reason: ${followUp.reason}` : '',
      followUp.notes ? `Notes: ${followUp.notes}` : '',
      followUp.status ? `Status: ${followUp.status}` : '',
    ].filter(Boolean);
    pushSection(sections, 'Follow-up', followLines);
  }

  const physicianLines = [
    doctorName || 'Doctor',
    specialization ? `Specialization: ${specialization}` : '',
    doctorLocation ? `Location: ${doctorLocation}` : '',
    pick(doctor?.phone, doctor?.mobile, doctor?.contact_number)
      ? `Phone: ${pick(doctor?.phone, doctor?.mobile, doctor?.contact_number)}`
      : '',
    doctor?.email ? `Email: ${doctor.email}` : '',
  ].filter(Boolean);

  if (medicineTotalSum > 0) {
    const discount = medicineMrpSum - medicineTotalSum;
    pushSection(sections, 'Medicine Price Summary', [
      `Total quantity: ${totalQty}`,
      `Total MRP: ${formatRupee(medicineMrpSum, { decimals: 2 })}`,
      discount > 0 ? `Discount: - ${formatRupee(discount, { decimals: 2 })}` : '',
      medicineTaxSum > 0
        ? `Taxable amount: ${formatRupee(medicineTaxableSum, { decimals: 2 })}`
        : '',
      medicineTaxSum > 0
        ? `GST: ${formatRupee(medicineTaxSum, { decimals: 2 })}`
        : '',
      `Total amount: ${formatRupee(medicineTotalSum, { decimals: 2 })}`,
    ]);
  }

  const pricedPackages = packages.filter(pkg => pkg.total != null && pkg.total > 0);
  if (pricedPackages.length) {
    const sumOf = (read: (pkg: (typeof pricedPackages)[number]) => number) =>
      pricedPackages.reduce((sum, pkg) => sum + read(pkg), 0);
    const originalSum = sumOf(pkg => (pkg.discount > 0 ? pkg.original ?? 0 : pkg.selling ?? 0));
    const discountSum = sumOf(pkg => pkg.discount);
    const platformSum = sumOf(pkg => pkg.platformFee);
    const gstSum = sumOf(pkg => pkg.gst);
    const gstRates = [...new Set(pricedPackages.filter(pkg => pkg.gst > 0).map(pkg => pkg.gstPercent))];
    pushSection(sections, 'Package Plan Price Summary', [
      `Total quantity: ${pricedPackages.length}`,
      `Total MRP: ${rupee(originalSum)}`,
      discountSum > 0 ? `Discount: ${signedRupee(-discountSum)}` : '',
      gstSum > 0 || platformSum > 0
        ? `Taxable amount: ${rupee(sumOf(pkg => pkg.selling ?? 0))}`
        : '',
      platformSum > 0 ? `Platform fee: ${rupee(platformSum)}` : '',
      gstSum > 0
        ? `${gstRates.length === 1 && gstRates[0] > 0 ? `GST (${gstRates[0]}%)` : 'GST'}: ${rupee(gstSum)}`
        : '',
      `Total amount: ${rupee(sumOf(pkg => pkg.total ?? 0))}`,
    ]);
  }

  const paymentLines = getPrescriptionPaymentLines({
    ...data,
    appointment,
    payment: data?.payment ?? appointment?.payment,
  });
  if (paymentLines.length) {
    pushSection(
      sections,
      'Payment Breakdown',
      paymentLines.map(line => `${line.label}: ${signedRupee(line.value)}`),
    );
  }

  pushSection(sections, 'Prescribing Physician', physicianLines);

  const paymentMeta = buildPaymentMeta(data, appointment);
  const consultationFee = consultationFeeLabel({
    ...data,
    appointment,
    payment: data?.payment ?? appointment?.payment,
  });
  const paidTotal = paidTotalLabel({
    ...data,
    appointment,
    payment: data?.payment ?? appointment?.payment,
  });
  const paymentAmount = parseAmount(getPaymentAmount(data));
  const grandTotal =
    tableTotalSum > 0
      ? money(tableTotalSum)
      : paymentAmount != null
        ? money(paymentAmount)
        : '-';
  const taxableTotal =
    tableTotalSum > 0 ? money(tableTaxableSum) : grandTotal;
  const taxTotal = tableTotalSum > 0 ? money(tableTaxSum) : '0.00';

  const input: StructuredDocumentPdfInput = {
    documentHeading: 'PRESCRIPTION',
    from: buildWellnessFromBlock(mergeWithInvoiceSellerDefaults(data)),
    billTo: buildPatientBillTo(data, patient),
    shipTo:
      buildShipToBlock({
        ...data,
        delivery_address: patient?.address ?? patient?.delivery_address,
        patient,
      }) ?? buildPatientShipTo(patient),
    leftMeta: [
      {
        label: 'Issued Date',
        value:
          formatIssuedLabel(
            pick(
              appointment?.appointment_date,
              appointment?.date,
              prescription?.issued_on,
              prescription?.created_at,
              normalized.issuedOn,
            ),
          ) || '-',
      },
      {
        label: 'Prescription Code',
        value: formatPrescriptionId(
          pick(
            prescription?.prescription_code,
            prescription?.id,
            normalized.prescriptionId,
          ),
        ),
      },
      ...(consultationFee
        ? [{ label: 'Consultation fee', value: consultationFee }]
        : []),
      ...(paidTotal ? [{ label: 'Total paid', value: paidTotal }] : []),
      {
        label: 'Payment',
        value: paymentMeta,
      },
    ],
    rightMeta: [
      {
        label: 'Consultation No',
        value: formatConsultationId(
          pick(
            appointment?.consultation_id,
            normalized.consultationId,
            data?.consultation_id,
            data?.consultation?.consultation_id,
            appointment?.consultation?.consultation_id,
            appointment?.appointment_id,
            normalized.appointmentId,
            data?.appointment_id,
            appointment?.id,
          ),
        ),
      },
      { label: 'Doctor', value: doctorName || '-' },
      // {
      //   label: 'Specialization',
      //   value: specialization || '-',
      // },
    ],
    lineItems,
    totals: [
      { label: 'Qty', value: tableRows.length ? String(tableQty) : '-' },
      { label: 'Rate', value: '-' },
      {
        label: 'Taxable',
        value: taxableTotal !== '-' ? taxableTotal : '-',
      },
      { label: 'IGST', value: taxTotal },
      { label: 'Grand Total', value: grandTotal },
    ],
    sections,
    signatoryFor: doctorName || 'Doctor',
    showSignature: true,
    hideDeclaration: true,
    footerNote: 'This is a computer generated Prescription.',
  };

  return createStructuredDocumentPdf(input);
}
