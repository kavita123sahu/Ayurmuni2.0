
import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  Image,
  StyleSheet,
  Animated,
  ImageSourcePropType,
  PixelRatio,
  TouchableOpacity,
  Linking,
  useWindowDimensions,
  Platform,
} from 'react-native';
import { Colors } from '../common/Colors';
import { Fonts } from '../common/Fonts';
import { BANNER, getContentWidth, getScreenPaddingH, TYPO } from '../constants/responsive';
import TablerIcon from './TablerIcon';
import { useNavigation } from '@react-navigation/native';
import ProductImagePreviewModal from './ProductImagePreviewModal';
import { resolveBannerNavigation } from '../utils/bannerNavigation';
import { getHomeStackNavigation } from '../navigation/navigationUtils';
import { navigationRef } from '../navigation/navigationRef';

const TAB_SCREEN_BY_BANNER: Record<string, string> = {
  Home: 'Home',
  Products: 'Products',
  Medicines: 'Medicines',
  Consult: 'Consult',
  Profile: 'Profile',
  MyCart: 'MyCart',
};

/** Home banners sit inside the tab. Product, doctor, and diet screens live on the stack above it. */
const navigationForBanner = (navigation: any, screen: string) => {
  const tabScreen = TAB_SCREEN_BY_BANNER[screen];
  const wanted = tabScreen ? 'Home' : screen;
  let current = navigation;
  for (let depth = 0; depth < 8 && current; depth += 1) {
    const names: string[] = current.getState?.()?.routeNames || [];
    if (names.includes(wanted) || names.includes(screen)) {
      return current;
    }
    current = current.getParent?.();
  }
  return navigation?.getParent?.()?.getParent?.() || navigation;
};

const SPACING = 10;
const AUTO_SLIDE_MS = 4500;

type Props = {
  images: any[];
  itemWidth?: number;
  itemHeight?: number;
  aspectRatio?: number;
  showIndicator?: boolean;
  DynamicResize?: 'cover' | 'contain';
  autoSlide?: boolean;
  embedded?: boolean;
  /** Home promo banners vs product gallery */
  mode?: 'product' | 'banner';
  /** Disable fullscreen preview (banner default) */
  enablePreview?: boolean;
  /**
   * Product details gallery: width 100% of parent, height from aspect ratio
   * (no tight max-height). Other screens keep fixed card sizing.
   */
  fullBleed?: boolean;
  showPreviewChip?: boolean;
};

const getUriFromSource = (source: ImageSourcePropType | null): string | null => {
  if (!source || typeof source === 'number') return null;
  const uri = (source as { uri?: string })?.uri;
  return uri ? String(uri) : null;
};

type ResolvedImage = {
  item: any;
  source: ImageSourcePropType;
  uri: string | null;
};

const Detailimages: React.FC<Props> = ({
  images,
  itemWidth,
  itemHeight,
  aspectRatio = BANNER.aspectRatio,
  DynamicResize,
  showIndicator = true,
  autoSlide = true,
  embedded = false,
  mode = 'product',
  fullBleed = false,
  enablePreview,
}) => {
  const isBanner = mode === 'banner';
  const isProductFullBleed = fullBleed && !isBanner;
  const resizeMode = isBanner
    ? (DynamicResize ?? 'cover')
    : (DynamicResize ?? (isProductFullBleed ? 'contain' : 'cover'));
  const allowPreview = enablePreview ?? !isBanner;

  const { width: windowWidth } = useWindowDimensions();
  const paddingH = getScreenPaddingH(windowWidth);
  const fallbackWidth = itemWidth ?? getContentWidth(paddingH, windowWidth);
  const [layoutWidth, setLayoutWidth] = useState(0);
  // Banners / product-detail fullBleed page at full measured (or window) width.
  const finalWidth = isBanner || isProductFullBleed
    ? Math.round(layoutWidth > 0 ? layoutWidth : windowWidth)
    : layoutWidth > 0
      ? layoutWidth
      : fallbackWidth;
  // Product details: loose height from full width × aspectRatio (no 248px   cap).
  const productAspect = aspectRatio > 0 ? aspectRatio : 1;
  const finalHeight =
    itemHeight ??
    PixelRatio.roundToNearestPixel(
      isProductFullBleed ? finalWidth / productAspect : finalWidth / aspectRatio,
    );

  const slideGap = isProductFullBleed || embedded || isBanner ? 0 : SPACING;
  const slideSize = finalWidth + slideGap;

  const navigation = useNavigation<any>();

  const scrollX = useRef(new Animated.Value(0)).current;
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
        useNativeDriver: false,
      }),
    [scrollX],
  );
  const flatListRef = useRef<FlatList>(null);
  const prefetchedRef = useRef<Set<string>>(new Set());
  const [activeIndex, setActiveIndex] = useState(0);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);

  const safeImages = useMemo(
    () => (Array.isArray(images) ? images.filter(Boolean) : []),
    [images],
  );

  const getImageSource = useCallback(
    (item: any): ImageSourcePropType | null => {
      if (!item) return null;

      if (typeof item === 'number') return item;

      if (typeof item === 'string' && item.length > 0) {
        return {
          uri: item,
          ...(Platform.OS === 'ios' ? { cache: 'force-cache' as const } : null),
        };
      }

      if (item?.uri) {
        return Platform.OS === 'ios'
          ? { ...item, cache: item.cache || 'force-cache' }
          : item;
      }

      const uri =
        item?.image_url ||
        item?.media_url ||
        item?.hero_image ||
        item?.banner_image ||
        item?.image ||
        item?.url;

      return uri
        ? {
          uri: String(uri),
          ...(Platform.OS === 'ios' ? { cache: 'force-cache' as const } : null),
        }
        : null;
    },
    [],
  );

  // Parent re-renders often hand us a new array with the same URLs; reusing the
  // previous entries keeps Image `source` identity stable so slides don't reload/flash.
  const resolvedRef = useRef<{ key: string; list: ResolvedImage[] }>({
    key: '',
    list: [],
  });
  const resolvedImages = useMemo(() => {
    const out: ResolvedImage[] = [];
    safeImages.forEach(item => {
      const source = getImageSource(item);
      if (source) {
        out.push({ item, source, uri: getUriFromSource(source) });
      }
    });
    const key = out
      .map(e => e.uri ?? (typeof e.source === 'number' ? e.source : ''))
      .join('|');
    if (key === resolvedRef.current.key) return resolvedRef.current.list;
    resolvedRef.current = { key, list: out };
    return out;
  }, [safeImages, getImageSource]);

  const previewImages = useMemo(
    () =>
      resolvedImages.map(entry => ({
        source: entry.source,
        uri: entry.uri ?? undefined,
      })),
    [resolvedImages],
  );

  useEffect(() => {
    resolvedImages.forEach(entry => {
      if (!entry.uri || prefetchedRef.current.has(entry.uri)) return;
      prefetchedRef.current.add(entry.uri);
      Image.prefetch(entry.uri).catch(() => {
        prefetchedRef.current.delete(entry.uri!);
      });
    });
  }, [resolvedImages]);

  const handleBannerPress = useCallback(
    (item: any) => {
      if (!isBanner) return;

      const target = resolveBannerNavigation(
        item?.redirect_link || item?.redirect_url,
        item,
      );

      if (!target) {
        return;
      }

      if (target.screen === '__external__' && target.params?.url) {
        Linking.openURL(String(target.params.url)).catch(() => undefined);
        return;
      }

      const tabScreen = TAB_SCREEN_BY_BANNER[target.screen];
      if (tabScreen) {
        const tabNav = navigationForBanner(navigation, tabScreen);
        tabNav.navigate(tabScreen, target.params);
        return;
      }

      const stackNav =
        getHomeStackNavigation(navigation) ||
        navigation?.getParent?.() ||
        navigation;
      const openScreen = (nav: any) => {
        if (!nav?.navigate) return false;
        if (target.params) nav.navigate(target.screen, target.params);
        else nav.navigate(target.screen);
        return true;
      };

      if (openScreen(stackNav)) return;
      if (navigationRef.isReady()) {
        if (target.params) {
          navigationRef.navigate(target.screen as any, target.params);
        } else {
          navigationRef.navigate(target.screen as any);
        }
      }
    },
    [isBanner, navigation],
  );

  useEffect(() => {
    if (!autoSlide || resolvedImages.length <= 1 || previewVisible) return;

    const timer = setInterval(() => {
      setActiveIndex(prev => {
        const next = (prev + 1) % resolvedImages.length;
        flatListRef.current?.scrollToOffset({
          offset: next * slideSize,
          animated: true,
        });
        return next;
      });
    }, AUTO_SLIDE_MS);

    return () => clearInterval(timer);
  }, [autoSlide, resolvedImages.length, slideSize, previewVisible]);

  const openPreview = useCallback(
    (index: number) => {
      if (!allowPreview || previewImages.length === 0) return;
      setPreviewIndex(Math.min(index, previewImages.length - 1));
      setPreviewVisible(true);
    },
    [allowPreview, previewImages.length],
  );

  const closePreview = useCallback(() => {
    setPreviewVisible(false);
  }, []);

  const getItemLayout = useCallback(
    (_: unknown, index: number) => ({
      length: index === 0 ? finalWidth : slideSize,
      offset: slideSize * index,
      index,
    }),
    [slideSize, finalWidth],
  );

  const renderSlide = useCallback(
    ({ item: entry, index }: { item: ResolvedImage; index: number }) => (
      <TouchableOpacity
        activeOpacity={isBanner || allowPreview ? 0.92 : 1}
        disabled={!isBanner && !allowPreview}
        onPress={() => {
          if (isBanner) {
            handleBannerPress(entry.item);
          } else {
            openPreview(index);
          }
        }}
        style={[
          styles.slide,
          isBanner && styles.slideBanner,
          isProductFullBleed && styles.slideFullBleed,
          {
            marginLeft: index === 0 ? 0 : slideGap,
            width: finalWidth,
            height: finalHeight,
          },
        ]}
      >
        <Image
          source={entry.source}
          style={styles.image}
          resizeMode={resizeMode}
          fadeDuration={0}
        />
      </TouchableOpacity>
    ),
    [
      isBanner,
      isProductFullBleed,
      allowPreview,
      handleBannerPress,
      openPreview,
      slideGap,
      finalWidth,
      finalHeight,
      resizeMode,
    ],
  );

  if (resolvedImages.length === 0) return null;

  return (
    <View
      style={[
        styles.wrapper,
        embedded && styles.wrapperEmbedded,
        isBanner && styles.wrapperBanner,
        isProductFullBleed && styles.wrapperFullBleed,
        isProductFullBleed && { height: finalHeight },
      ]}
      onLayout={e => {
        if (!isBanner && !isProductFullBleed) return;
        const w = Math.round(e.nativeEvent.layout.width);
        if (w > 0 && w !== layoutWidth) {
          setLayoutWidth(w);
        }
      }}
    >
      <FlatList
        ref={flatListRef}
        data={resolvedImages}
        horizontal
        style={
          isBanner || isProductFullBleed
            ? {
              width: '100%',
              ...(isProductFullBleed ? { height: finalHeight } : {}),
            }
            : undefined
        }
        showsHorizontalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
        keyExtractor={(entry, index) => `${entry.uri ?? 'slide'}-${index}`}
        getItemLayout={getItemLayout}
        snapToInterval={slideSize}
        snapToAlignment="start"
        decelerationRate="fast"
        disableIntervalMomentum
        bounces={false}
        // Clipping/virtualising a handful of slides causes blank flashes while swiping.
        removeClippedSubviews={false}
        initialNumToRender={Math.min(resolvedImages.length, 3)}
        maxToRenderPerBatch={4}
        windowSize={7}
        contentContainerStyle={[
          embedded || isProductFullBleed
            ? styles.listContentEmbedded
            : styles.listContent,
          {
            paddingHorizontal:
              embedded || isBanner || isProductFullBleed ? 0 : SPACING,
          },
        ]}
        onMomentumScrollEnd={e => {
          const index = Math.round(e.nativeEvent.contentOffset.x / slideSize);
          setActiveIndex(Math.min(index, resolvedImages.length - 1));
        }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        renderItem={renderSlide}
      />

      {allowPreview ? (
        <TouchableOpacity
          style={styles.previewBtn}
          onPress={() => openPreview(activeIndex)}
          activeOpacity={0.85}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        >
          <TablerIcon name="eye" size={14} color="#FFFFFF" />
        </TouchableOpacity>
      ) : null}

      {showIndicator && resolvedImages.length > 1 && (
        <View
          style={[
            styles.indicatorContainer,
            // (isBanner || embedded) && styles.indicatorOverlay,
            isBanner && styles.indicatorBanner,
            embedded && !isBanner && styles.indicatorEmbedded,
          ]}
        >
          {resolvedImages.map((_, index) => {
            const inputRange = [
              (index - 1) * slideSize,
              index * slideSize,
              (index + 1) * slideSize,
            ];

            const widthAnim = scrollX.interpolate({
              inputRange,
              outputRange: [6, 18, 6],
              extrapolate: 'clamp',
            });

            const opacityAnim = scrollX.interpolate({
              inputRange,
              outputRange: [0.35, 1, 0.35],
              extrapolate: 'clamp',
            });

            return (
              <Animated.View
                key={`dot-${index}`}
                style={[
                  styles.dot,
                  {
                    width: widthAnim,
                    opacity: opacityAnim,
                    backgroundColor:
                      index === activeIndex
                        ? isBanner
                          ? '#FFFFFF'
                          : Colors.primaryColor
                        : isBanner
                          ? 'rgba(255,255,255,0.45)'
                          : '#C5D9D2',
                  },
                ]}
              />
            );
          })}
        </View>
      )}

      {allowPreview ? (
        <ProductImagePreviewModal
          images={previewImages}
          visible={previewVisible}
          initialIndex={previewIndex}
          onClose={closePreview}
        />
      ) : null}
    </View>
  );
};


export default React.memo(Detailimages);

const styles = StyleSheet.create({
  wrapper: {
    marginTop: 6,
    marginBottom: 10,
    position: 'relative',
  },
  wrapperEmbedded: {
    marginTop: 0,
    marginBottom: 0,
  },
  wrapperBanner: {
    marginTop: 0,
    marginBottom: 0,
    width: '100%',
    alignSelf: 'stretch',
    overflow: 'hidden',
    borderRadius: 0,
  },
  wrapperFullBleed: {
    marginTop: 0,
    marginBottom: 0,
    width: '100%',
    alignSelf: 'stretch',
    overflow: 'hidden',
  },
  listContent: {
    paddingRight: SPACING,
  },
  listContentEmbedded: {
    paddingRight: 0,
  },
  slide: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 0.5,
    borderColor: '#E8EDF2',
  },
  slideBanner: {
    borderRadius: 0,
    borderWidth: 0,
    backgroundColor: 'transparent',
    overflow: 'hidden',
  },
  slideFullBleed: {
    borderRadius: 0,
    borderWidth: 0,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  previewBtn: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    zIndex: 6,
    elevation: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.62)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  previewBtnText: {
    color: '#FFFFFF',
    fontSize: TYPO.caption,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  indicatorContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 10,
  },
  indicatorOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    marginTop: 0,
  },
  indicatorBanner: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: '2%',
    marginTop: 0,
  },
  indicatorEmbedded: {
    bottom: 28,
  },
  dot: {
    height: 6,
    borderRadius: 3,
    marginHorizontal: 4,
  },
});