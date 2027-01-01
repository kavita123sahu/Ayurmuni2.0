import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import AppHeader from '../../components/AppHeader';
import SessionCard from '../../components/SessionCard';
import { Colors } from '../../common/Colors';
import { Fonts } from '../../common/Fonts';
import MentorCard from '../../components/MentorCard';
import { SafeAreaView } from 'react-native-safe-area-context';
import TablerIcon from '../../components/TablerIcon';
import YogaVideoPlayer from '../../components/YogaVideoPlayer';
import * as _YOGA_SERVICES from '../../services/YogaServices';
import {
  formatYogaDurationLabel,
  getYogaInstructor,
  getYogaSessionBreakdown,
  mapYogaSessionForList,
  resolveYogaThumbnailUri,
  resolveYogaVideoUri,
  unwrapYogaSession,
} from '../../utils/yogaUtils';
import { handleShareAction } from '../../hooks/DownloadFuction';
import { getYogaShareMessage, getYogaShareUrl } from '../../utils/shareMessage';
import { showSuccessToast } from '../../config/Key';

export default function YogaSession(props: any) {
  const routeItem = props?.route?.params?.item;
  const sessionId = String(
    routeItem?.id ??
      props?.route?.params?.sessionId ??
      props?.route?.params?.id ??
      '',
  ).trim();
  const [session, setSession] = useState<any>(routeItem || null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [seekTo, setSeekTo] = useState<number | null>(null);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await _YOGA_SERVICES.getYogaSessionDetail(sessionId);
        const detail = unwrapYogaSession(res) || res?.data || res;
        const mapped = mapYogaSessionForList(detail) || detail;
        if (!cancelled && mapped) {
          setSession((prev: any) => ({ ...(prev || {}), ...detail, ...mapped }));
        }
      } catch {
        /* keep route item */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const videoUri = useMemo(() => resolveYogaVideoUri(session), [session]);
  const posterUri = useMemo(() => resolveYogaThumbnailUri(session), [session]);
  const breakdown = useMemo(() => getYogaSessionBreakdown(session), [session]);
  const instructor = useMemo(() => getYogaInstructor(session), [session]);

  const difficulty = String(
    session?.difficulty || session?.level || session?.production_level || '',
  ).trim();
  const durationLabel = formatYogaDurationLabel(
    session?.duration_label ||
    session?.duration_text ||
    session?.duration ||
    session?.duration_minutes,
  );
  const notes = String(
    session?.notes || session?.instruction || session?.instructions || '',
  ).trim();

  const onPickStep = useCallback((index: number, startSeconds: number) => {
    setActiveIndex(index);
    setSeekTo(startSeconds);
  }, []);

  const Header = (
    <View>
      <View style={styles.videoWrap}>
        <YogaVideoPlayer
          videoUri={videoUri}
          posterUri={posterUri}
          seekTo={seekTo}
          onSeekHandled={() => setSeekTo(null)}
        />
      </View>

      <View style={styles.badgeRow}>
        {!!difficulty && (
          <View style={[styles.badge, styles.badgeLevel]}>
            <Text style={styles.badgeLevelText} >
              {difficulty.toUpperCase()}
            </Text>
          </View>
        )}
        {!!durationLabel && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {durationLabel}
            </Text>
          </View>
        )}
      </View>

      <Text style={styles.title}>
        {session?.title || session?.name || 'Yoga Session'}
      </Text>
      {!!(session?.short_description || session?.description) && (
        <Text style={styles.subtitle}>
          {session?.short_description || session?.description}
        </Text>
      )}

      {!!notes && (
        <View style={styles.notesCard}>
          <TablerIcon name="notes" size={18} color={Colors.primaryColor} />
          <Text style={styles.notesText}>{notes}</Text>
        </View>
      )}

      {breakdown.length > 0 ? (
        <View style={styles.sectionRow}>
          <TablerIcon name="list" size={18} color={Colors.primaryColor} />
          <Text style={styles.section}>Session Breakdown</Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <AppHeader
        title="Yoga Session"
        onLeftPress={() => props.navigation.goBack()}
        rightIconName="share"
        onRightPress={() => {
          const id = String(session?.id || sessionId || '').trim();
          const url = getYogaShareUrl(id);
          if (!url) {
            showSuccessToast('Yoga session link unavailable', 'error');
            return;
          }
          handleShareAction({
            type: 'native',
            message: getYogaShareMessage({
              name: session?.title || session?.name || 'Yoga Session',
              duration: durationLabel,
              level: difficulty,
              url,
            }),
          });
        }}
      />
      <FlatList
        data={breakdown}
        keyExtractor={item => item.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.list}
        ListHeaderComponent={Header}
        ListFooterComponent={
          instructor ? (
            <View style={styles.footer}>
              <MentorCard
                name={instructor.name}
                subtitle={instructor.subtitle || 'Yoga Mentor'}
                description={
                  instructor.description ||
                  'Guided alignment and breathwork for a complete session.'
                }
                imageUri={instructor.imageUri || undefined}
                onPress={() => props.navigation.navigate('ConsultMentor')}
              />
            </View>
          ) : null
        }
        renderItem={({ item, index }) => (
          <SessionCard
            index={index + 1}
            title={item.title}
            time={item.time}
            isActive={index === activeIndex}
            onPress={() => onPickStep(index, item.startSeconds)}
          />
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#FDFDFB',
  },
  list: {
    paddingHorizontal: 20,
    paddingBottom: 28,
  },
  videoWrap: {
    marginTop: 12,
    marginBottom: 14,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  badge: {
    height: 28,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeLevel: {
    backgroundColor: '#E8F6F1',
  },
  badgeText: {
    fontSize: 11,
    color: '#64748B',
    fontFamily: Fonts.PoppinsMedium,
  },
  badgeLevelText: {
    fontSize: 11,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  title: {
    fontSize: 20,
    lineHeight: 26,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
  },
  subtitle: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 20,
    fontFamily: Fonts.PoppinsRegular,
    color: '#64748B',
  },
  notesCard: {
    marginTop: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8EEEA',
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  notesText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 20,
    color: '#334155',
    fontFamily: Fonts.PoppinsRegular,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 22,
    marginBottom: 12,
  },
  section: {
    fontSize: 16,
    marginLeft: 6,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
  },
  footer: {
    marginTop: 8,
  },
});
