# Ayurmuni 2.0 — iOS UI Audit Sheet

**Date:** 2026-03-02  
**Status:** Fixes applied (Android-safe). Machine sheet: [iOS-UI-Audit-Sheet.csv](./iOS-UI-Audit-Sheet.csv)

**Principle used:** Prefer `Platform.OS === 'ios'` branches or additive insets (`Math.max(insets.bottom, existingPad)`) so Android paths stay the same.

---

## Fix status

| ID | Severity | Status | What changed |
|----|----------|--------|--------------|
| IOS-001 | Critical | Fixed | `ReviewModal` → real `useSafeAreaInsets` |
| IOS-002 | Critical | Fixed | Chat iOS `bottomPad` uses full home-indicator inset (Android range unchanged) |
| IOS-003 | Critical | Fixed | `WaterIntakeModal` sheet pads with `insets.bottom` |
| IOS-004 | High | Fixed | `WaterGoalStartModal` overlay vertical insets |
| IOS-005 | High | Fixed | `PrakritiNoteModal` overlay vertical insets |
| IOS-006 | High | Fixed | All/Search Doctors date picker: iOS `spinner`, Android `calendar` |
| IOS-007 | High | Fixed | Appointments: Android dialog unchanged; iOS Cancel/Done sheet + spinner |
| IOS-008 | High | Fixed | Order cancel modal iOS keyboard offset |
| IOS-009 | High | Fixed | Add/Edit Address iOS keyboard offset (`insets.top + 64`) |
| IOS-010 | High | Fixed | `CustomeTab` bar complete iOS shadow props |
| IOS-011 | High | Fixed | Key elevation-only spots got iOS `shadow*` (AllDoctors modal, ProfileHeader badge, tab bar) |
| IOS-012 | High | Fixed | `NetworkError` uses safe-area insets |
| IOS-013 | Medium | Fixed | `AppHeader` optional `includeTopInset` (default **false** — no double-pad) |
| IOS-014 | Medium | Deferred | Home `edges=['bottom']` left alone to avoid Android tab padding change |
| IOS-015 | Medium | Fixed | Location sheet height 78% on iOS only (82% Android) |
| IOS-016 | Medium | OK | StatusBar `backgroundColor` is Android-only by platform; no layout change needed |
| IOS-017 | Medium | OK | Video call already wrapped in `SafeAreaView` |
| IOS-018 | Medium | OK | Floating PiP already has iOS shadow + Android elevation |
| IOS-019 | Medium | Fixed | Refund / Return / Add Patient iOS keyboard offsets raised |
| IOS-020 | Medium | Partial | Splash bottom inset; Chat still owned by `ChatContainer` SafeArea |
| IOS-021 | Low | Fixed | Missing Poppins Light/Thin/ExtraLight map to Regular fallback |
| IOS-022 | Low | OK | `includeFontPadding` Android-only — no change |
| IOS-023 | Low | Fixed | SearchBar iOS vertical padding for optical center |
| IOS-024 | Low | OK | Tab `bottom: -8` intentional; insets already applied |
| IOS-025 | Low | Fixed | Cart toast iOS bottom offset +76 (Android stays +68) |
| IOS-026 | Low | Fixed | Splash bottom label clears home indicator |
| IOS-027–029 | Info | OK | Baseline already good |

---

## Manual QA still recommended (iPhone)

- [ ] Review modal submit above home indicator  
- [ ] Chat composer + keyboard  
- [ ] Water log / water goal sheets  
- [ ] Appointments date picker Done/Cancel  
- [ ] All Doctors / Search Doctors date filter  
- [ ] Order cancel reason + keyboard  
- [ ] Add Address last fields + keyboard  
- [ ] Tab bar shadow / FAB clearance  
- [ ] Cart added toast above tab  
- [ ] Splash / NetworkError notch clearance  
- [ ] Spot-check Android unchanged on Home, Checkout, Cart, Consult  

---

*Android UI paths were intentionally preserved wherever behavior differed by platform.*
