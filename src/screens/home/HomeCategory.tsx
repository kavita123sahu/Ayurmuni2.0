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
import { SCREEN, SCREEN_PADDING_H } from '../../constants/layout';
import { resolveServiceCategoryKey } from '../../utils/serviceCategoryUtils';

const ITEM_GAP = Platform.OS === 'ios' ? 8 : 6;
const TILE = 48;
const PEEK_SLOTS = 5.35;

interface Category {
  id: string;
  name: string;
  image_url: string;
  redirect_url: string;
}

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
  if (count <= 0) return TILE + 8;
  if (count <= 6) {
    return Math.floor(
      (contentW - ITEM_GAP * Math.max(count - 1, 0)) / count,
    );
  }
  return Math.max(TILE + 8, Math.floor(contentW / PEEK_SLOTS));
};

const CategoryTile = ({
  item,
  width,
  onPress,
}: {
  item: Category;
  width: number;
  onPress: () => void;
}) => {
  const scale = useSharedValue(1);
  const iconName = resolveCategoryIcon(item);
  const imageUri = resolveCategoryImageUri(item);
  const showImage = item.id !== 'all' && imageUri.length > 0;

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable onPress={onPress} style={[styles.item, { width }]}>
      <Animated.View style={[styles.tile, animStyle]}>
        {showImage ? (
          <Image
            source={{ uri: imageUri }}
            style={styles.tileImage}
            resizeMode="contain"
          />
        ) : (
          <TablerIcon name={iconName} size={22} color={Colors.primaryColor} />
        )}
      </Animated.View>

      <Text
        numberOfLines={1}
        ellipsizeMode="tail"
        allowFontScaling={false}
        style={styles.label}
      >
        {formatCategoryLabel(item.name)}
      </Text>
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
  const scrollEnabled = listData.length > 6;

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
      }
    },
    [navigation],
  );

  const renderItem = useCallback(
    ({ item }: { item: Category }) => (
      <CategoryTile
        item={item}
        width={itemWidth}
        onPress={() => handlePress(item)}
      />
    ),
    [handlePress, itemWidth],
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
        contentContainerStyle={styles.container}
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
    // Hug icon + label — fixed height was leaving a white band under labels
    marginTop: 0,
    marginBottom: 0,
  },
  wrapperSticky: {
    marginTop: 0,
    marginBottom: 0,
  },
  container: {
    paddingLeft: 0,
    paddingRight: 0,
    paddingTop: 0,
    paddingBottom: 0,
    alignItems: 'flex-start',
  },
  item: {
    alignItems: 'center',
  },
  tile: {
    width: TILE,
    height: TILE,
    borderRadius: 5,
    backgroundColor: '#F1F4F2',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  tileImage: {
    width: 34,
    height: 34,
  },
  label: {
    marginTop: 2,
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsMedium,
    width: '100%',
    paddingHorizontal: 1,
    includeFontPadding: false,
  },
});
