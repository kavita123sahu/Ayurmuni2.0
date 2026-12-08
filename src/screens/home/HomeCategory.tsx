import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  View,
  Text,
  StyleSheet,
  Image,
  Platform,
} from 'react-native';
import { Pressable } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useFocusEffect } from '@react-navigation/native';
import { Fonts } from '../../common/Fonts';
import { Colors } from '../../common/Colors';
import TablerIcon, { TablerIconName } from '../../components/TablerIcon';
import { HOME_CATEGORY_ROW_HEIGHT, SCREEN, SCREEN_PADDING_H } from '../../constants/layout';
import { resolveServiceCategoryKey } from '../../utils/serviceCategoryUtils';

const ITEM_GAP = Platform.OS === 'ios' ? 6 : 4;
/** Narrowest iPhone tile that still fits “Prakriti” without cutting the word. */
const MIN_TILE = 68;
const CHIP = 46;
const PEEK_SLOTS = 5.35;

interface Category {
  id: string;
  name: string;
  image_url: string;
  redirect_url: string;
}

/** Title-case first letter of each word for service category labels. */
const formatCategoryLabel = (name?: string) => {
  const raw = String(name || '').trim();
  if (!raw) return '';
  return raw
    .split(/\s+/)
    .map(word =>
      word
        ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
        : word,
    )
    .join(' ');
};

/** Filled Tabler icons for every service tile (no outline). */
const CATEGORY_ICONS: Record<string, TablerIconName> = {
  all: 'view-all',
  'view all': 'view-all',
  viewall: 'view-all',
  consult: 'medical-cross-filled',
  consultation: 'medical-cross-filled',
  consultations: 'medical-cross-filled',
  doctor: 'medical-cross-filled',
  doctors: 'medical-cross-filled',
  medicine: 'pill-filled',
  medicines: 'pill-filled',
  products: 'package-filled',
  product: 'package-filled',
  yoga: 'barbell-filled',
  diet: 'salad-filled',
  'diet plan': 'salad-filled',
};

const SERVICE_ROUTES: Record<string, string> = {
  consult: 'ConsultScreen',
  medicine: 'MedicineScreen',
  products: 'ProductsScreen',
  yoga: 'YogaScreen',
  diet: 'DietScreen',
};

const ALL_ITEM: Category = {
  id: 'all',
  name: 'All',
  image_url: '',
  redirect_url: '',
};

const resolveCategoryIcon = (item: Category): TablerIconName => {
  if (item.id === 'all') return CATEGORY_ICONS.all;
  const serviceKey = resolveServiceCategoryKey(item);
  if (serviceKey && CATEGORY_ICONS[serviceKey]) {
    return CATEGORY_ICONS[serviceKey];
  }
  const nameKey = item?.name?.trim().toLowerCase() ?? '';
  return CATEGORY_ICONS[nameKey] ?? 'category-filled';
};

const resolveCategoryImageUri = (item: Category): string => {
  const raw =
    item?.image_url ||
    (item as any)?.image ||
    (item as any)?.icon_url ||
    (item as any)?.media_url ||
    '';
  return typeof raw === 'string' ? raw.trim() : '';
};

const getContentWidth = () =>
  Math.max(280, SCREEN.width - SCREEN_PADDING_H * 2);

const getItemWidth = (count: number) => {
  const contentW = getContentWidth();
  if (count <= 0) return Platform.OS === 'ios' ? MIN_TILE : 56;
  if (Platform.OS !== 'ios') {
    if (count <= 6) {
      return Math.floor(
        (contentW - ITEM_GAP * Math.max(count - 1, 0)) / count,
      );
    }
    return Math.max(56, Math.floor(contentW / PEEK_SLOTS));
  }
  const equal = Math.floor(
    (contentW - ITEM_GAP * Math.max(count - 1, 0)) / count,
  );
  if (equal >= MIN_TILE) return equal;
  const fit = Math.max(
    1,
    Math.min(
      count,
      Math.floor((contentW + ITEM_GAP) / (MIN_TILE + ITEM_GAP)),
    ),
  );
  return Math.floor((contentW - ITEM_GAP * Math.max(fit - 1, 0)) / fit);
};

const CategoryTile = ({
  item,
  active,
  width,
  onPress,
}: {
  item: Category;
  active: boolean;
  width: number;
  onPress: () => void;
}) => {
  const scale = useSharedValue(1);
  const iconName = resolveCategoryIcon(item);
  const imageUri = resolveCategoryImageUri(item);
  const showImage = item.id !== 'all' && imageUri.length > 0;
  const isIOS = Platform.OS === 'ios';
  const tileSize = isIOS ? CHIP : Math.min(44, Math.max(32, width - 8));

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      onPress={onPress}
      style={[styles.item, !isIOS && styles.itemAndroid, { width }]}
    >
      <Animated.View style={animStyle}>
        <View
          style={[
            isIOS ? styles.tile : styles.tileAndroid,
            !isIOS && { width: tileSize, height: tileSize },
            active && (isIOS ? styles.tileActive : styles.tileActiveAndroid),
          ]}
        >
          {showImage ? (
            <Image
              source={{ uri: imageUri }}
              style={
                isIOS
                  ? styles.tileImage
                  : { width: tileSize - 4, height: tileSize - 4 }
              }
              resizeMode="contain"
            />
          ) : (
            <TablerIcon
              name={iconName}
              size={22}
              color={
                active && isIOS ? Colors.bottomActive : Colors.primaryColor
              }
            />
          )}
        </View>
      </Animated.View>

      <Text
        numberOfLines={1}
        adjustsFontSizeToFit={isIOS}
        minimumFontScale={0.8}
        allowFontScaling={false}
        ellipsizeMode="tail"
        style={[
          isIOS ? styles.label : styles.labelAndroid,
          active && (isIOS ? styles.labelActive : styles.labelActiveAndroid),
        ]}
      >
        {formatCategoryLabel(item.name)}
      </Text>

      <View
        style={
          active
            ? isIOS
              ? styles.activeIndicator
              : styles.activeIndicatorAndroid
            : styles.activeIndicatorSpacer
        }
      />
    </Pressable>
  );
};

const CategoryGap = () => <View style={{ width: ITEM_GAP }} />;

type Props = {
  data?: Category[];
  navigation: any;
  sticky?: boolean;
};

const HomeCategory = ({ data = [], navigation, sticky = false }: Props) => {
  const [activeId, setActiveId] = useState('all');

  useFocusEffect(
    useCallback(() => {
      setActiveId('all');
    }, []),
  );

  const services = useMemo(
    () => (Array.isArray(data) ? data.filter(Boolean) : []),
    [data],
  );

  const listData = useMemo(() => [ALL_ITEM, ...services], [services]);
  const itemWidth = useMemo(
    () => getItemWidth(listData.length),
    [listData.length],
  );
  const rowWidth =
    itemWidth * listData.length + ITEM_GAP * Math.max(listData.length - 1, 0);
  const scrollEnabled =
    Platform.OS === 'ios'
      ? rowWidth > getContentWidth() + 1
      : listData.length > 6;

  const handlePress = useCallback(
    (item: Category) => {
      setActiveId(item.id);

      const redirectUrl = item?.redirect_url?.trim();

      if (redirectUrl) {
        navigation.navigate(redirectUrl as never);
        return;
      }

      const nameKey = item?.name?.trim().toLowerCase() ?? '';
      const serviceKey = resolveServiceCategoryKey(item) ?? nameKey;
      const route =
        SERVICE_ROUTES[serviceKey] || SERVICE_ROUTES[nameKey] || null;

      if (route) {
        navigation.navigate(route as never);
        return;
      }
    },
    [navigation],
  );

  const renderItem = useCallback(
    ({ item }: { item: Category }) => (
      <CategoryTile
        item={item}
        active={item.id === activeId}
        width={itemWidth}
        onPress={() => handlePress(item)}
      />
    ),
    [activeId, handlePress, itemWidth],
  );

  if (!services.length) {
    return null;
  }

  return (
    <View style={[styles.wrapper, sticky && styles.wrapperSticky]}>
      <FlatList
        horizontal
        data={listData}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        scrollEnabled={scrollEnabled}
        showsHorizontalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[
          styles.container,
          Platform.OS !== 'ios' && styles.containerAndroid,
        ]}
        ItemSeparatorComponent={CategoryGap}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={5}
        decelerationRate="fast"
        removeClippedSubviews={false}
      />
    </View>
  );
};

export default React.memo(HomeCategory);

const styles = StyleSheet.create({
  wrapper: {
    height: HOME_CATEGORY_ROW_HEIGHT,
    marginTop: 0,
    marginBottom: 0,
    overflow: 'hidden',
  },
  wrapperSticky: {
    marginTop: 0,
    marginBottom: 0,
  },
  // Parent header already applies SCREEN_PADDING_H — do not pad again.
  container: {
    paddingLeft: 0,
    paddingRight: 0,
    paddingTop: 2,
    paddingBottom: 0,
    alignItems: 'flex-start',
  },
  containerAndroid: {
    paddingVertical: 4,
  },
  item: {
    alignItems: 'center',
    paddingHorizontal: 0,
    paddingBottom: 0,
  },
  itemAndroid: {
    paddingHorizontal: 1,
    paddingBottom: 2,
  },
  tile: {
    width: CHIP,
    height: CHIP,
    borderRadius: 14,
    backgroundColor: '#F3F6F4',
    borderWidth: 1,
    borderColor: '#E3EBE6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  tileAndroid: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  tileActive: {
    backgroundColor: '#F8E4E8',
    borderColor: Colors.bottomActive,
    borderWidth: 1.5,
  },
  tileActiveAndroid: {
    opacity: 1,
  },
  tileImage: {
    width: 30,
    height: 30,
  },
  label: {
    marginTop: 4,
    fontSize: 11,
    lineHeight: 15,
    textAlign: 'center',
    color: '#334155',
    fontFamily: Fonts.PoppinsMedium,
    width: '100%',
  },
  labelAndroid: {
    marginTop: 3,
    fontSize: 10,
    lineHeight: 13,
    height: 13,
    textAlign: 'center',
    color: '#334155',
    fontFamily: Fonts.PoppinsMedium,
    width: '100%',
    paddingHorizontal: 1,
    includeFontPadding: false,
  },
  labelActive: {
    color: Colors.bottomActive,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  labelActiveAndroid: {
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  activeIndicator: {
    marginTop: 3,
    width: 28,
    height: 3,
    borderRadius: 999,
    backgroundColor: Colors.bottomActive,
  },
  activeIndicatorAndroid: {
    marginTop: 3,
    width: 28,
    height: 3,
    borderRadius: 999,
    backgroundColor: Colors.primaryColor,
  },
  activeIndicatorSpacer: {
    marginTop: 3,
    width: 28,
    height: 3,
  },
});
