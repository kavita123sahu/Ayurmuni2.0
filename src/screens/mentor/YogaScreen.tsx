import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  Text,
  FlatList,
  Image,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import Video from 'react-native-video';
import Header from '../../components/Header';
import SearchBar from '../../components/SearchBar';
import { Fonts } from '../../common/Fonts';
import { Colors } from '../../common/Colors';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDebounce } from '../../hooks/useDebaunce';
import { matchesSearch } from '../../utils/searchUtils';
import TablerIcon from '../../components/TablerIcon';
import * as _YOGA_SERVICES from '../../services/YogaServices';
import {
  formatYogaDurationLabel,
  normalizeYogaSessionList,
  resolveYogaThumbnailUri,
  resolveYogaVideoUri,
  yogaCardSubtitle,
} from '../../utils/yogaUtils';
import { itemMatchesHealthConcern } from '../../utils/healthConcernMatch';

const VIDEO_FILE_EXT = /\.(mp4|mov|m4v|webm|m3u8|mpd)(\?|#|$)/i;

const isYogaStillUri = (uri?: string | null) => {
  const value = String(uri || '').trim();
  if (!value) return false;
  return !VIDEO_FILE_EXT.test(value);
};

const YogaListVideoThumb = ({ item }: { item: any }) => {
  const videoUri = resolveYogaVideoUri(item);
  const thumbUri = resolveYogaThumbnailUri(item);
  const stillUri = isYogaStillUri(thumbUri) ? thumbUri : '';
  const [thumbFailed, setThumbFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const showThumb = Boolean(stillUri) && !thumbFailed;

  if (showThumb) {
    return (
      <View style={styles.thumbWrap}>
        <Image
          source={{ uri: stillUri }}
          style={styles.thumb}
          resizeMode="cover"
          onError={() => setThumbFailed(true)}
        />
        {videoUri ? (
          <View style={styles.videoBadge} pointerEvents="none">
            <TablerIcon name="play" size={14} color="#FFFFFF" />
          </View>
        ) : null}
      </View>
    );
  }

  if (videoUri && !videoFailed) {
    return (
      <View style={styles.thumbWrap}>
        <Video
          source={{ uri: videoUri }}
          style={styles.thumb}
          resizeMode="cover"
          muted
          repeat
          paused={false}
          controls={false}
          playInBackground={false}
          playWhenInactive={false}
          ignoreSilentSwitch="obey"
          disableFocus
          shutterColor="transparent"
          onError={() => setVideoFailed(true)}
        />
        <View style={styles.videoBadge} pointerEvents="none">
          <TablerIcon name="play" size={14} color="#FFFFFF" />
        </View>
      </View>
    );
  }

  return (
    <Image
      source={require('../../assets/images/login/7.jpg')}
      style={styles.thumb}
      resizeMode="cover"
    />
  );
};

const YogaScreen = (props: any) => {
  const routeHealthCategoryId =
    props?.route?.params?.health_category_id != null
      ? String(props.route.params.health_category_id)
      : '';
  const routeHealthDiseaseId =
    props?.route?.params?.health_disease_id != null
      ? String(props.route.params.health_disease_id)
      : '';
  const routeCategoryName = String(props?.route?.params?.categoryName || '').trim();

  const [searchText, setSearchText] = useState('');
  const debouncedSearch = useDebounce(searchText, 400);
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const concernMatch = useMemo(
    () => ({
      healthCategoryId: routeHealthCategoryId || null,
      healthDiseaseId: routeHealthDiseaseId || null,
      categoryName: routeCategoryName || null,
      diseaseName: routeHealthDiseaseId ? routeCategoryName || null : null,
      strict: Boolean(routeHealthDiseaseId),
    }),
    [routeHealthCategoryId, routeHealthDiseaseId, routeCategoryName],
  );

  const loadSessions = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      const res = await _YOGA_SERVICES.getYogaSession({
        ...(routeHealthDiseaseId
          ? { health_disease_id: routeHealthDiseaseId }
          : routeHealthCategoryId
            ? { health_category_id: routeHealthCategoryId }
            : {}),
      });
      const list = normalizeYogaSessionList(res).filter(item =>
        itemMatchesHealthConcern(item, concernMatch),
      );
      setSessions(list);
    } catch (e) {
      console.log('YOGA_LIST_ERROR', e);
      setSessions([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [routeHealthCategoryId, routeHealthDiseaseId, concernMatch]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim();
    if (!q) return sessions;
    return sessions.filter(item =>
      matchesSearch(
        q,
        item.title,
        item.name,
        item.short_description,
        item.difficulty,
        item.duration,
      ),
    );
  }, [debouncedSearch, sessions]);

  const renderItem = ({ item }: { item: any }) => {
    const meta = [item.difficulty, formatYogaDurationLabel(item?.duration)].filter(Boolean).join(' • ');
    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.9}
        onPress={() =>
          props.navigation.navigate('YogaSession', { item })
        }
      >
        <YogaListVideoThumb item={item} />
        <View style={styles.content}>
          <Text style={styles.title}>
            {item.title || item.name}
          </Text>
          {!!meta && <Text style={styles.subtitle}>{meta}</Text>}
          {!!yogaCardSubtitle(item.title || item.name, item.short_description) && (
            <Text style={styles.desc}>
              {yogaCardSubtitle(item.title || item.name, item.short_description)}
            </Text>
          )}
        </View>
        <View style={styles.playBtn}>
          <TablerIcon name="video" size={18} color={Colors.primaryColor} />
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.background} />
      <Header
        title={routeCategoryName ? `${routeCategoryName} Yoga` : 'Yoga Sessions'}
        subtitle="Practice with guided videos"
        onBack={() => props.navigation.goBack()}
      />

      <View style={styles.searchWrap}>
        <SearchBar
          value={searchText}
          onChangeText={setSearchText}
          placeholder="Search yoga sessions..."
        />
      </View>

      {loading && sessions.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color={Colors.primaryColor} />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item, index) => String(item.id || index)}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadSessions(true)}
              tintColor={Colors.primaryColor}
            />
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyTitle}>No yoga sessions</Text>
              <Text style={styles.emptySub}>
                {debouncedSearch.trim()
                  ? 'Try another search.'
                  : 'Sessions for this concern will appear here when available.'}
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
};

export default YogaScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 20,
    backgroundColor: Colors.background,
  },
  searchWrap: {
    paddingBottom: 8,
  },
  listContent: {
    paddingBottom: 28,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    // maxHeight: 100,
    borderColor: '#EEF2F6',
    padding: 10,
    marginBottom: 12,
    gap: 12,
  },
  thumbWrap: {
    width: 88,
    height: 88,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#F1F5F9',
  },
  thumb: {
    width: 88,
    height: 88,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
  },
  thumbPoster: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.5,
    borderRadius: 12,
  },
  videoBadge: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(13, 97, 78, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontFamily: Fonts.PoppinsSemiBold,
    color: Colors.textColor,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 12,
    fontFamily: Fonts.PoppinsMedium,
    color: Colors.primaryColor,
  },
  desc: {
    marginTop: 2,
    fontSize: 12,
    fontFamily: Fonts.PoppinsRegular,
    color: '#64748B',
  },
  playBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#0D614E14',
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    minHeight: 220,
  },
  emptyTitle: {
    fontSize: 16,
    fontFamily: Fonts.PoppinsSemiBold,
    color: Colors.textColor,
  },
  emptySub: {
    marginTop: 6,
    fontSize: 13,
    fontFamily: Fonts.PoppinsRegular,
    color: '#64748B',
    textAlign: 'center',
  },
});
