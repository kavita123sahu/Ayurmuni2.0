import React, { useCallback, useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { Fonts } from '../common/Fonts';
import { Colors } from '../common/Colors';
import TablerIcon from './TablerIcon';
import {
  AppVersionCheckResult,
  checkAppVersion,
  markUpdateLater,
  openStoreUrl,
} from '../services/appVersionService';

let didCheckThisSession = false;

const AppUpdateHost = () => {
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [visible, setVisible] = useState(false);
  const [payload, setPayload] = useState<AppVersionCheckResult | null>(null);

  useEffect(() => {
    if (didCheckThisSession) {
      return;
    }
    didCheckThisSession = true;

    let cancelled = false;

    const runCheck = async () => {
      const result = await checkAppVersion();
      if (cancelled || !result?.update_available) {
        return;
      }

      if (!cancelled) {
        setPayload(result);
        setVisible(true);
      }
    };

    runCheck();

    return () => {
      cancelled = true;
    };
  }, []);

  const title = String(payload?.update_title || 'Update available').trim();
  const message = String(
    payload?.update_message ||
      'A new version of AyurMuni is available. Please update to continue.',
  ).trim();
  const releaseNotes = String(payload?.release_notes || '').trim();
  const latestVersion = String(payload?.latest_version || '').trim();
  const isIOS = Platform.OS === 'ios';
  const sheetWidth = Math.min(screenW - 36, 352);

  const handleUpdateNow = useCallback(async () => {
    await openStoreUrl(payload?.store_url);
  }, [payload?.store_url]);

  const handleLater = useCallback(async () => {
    await markUpdateLater();
    setVisible(false);
  }, []);

  if (!visible || !payload) {
    return null;
  }

  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleLater}
    >
      <View style={styles.overlay}>
        <View
          style={[
            styles.sheet,
            { width: sheetWidth, maxHeight: screenH * 0.84 },
          ]}
        >
          {isIOS ? (
            <View style={[styles.hero, styles.heroIOS]}>
              <LinearGradient
                colors={['#F3FAF7', '#FFFFFF']}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={StyleSheet.absoluteFillObject}
                pointerEvents="none"
              />
              <View style={styles.iconRing}>
                <View style={[styles.iconWrap, styles.iconWrapIOS]}>
                  <LinearGradient
                    colors={['#0D614E', '#1A8A70']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={StyleSheet.absoluteFillObject}
                    pointerEvents="none"
                  />
                  <TablerIcon
                    name="refresh"
                    size={22}
                    color="#FFFFFF"
                    strokeWidth={2.2}
                  />
                </View>
              </View>

              {!!latestVersion && (
                <View style={styles.versionPill}>
                  <Text style={styles.versionPillText}>
                    Version {latestVersion}
                  </Text>
                </View>
              )}

              <Text style={[styles.title, styles.iosCopy]}>{title}</Text>
              <Text style={[styles.message, styles.iosCopy]}>{message}</Text>
            </View>
          ) : (
            <LinearGradient
              colors={['#F3FAF7', '#FFFFFF']}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={styles.hero}
            >
              <View style={styles.iconRing}>
                <LinearGradient
                  colors={['#0D614E', '#1A8A70']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.iconWrap}
                >
                  <TablerIcon
                    name="refresh"
                    size={22}
                    color="#FFFFFF"
                    strokeWidth={2.2}
                  />
                </LinearGradient>
              </View>

              {!!latestVersion && (
                <View style={styles.versionPill}>
                  <Text style={styles.versionPillText}>
                    Version {latestVersion}
                  </Text>
                </View>
              )}

              <Text style={styles.title}>{title}</Text>
              <Text style={styles.message}>{message}</Text>
            </LinearGradient>
          )}

          {!!releaseNotes && (
            <ScrollView
              style={styles.notesScroll}
              contentContainerStyle={styles.notesContent}
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              <Text style={styles.notesLabel}>What's new</Text>
              <Text style={[styles.notesText, isIOS && styles.iosCopy]}>
                {releaseNotes}
              </Text>
            </ScrollView>
          )}

          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.primaryWrap}
              activeOpacity={0.9}
              onPress={handleUpdateNow}
            >
              <LinearGradient
                colors={['#0D614E', '#17856C']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={StyleSheet.absoluteFillObject}
                pointerEvents="none"
              />
              <Text style={styles.primaryText}>Update Now</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.laterBtn}
              activeOpacity={0.85}
              onPress={handleLater}
            >
              <Text style={styles.laterText}>Later</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default AppUpdateHost;

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(8, 28, 24, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E4EFEA',
    ...Platform.select({
      ios: {
        shadowColor: '#0B3D32',
        shadowOffset: { width: 0, height: 16 },
        shadowOpacity: 0.18,
        shadowRadius: 24,
      },
      android: {
        elevation: 12,
      },
    }),
  },
  hero: {
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 8,
    alignItems: 'center',
  },
  heroIOS: {
    width: '100%',
    overflow: 'hidden',
  },
  iosCopy: {
    width: '100%',
    alignSelf: 'stretch',
    flexShrink: 1,
  },
  iconRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#E7F5F0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconWrapIOS: {
    overflow: 'hidden',
  },
  versionPill: {
    backgroundColor: '#EAF6F2',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#D3EBE3',
  },
  versionPillText: {
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 11,
    lineHeight: 15,
    color: Colors.primaryColor,
    includeFontPadding: false,
  },
  title: {
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 20,
    lineHeight: 28,
    color: '#10231E',
    textAlign: 'center',
    includeFontPadding: false,
  },
  message: {
    marginTop: 8,
    fontFamily: Fonts.PoppinsRegular,
    fontSize: 13,
    lineHeight: 20,
    color: '#5B6B66',
    textAlign: 'center',
    includeFontPadding: false,
  },
  notesScroll: {
    width: '100%',
    maxHeight: 108,
    paddingHorizontal: 18,
    marginTop: 8,
  },
  notesContent: {
    backgroundColor: '#F7FBFA',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E4EFEA',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  notesLabel: {
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 12,
    lineHeight: 16,
    color: Colors.primaryColor,
    marginBottom: 4,
    includeFontPadding: false,
  },
  notesText: {
    fontFamily: Fonts.PoppinsRegular,
    fontSize: 12,
    lineHeight: 18,
    color: '#4B5C57',
    includeFontPadding: false,
  },
  actions: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 18,
  },
  primaryWrap: {
    width: '100%',
    minHeight: 48,
    borderRadius: 14,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryText: {
    fontFamily: Fonts.PoppinsSemiBold,
    fontSize: 14,
    lineHeight: 20,
    color: '#FFFFFF',
    includeFontPadding: false,
    zIndex: 1,
  },
  laterBtn: {
    marginTop: 8,
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D7E6E1',
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  laterText: {
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 13,
    lineHeight: 18,
    color: '#3F534D',
    includeFontPadding: false,
  },
});
