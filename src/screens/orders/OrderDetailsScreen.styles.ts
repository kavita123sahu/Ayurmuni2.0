import { Platform, StyleSheet } from 'react-native';
import { Fonts } from '../../common/Fonts';
import { Colors } from '../../common/Colors';

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },

  returnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    minWidth: 0,
  },
  returnIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F3E8FF',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginRight: 10,
  },
  returnInfo: { flex: 1, minWidth: 0 },
  returnTitle: {
    fontSize: 12.5,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
  },
  returnSub: {
    marginTop: 1,
    fontSize: 11,
    color: '#64748B',
    fontFamily: Fonts.PoppinsRegular,
    alignSelf: 'stretch',
  },
  returnPill: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    flexShrink: 0,
  },
  returnPillText: { fontSize: 10, fontFamily: Fonts.PoppinsSemiBold },

  scrollView: { flex: 1 },
  scroll: { paddingTop: 8 },

  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: '#64748B', fontFamily: Fonts.PoppinsMedium },

  // ── Section title ─────────────────────────────────────────────────────────

  sectionTitle: {
    fontSize: 13,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    marginBottom: 6,
    marginTop: 0,
  },

  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },

  // ── Refresh ───────────────────────────────────────────────────────────────

  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
  },

  refreshBtnText: {
    marginLeft: 4,
    fontSize: 12,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsSemiBold,
  },

  // ── Hero card ─────────────────────────────────────────────────────────────

  heroCard: {
    borderRadius: 12,
    padding: Platform.OS === 'ios' ? 12 : 10,
    borderWidth: 1,
    borderColor: '#D8EBE4',
    marginBottom: 8,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    alignSelf: 'stretch',
  },

  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    minWidth: 0,
    zIndex: 1,
  },

  heroLeft: { flex: 1, minWidth: 0, marginRight: 10 },

  heroLabel: {
    fontSize: 10,
    color: '#94A3B8',
    fontFamily: Fonts.PoppinsMedium,
    letterSpacing: 0.8,
  },

  heroOrderId: {
    fontSize: 18,
    lineHeight: 24,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsSemiBold,
    marginTop: 2,
    alignSelf: 'stretch',
  },

  heroDate: {
    fontSize: 11,
    color: '#64748B',
    fontFamily: Fonts.PoppinsMedium,
    marginTop: 3,
    alignSelf: 'stretch',
  },

  statusBadge: {
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignSelf: 'flex-start',
    flexShrink: 0,
  },

  statusText: {
    fontSize: 11,
    fontFamily: Fonts.PoppinsSemiBold,
  },

  heroActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 10,
    zIndex: 1,
  },

  heroAction: {
    flexGrow: 1,
    flexBasis: '46%',
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D7E5E0',
    backgroundColor: '#F8FBFA',
    marginRight: 6,
    marginBottom: 2,
  },

  heroActionText: {
    marginLeft: 5,
    fontSize: 12,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsSemiBold,
    flexShrink: 1,
  },

  cancelBar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E8EEF0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: Platform.OS === 'ios' ? 18 : 16,
    paddingTop: 10,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOpacity: 0.08,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: -3 },
      },
      android: { elevation: 8 },
    }),
  },

  cancelInHero: {
    marginTop: 12,
    alignSelf: 'stretch',
  },

  cancelBarBtn: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#FECACA',
    backgroundColor: '#FFF7F7',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  cancelBarText: {
    marginLeft: 8,
    fontSize: 15,
    color: '#DC2626',
    fontFamily: Fonts.PoppinsSemiBold,
  },

  // ── Card (generic) ────────────────────────────────────────────────────────

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E8EEF0',
  },

  // ── Tracking ──────────────────────────────────────────────────────────────

  trackRow: { flexDirection: 'row', minHeight: 56, minWidth: 0 },

  trackLeft: { width: 28, alignItems: 'center', flexShrink: 0 },

  trackDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },

  trackDotDone: { backgroundColor: Colors.primaryColor },
  trackDotActive: { backgroundColor: '#F59E0B' },
  trackDotCancelled: { backgroundColor: '#DC2626' },

  trackLine: {
    width: 2,
    flex: 1,
    backgroundColor: '#E2E8F0',
    marginTop: 2,
    marginBottom: -2,
  },

  trackLineDone: { backgroundColor: '#B7D8CE' },

  trackContent: {
    flex: 1,
    minWidth: 0,
    paddingLeft: 10,
    paddingBottom: 12,
  },

  trackLabel: {
    fontSize: 14,
    lineHeight: 20,
    color: '#94A3B8',
    fontFamily: Fonts.PoppinsSemiBold,
    alignSelf: 'stretch',
  },

  trackLabelActive: { color: '#0F172A' },
  trackLabelCancelled: { color: '#DC2626' },
  trackLabelDelivered: { color: '#166534' },

  trackSub: {
    fontSize: 12,
    lineHeight: 17,
    color: '#94A3B8',
    fontFamily: Fonts.PoppinsMedium,
    marginTop: 2,
    alignSelf: 'stretch',
  },

  trackDate: {
    fontSize: 11,
    lineHeight: 15,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsMedium,
    marginTop: 3,
    alignSelf: 'stretch',
  },

  // ── Delivery agent ────────────────────────────────────────────────────────

  agentCard: {
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#EEF2F0',
    flexDirection: 'row',
    alignItems: 'center',
  },

  agentIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E8F4F0',
    alignItems: 'center',
    justifyContent: 'center',
  },

  agentInfo: { flex: 1, marginLeft: 12 },

  agentLabel: {
    fontSize: 11,
    color: '#94A3B8',
    fontFamily: Fonts.PoppinsMedium,
  },

  agentName: {
    marginTop: 2,
    fontSize: 14,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
  },

  agentPhone: {
    marginTop: 1,
    fontSize: 12,
    color: '#64748B',
    fontFamily: Fonts.PoppinsMedium,
  },

  callBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primaryColor,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── ETA / location ────────────────────────────────────────────────────────

  etaCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E8EEF0',
    flexDirection: 'row',
    alignItems: 'center',
  },

  etaIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E8F4F0',
    alignItems: 'center',
    justifyContent: 'center',
  },

  etaInfo: { flex: 1, marginLeft: 12 },

  etaText: {
    fontSize: 14,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
  },

  etaLocation: {
    marginTop: 2,
    fontSize: 12,
    color: '#64748B',
    fontFamily: Fonts.PoppinsMedium,
  },

  // ── Address ───────────────────────────────────────────────────────────────

  addressCard: { flexDirection: 'row', alignItems: 'flex-start' },

  addrIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E8F4F0',
    alignItems: 'center',
    justifyContent: 'center',
  },

  addrContent: { flex: 1, minWidth: 0, marginLeft: 12 },

  addrTitle: {
    fontSize: 11,
    color: '#94A3B8',
    fontFamily: Fonts.PoppinsMedium,
  },

  addrText: {
    marginTop: 3,
    fontSize: 13,
    lineHeight: 19,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsMedium,
    alignSelf: 'stretch',
  },

  // ── Detail rows ───────────────────────────────────────────────────────────

  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F1F5F9',
    minWidth: 0,
  },

  detailLabel: {
    flex: 1,
    minWidth: 0,
    marginRight: 8,
    fontSize: 13,
    color: '#64748B',
    fontFamily: Fonts.PoppinsMedium,
  },

  detailValue: {
    flex: 1.2,
    minWidth: 0,
    fontSize: 13,
    color: '#0F172A',
    textAlign: 'right',
    fontFamily: Fonts.PoppinsSemiBold,
  },

  // ── Items ─────────────────────────────────────────────────────────────────

  itemCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E8EEF0',
  },

  itemRow: { flexDirection: 'row', alignItems: 'center' },

  itemImgBox: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
    marginRight: 12,
  },

  itemImg: { width: '100%', height: '100%', resizeMode: 'cover' },

  itemImgFallback: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E6F2EF',
  },

  itemInfo: { flex: 1, minWidth: 0 },

  itemName: {
    fontSize: 14,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsBold,
    lineHeight: 20,
    alignSelf: 'stretch',
    marginBottom: 4,
  },

  itemMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },

  itemQtyBadge: {
    backgroundColor: '#F1F5F9',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginRight: 6,
  },

  itemQtyText: {
    fontSize: 11,
    color: '#64748B',
    fontFamily: Fonts.PoppinsMedium,
  },

  itemSub: {
    fontSize: 12,
    color: '#94A3B8',
    fontFamily: Fonts.PoppinsMedium,
    marginTop: 3,
  },

  itemPrice: {
    fontSize: 15,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    marginTop: 6,
  },

  rateBtn: {
    marginTop: 12,
    borderWidth: 1.5,
    borderColor: Colors.primaryColor,
    borderRadius: 12,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F0FAF7',
  },

  rateBtnText: {
    color: Colors.primaryColor,
    fontSize: 13,
    fontFamily: Fonts.PoppinsSemiBold,
  },

  ratedRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#FFFBEB',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },

  ratedText: {
    color: '#92400E',
    fontSize: 12,
    fontFamily: Fonts.PoppinsSemiBold,
  },

  // ── Summary ───────────────────────────────────────────────────────────────

  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 7,
  },

  summaryLabel: {
    fontSize: 13,
    color: '#64748B',
    fontFamily: Fonts.PoppinsMedium,
  },

  summaryValue: {
    fontSize: 13,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
  },

  summaryDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 5,
  },

  totalLabel: {
    fontSize: 14,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
  },

  totalValue: {
    fontSize: 17,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsBold,
  },

  // ── Cancel modal ──────────────────────────────────────────────────────────

  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },

  modalKav: {
    width: '100%',
  },

  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },

  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: Platform.OS === 'ios' ? 18 : 16,
    paddingTop: 10,
    width: '100%',
    maxWidth: '100%',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: '#E8EEF2',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 10,
  },

  modalHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D0D5DD',
    marginBottom: 14,
  },

  modalScrollContent: {
    paddingBottom: 2,
  },

  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 14,
  },

  modalTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingRight: 8,
  },

  modalTitleBlock: {
    flex: 1,
    minWidth: 0,
  },

  modalIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    marginTop: 1,
  },

  modalClose: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },

  modalTitle: {
    fontSize: 17,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    alignSelf: 'stretch',
  },

  modalSubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#64748B',
    fontFamily: Fonts.PoppinsRegular,
    marginTop: 2,
    alignSelf: 'stretch',
  },

  reasonOption: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
  },

  reasonSelected: {
    borderColor: Colors.primaryColor,
    backgroundColor: '#F1F8F5',
  },

  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },

  radioSelected: { borderColor: Colors.primaryColor },

  radioInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primaryColor,
  },

  reasonText: {
    flex: 1,
    fontSize: 13,
    color: '#334155',
    fontFamily: Fonts.PoppinsMedium,
  },

  reasonTextSelected: {
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsSemiBold,
  },

  customReasonWrap: { marginTop: 2, marginBottom: 2 },

  customReasonInput: {
    minHeight: 80,
    maxHeight: 110,
    borderWidth: 1,
    borderColor: '#D8E2DE',
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    lineHeight: 19,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsMedium,
    textAlignVertical: 'top',
  },

  charCount: {
    textAlign: 'right',
    fontSize: 10,
    color: '#94A3B8',
    fontFamily: Fonts.PoppinsMedium,
    marginTop: 4,
  },

  modalActions: {
    flexDirection: 'row',
    marginTop: 14,
    minWidth: 0,
  },

  keepBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    marginRight: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D8E2DE',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
  },

  keepBtnText: {
    fontSize: 13,
    color: '#334155',
    fontFamily: Fonts.PoppinsSemiBold,
  },

  confirmCancelBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },

  confirmCancelBtnDisabled: { backgroundColor: '#CBD5E1' },

  confirmCancelText: {
    fontSize: 13,
    color: '#FFFFFF',
    fontFamily: Fonts.PoppinsSemiBold,
  },
});
