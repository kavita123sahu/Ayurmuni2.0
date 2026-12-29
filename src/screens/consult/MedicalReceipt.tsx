import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Dimensions,
    StatusBar,
    ActivityIndicator,
} from 'react-native';
import { Fonts } from '../../common/Fonts';
import AppHeader from '../../components/AppHeader';
import DoctorAvatar from '../../components/DoctorAvatar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '../../common/Colors';
import * as _CONSULT_SERVICE from '../../services/ConsultServce';
import TablerIcon from '../../components/TablerIcon';
import { showSuccessToast } from '../../config/Key';
import { downloadPdfToDevice } from '../../utils/fileDownloadUtils';
import { createMedicalReceiptPdfBytes } from '../../utils/buildConsultationDocumentPdf';
import { formatDate } from '../../common/DataInterface';
import { RupeeAmount } from '../../utils/currencyUtils';
import { formatDisplayIdHash, formatReceiptId } from '../../utils/formatDisplayId';
import {
    mergeReceiptPayment,
    parseConsultationReceiptBreakdown,
    receiptFromConsultationDetail,
} from '../../utils/consultationReceiptUtils';
import { formatDoctorSpecialization } from '../../utils/doctorUtils';
import { resolveDocumentAccess } from '../../payment/documentAccess';
import {
  consultationInvoiceDate,
  formatInvoiceDate,
} from '../../documents/documentData';
const { width } = Dimensions.get('window');

interface ReceiptData {
    payment_id: string;
    paid_at: string;
    consultation_id: string;
    consultation_fees: number;
    administrative_charges: number;
    digital_report_access: number;
    total_amount: number;
    date: string;
    doctor_name: string;
    patient_name: string;
    payment_method?: string;
    payment_type?: string;
    payment_status?: string;
    currency?: string;
    payment_information?: any;

    patient: {
        name: string;
        email: string;
        phone: string;
    };

    info: {
        doctor_name: string;
        doctor_id: string;
        doctor_image: string | null;
        doctor_specialization: string | string[] | null;
    };

    amount: number;
}

const MedicalReceipt = (props: any) => {

    const consultationId = String(
        props?.route?.params?.consultationId ??
            props?.route?.params?.consultation_id ??
            props?.route?.params?.appointment_id ??
            props?.route?.params?.appointmentId ??
            props?.route?.params?.id ??
            '',
    ).trim();
    const [loading, setLoading] =
        useState(true);

    const [receipt, setReceipt] =
        useState<ReceiptData | null>(
            null,
        );

    const fetchReceipt =
        async () => {

            try {

                setLoading(true);

                const response = await _CONSULT_SERVICE.getMedicalReceipt(consultationId);

                console.log("Receipt Response", response);
                let nextReceipt = response?.success ? response?.data : null;
                const detail = await _CONSULT_SERVICE.getAppointmentDetail(consultationId);
                const fromDetail = detail?.success
                    ? receiptFromConsultationDetail(detail?.data ?? detail)
                    : null;
                if (fromDetail?.payment) {
                    nextReceipt = nextReceipt
                        ? {
                            ...fromDetail,
                            ...nextReceipt,
                            ...mergeReceiptPayment(nextReceipt, fromDetail.payment),
                            payment: {
                                ...(nextReceipt?.payment || {}),
                                ...fromDetail.payment,
                            },
                            summary: fromDetail.summary || nextReceipt?.summary,
                            info: nextReceipt?.info || fromDetail.info,
                            patient: nextReceipt?.patient || fromDetail.patient,
                            patient_name: nextReceipt?.patient_name || fromDetail.patient_name,
                        }
                        : fromDetail;
                }
                setReceipt(nextReceipt);

            } catch (error) {

                console.log(
                    'Receipt Error',
                    error,
                );

            } finally {

                setLoading(false);
            }
        };

    const downloadReceiptPDF = async () => {
        if (!receipt) {
            showSuccessToast('Receipt data not loaded yet', 'error');
            return;
        }
        try {
            const pdfBytes = await createMedicalReceiptPdfBytes(receipt);
            const fileName = `Medical_Receipt_${formatReceiptId(receipt?.consultation_id ?? receipt?.payment_id).replace(/[^a-zA-Z0-9._-]/g, '_')}.pdf`;
            await downloadPdfToDevice({
                fileName,
                pdfBytes,
            });
        } catch (error: any) {
            console.log('RECEIPT SAVE ERROR:', error);
            showSuccessToast(
                error?.message || 'Unable to save receipt on device',
                'error',
            );
        }
    };

    useEffect(() => {
        if (consultationId) {
            fetchReceipt();
        } else {
            setLoading(false);
            setReceipt(null);
        }
    }, [consultationId]);

    const specialization =
        formatDoctorSpecialization(receipt?.info) ||
        (Array.isArray(receipt?.info?.doctor_specialization)
            ? receipt.info.doctor_specialization.join(', ')
            : receipt?.info?.doctor_specialization || '');

    const breakdown = parseConsultationReceiptBreakdown(receipt);
    const receiptNoSource =
        breakdown.paymentId ||
        receipt?.payment_id ||
        receipt?.consultation_id;
    const legacyAdmin = Number(receipt?.administrative_charges ?? 0);
    const legacyDigital = Number(receipt?.digital_report_access ?? 0);
    const statusLabel = breakdown.paymentStatus
        ? breakdown.paymentStatus.charAt(0).toUpperCase() +
          breakdown.paymentStatus.slice(1)
        : '';
    const documentAccess = receipt
        ? resolveDocumentAccess(receipt, {
              kind: 'consultation',
              amount: Number(
                  breakdown.totalPaid ||
                      receipt?.amount ||
                      receipt?.total_amount ||
                      0,
              ),
          })
        : null;
    const canDownloadInvoice = Boolean(documentAccess?.showInvoice);
    const invoiceDateLabel =
        formatInvoiceDate(consultationInvoiceDate(receipt)) ||
        formatDate(receipt?.date ?? '');

    return (
        <SafeAreaView style={styles.container}>

            <StatusBar barStyle='dark-content' backgroundColor={'#FFFFFF'} />

            <AppHeader
                title="Medical Receipt"
                onLeftPress={() => props.navigation.goBack()}

            />

            {loading ? (
                <View
                    style={{
                        flex: 1,
                        justifyContent: 'center',
                        alignItems: 'center',
                    }}
                >
                    <ActivityIndicator
                        size="large"
                        color={Colors.primaryColor}
                    />
                </View>
            ) : !consultationId || !receipt ? (
                <View
                    style={{
                        flex: 1,
                        justifyContent: 'center',
                        alignItems: 'center',
                        paddingHorizontal: 24,
                    }}
                >
                    <Text
                        style={{
                            textAlign: 'center',
                            color: '#64748B',
                            fontFamily: Fonts.PoppinsMedium,
                        }}
                    >
                        {!consultationId
                            ? 'Receipt is unavailable — appointment id is missing.'
                            : 'Unable to load this medical receipt.'}
                    </Text>
                </View>
            ) : (
                    <>
                        <ScrollView contentContainerStyle={styles.scroll}
                            showsVerticalScrollIndicator={false} >

                            <View style={styles.cardWrapper}>
                                <View style={styles.card}>

                                    <View style={styles.iconBox}>
                                        <TablerIcon name="plus-bag" size={30} color={Colors.primaryColor} />
                                    </View>

                                    <Text style={styles.title}>AyurMuni</Text>
                                    <Text style={styles.subtitle}>INVOICE</Text>

                                    {/* INFO ROWS */}
                                    <View style={styles.infoRow}>
                                        <View style={styles.infoCol}>
                                            <Text style={styles.label}>Receipt No.</Text>
                                            <Text style={styles.value} numberOfLines={1}>
                                                {formatDisplayIdHash('RCP', receiptNoSource)}
                                            </Text>
                                        </View>

                                        <View style={styles.infoColEnd}>
                                            <Text style={styles.label}>Invoice Date</Text>
                                            <Text style={styles.value} numberOfLines={1}>
                                                {invoiceDateLabel}
                                            </Text>
                                        </View>
                                    </View>

                                    {!!breakdown.consultationId && (
                                        <View style={styles.metaBlock}>
                                            <Text style={styles.label}>Consultation ID</Text>
                                            <Text style={styles.metaValue} selectable>
                                                {breakdown.consultationId}
                                            </Text>
                                        </View>
                                    )}

                                    <View style={styles.infoRow}>
                                        <View style={styles.infoCol}>
                                            <Text style={styles.label}>Patient Name</Text>
                                            <Text style={styles.value} numberOfLines={2}>
                                                {receipt?.patient_name || '—'}
                                            </Text>
                                        </View>

                                        <View style={styles.infoColEnd}>
                                            <Text style={styles.label}>Payment Method</Text>
                                            <Text style={[styles.value, { color: Colors.primaryColor }]}>
                                                {breakdown.paymentMethod}
                                            </Text>
                                        </View>
                                    </View>

                                    {(!!statusLabel || !!breakdown.bank) && (
                                        <View style={styles.infoRow}>
                                            {!!statusLabel && (
                                                <View style={styles.infoCol}>
                                                    <Text style={styles.label}>Payment Status</Text>
                                                    <Text style={styles.value}>{statusLabel}</Text>
                                                </View>
                                            )}
                                            {!!breakdown.bank && (
                                                <View style={styles.infoColEnd}>
                                                    <Text style={styles.label}>Bank</Text>
                                                    <Text style={styles.value}>{breakdown.bank}</Text>
                                                </View>
                                            )}
                                        </View>
                                    )}

                                    {!!breakdown.paymentId && (
                                        <View style={styles.metaBlock}>
                                            <Text style={styles.label}>Payment ID</Text>
                                            <Text style={styles.metaValue} selectable>
                                                {breakdown.paymentId}
                                            </Text>
                                        </View>
                                    )}

                                    {!!breakdown.orderId && (
                                        <View style={styles.metaBlock}>
                                            <Text style={styles.label}>Order ID</Text>
                                            <Text style={styles.metaValue} selectable>
                                                {breakdown.orderId}
                                            </Text>
                                        </View>
                                    )}

                                    {!!breakdown.bankTransactionId && (
                                        <View style={styles.metaBlock}>
                                            <Text style={styles.label}>Bank Transaction ID</Text>
                                            <Text style={styles.metaValue} selectable>
                                                {breakdown.bankTransactionId}
                                            </Text>
                                        </View>
                                    )}

                                    <View style={styles.dashed} />

                                    <View style={styles.doctorRow}>
                                        <DoctorAvatar
                                            uri={receipt?.info?.doctor_image}
                                            doctor={receipt?.info}
                                            name={
                                                receipt?.info?.doctor_name ||
                                                receipt?.doctor_name ||
                                                'Doctor'
                                            }
                                            size={56}
                                            shape="rounded"
                                            borderRadius={14}
                                            emptyMode="icon"
                                        />
                                        <View style={styles.docMeta}>
                                            <Text style={styles.docLabel}>Consulting Doctor</Text>
                                            <Text style={styles.docName} numberOfLines={2}>
                                                {receipt?.info?.doctor_name ||
                                                    receipt?.doctor_name ||
                                                    'Doctor'}
                                            </Text>
                                            {!!specialization && (
                                                <Text style={styles.docSpec} numberOfLines={2}>
                                                    {specialization}
                                                </Text>
                                            )}
                                            {!!receipt?.info?.doctor_id && (
                                                <Text style={styles.docId} numberOfLines={1}>
                                                    ID: {String(receipt.info.doctor_id).slice(0, 8)}…
                                                </Text>
                                            )}
                                        </View>
                                    </View>

                                    <View style={styles.priceRow}>
                                        <Text style={styles.priceLabel}>Consultation Fee</Text>
                                        <RupeeAmount
                                            value={breakdown.consultationFee}
                                            style={styles.priceValue}
                                            iconSize={14}
                                            iconColor={Colors.primaryColor}
                                        />
                                    </View>

                                    {breakdown.platformFee > 0 && (
                                        <View style={styles.priceRow1}>
                                            <Text style={styles.priceLabel}>Platform Fee</Text>
                                            <RupeeAmount
                                                value={breakdown.platformFee}
                                                style={styles.priceValue}
                                                iconSize={14}
                                                iconColor={Colors.primaryColor}
                                            />
                                        </View>
                                    )}

                                    {breakdown.gstAmount > 0 && (
                                        <View style={styles.priceRow1}>
                                            <Text style={styles.priceLabel}>GST</Text>
                                            <RupeeAmount
                                                value={breakdown.gstAmount}
                                                style={styles.priceValue}
                                                iconSize={14}
                                                iconColor={Colors.primaryColor}
                                            />
                                        </View>
                                    )}

                                    {legacyAdmin > 0 && (
                                        <View style={styles.priceRow1}>
                                            <Text style={styles.priceLabel}>Administrative Charges</Text>
                                            <RupeeAmount
                                                value={legacyAdmin}
                                                style={styles.priceValue}
                                                iconSize={14}
                                                iconColor={Colors.primaryColor}
                                            />
                                        </View>
                                    )}

                                    {legacyDigital > 0 && (
                                        <View style={styles.priceRow1}>
                                            <Text style={styles.priceLabel}>Digital Report Access</Text>
                                            <RupeeAmount
                                                value={legacyDigital}
                                                style={styles.priceValue}
                                                iconSize={14}
                                                iconColor={Colors.primaryColor}
                                            />
                                        </View>
                                    )}

                                    <View style={styles.dashed} />

                                    <View style={styles.totalRow}>
                                        <Text style={styles.totalText}>Total Paid</Text>
                                        <RupeeAmount
                                            value={breakdown.totalPaid}
                                            style={styles.totalAmount}
                                            iconSize={16}
                                            iconColor={Colors.primaryColor}
                                        />
                                    </View>

                                    <View style={styles.noteBox}>
                                        <Text style={styles.noteText}>
                                            THIS IS A COMPUTER GENERATED RECEIPT. NO SIGNATURE IS REQUIRED.
                                        </Text>
                                    </View>

                                </View>
                            </View>

                        </ScrollView>

                        {canDownloadInvoice ? (
                            <TouchableOpacity style={styles.downloadBtn} onPress={downloadReceiptPDF}>
                                <TablerIcon name="file" size={15} color={'#FFFFFF'} />
                                <Text style={styles.downloadText}> Download Invoice</Text>
                            </TouchableOpacity>
                        ) : null}
                    </>
                )
            }

        </SafeAreaView>
    );
};

export default MedicalReceipt;

const styles = StyleSheet.create({
    container: {
        flex: 1,

        backgroundColor: '#FFFFFF',
    },

    scroll: {

        paddingHorizontal: 20,
        paddingVertical: 20,
        backgroundColor: Colors.background
    },

    cardWrapper: {
        borderRadius: 30,
        marginBottom: 10,
        backgroundColor: Colors.primaryColor,
        paddingTop: 3,
    },

    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 28,
        padding: width * 0.045,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },

    iconBox: {
        alignSelf: 'center',
        backgroundColor: '#E6F4F1',
        padding: 20,
        borderRadius: 16,
        marginTop: 20,
        marginBottom: 10,
    },

    title: {
        textAlign: 'center',
        fontSize: 18,
        marginTop: 8,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#1E293B',
        marginBottom: -4
    },

    subtitle: {
        textAlign: 'center',
        fontSize: 12,
        color: '#94A3B8',
        textTransform: 'uppercase',
        lineHeight: 16,
        // marginBottom: 40,
        marginBottom: 28,
        fontFamily: Fonts.PoppinsMedium,
    },

    infoRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 12,
        flexWrap: 'wrap',
        gap: 8,
    },

    infoCol: {
        flex: 1,
        minWidth: '40%',
    },

    infoColEnd: {
        flex: 1,
        minWidth: '40%',
        alignItems: 'flex-end',
    },

    metaBlock: {
        marginBottom: 10,
    },

    metaValue: {
        fontSize: 12,
        color: '#1E293B',
        fontFamily: Fonts.PoppinsSemiBold,
        marginTop: 2,
    },

    label: {
        fontSize: 14,
        color: '#94A3B8',
        fontFamily: Fonts.PoppinsMedium,
    },

    value: {
        fontSize: 14,
        color: '#1E293B',
        fontFamily: Fonts.PoppinsSemiBold,
    },

    dashed: {
        borderStyle: 'dashed',
        borderWidth: 1.2,
        borderColor: '#E2E8F0',
        marginVertical: 12,
    },

    doctorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginVertical: 10,
        padding: 12,
        borderRadius: 14,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E8EEF2',
        gap: 12,
    },

    docMeta: {
        flex: 1,
        minWidth: 0,
    },

    docLabel: {
        fontSize: 11,
        color: '#94A3B8',
        fontFamily: Fonts.PoppinsMedium,
        marginBottom: 2,
        textTransform: 'uppercase',
        letterSpacing: 0.3,
    },

    docName: {
        fontSize: 15,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#1E293B',
    },

    docSpec: {
        marginTop: 2,
        fontSize: 12,
        fontFamily: Fonts.PoppinsMedium,
        color: '#64748B',
    },

    docId: {
        marginTop: 4,
        fontSize: 11,
        fontFamily: Fonts.PoppinsRegular,
        color: '#94A3B8',
    },

    priceRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 8,
        marginTop: 10
    },

    priceRow1: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 8,
        // marginTop:5
    },
    priceLabel: {
        fontSize: 14,
        flex: 1,
        paddingRight: 10,
        fontFamily: Fonts.PoppinsMedium,
        color: '#475569',
    },

    priceValue: {
        fontSize: 14,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#1E293B',
        marginBottom: 5,

    },

    totalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 12,
    },

    totalText: {
        fontSize: 18,
        fontFamily: Fonts.PoppinsSemiBold,
    },

    totalAmount: {
        fontSize: 22,
        fontFamily: Fonts.PoppinsSemiBold,
        color: Colors.primaryColor,
    },

    noteBox: {
        backgroundColor: '#F1F5F9',
        padding: 12,
        borderRadius: 10,
        marginTop: 12,
    },

    noteText: {
        fontSize: 10,
        textAlign: 'center',
        color: '#94A3B8',
    },

    downloadBtn: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 5,
        marginHorizontal: 20,
        bottom: 5,
        height: 55,
        backgroundColor: '#0D614E',
        padding: 14,
        borderRadius: 14,
        alignItems: 'center',
    },

    downloadText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontFamily: Fonts.PoppinsSemiBold,
    },
});