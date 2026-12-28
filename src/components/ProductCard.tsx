import React, { memo, useEffect, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  Dimensions,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { Pressable } from 'react-native-gesture-handler';
import { Fonts } from '../common/Fonts';
import { CARD_SURFACE } from '../constants/cardStyles';
import { TYPO, RADIUS } from '../constants/responsive';
import TablerIcon from './TablerIcon';
import BlinkitAddButton from './BlinkitAddButton';
import WishlistButton from './WishlistButton';
import {
  getAddQtyBlockMessage,
  trackListingStock,
  getProductStockQty,
  isProductOutOfStock,
  LOW_STOCK_THRESHOLD,
} from '../utils/productStockUtils';
import { showSuccessToast } from '../config/Key';
import { canAddProductWithoutPrescription } from '../utils/prescriptionUtils';
import { formatDiscountOff, RupeeAmount, roundDiscountPercent } from '../utils/currencyUtils';
import { isItemWishlisted } from '../hooks/useWishlistSync';

const GRID_GAP = 10;
const IMAGE_HEIGHT_GRID = 143;
const IMAGE_HEIGHT_HORIZONTAL = 143;
const TITLE_H = 18;
const TITLE_LINES = 2;
const TITLE_BLOCK_H = TITLE_H * TITLE_LINES;
const SUBTITLE_H = 14;
const STOCK_NOTE_MAX_LINES = 2;
const SUBTITLE_STACK_H = SUBTITLE_H * 2 + 2;
const PRICE_H = 20;
const MRP_H = 14;
const INFO_PAD_TOP = 8;
const INFO_PAD_BOTTOM = 9;
/** Every line has its own fixed slot, so long prices / MRP never wrap out of the card. */
const INFO_HEIGHT =
  INFO_PAD_TOP +
  TITLE_BLOCK_H +
  4 +
  SUBTITLE_STACK_H +
  4 +
  PRICE_H +
  2 +
  MRP_H +
  INFO_PAD_BOTTOM;
export const GRID_CARD_HEIGHT = IMAGE_HEIGHT_GRID + INFO_HEIGHT;
export const HORIZONTAL_CARD_HEIGHT = IMAGE_HEIGHT_HORIZONTAL + INFO_HEIGHT;
/** Rail card width scales with the screen (≈2.3 cards visible), clamped for tiny / tablet screens. */
export const HORIZONTAL_CARD_WIDTH = Math.round(
  Math.min(196, Math.max(150, Dimensions.get('window').width * 0.42)),
);

/** Default 2-col grid width for full-width screens */
export const getGridCardWidth = (screenWidth: number) => {
  const pad = screenWidth < 360 ? 16 : 20;
  return (screenWidth - pad * 2 - GRID_GAP) / 2;
};

/** @deprecated prefer getGridCardWidth(useWindowDimensions().width) */
export const GRID_CARD_WIDTH = getGridCardWidth(
  Dimensions.get('window').width,
);

type Props = {
  item: any;
  variant: 'grid' | 'horizontal';
  cartQty: number;
  isAdding: boolean;
  showWishlist?: boolean;
  actionsLocked?: boolean;
  /** Required for proper grid fit — parent should pass measured column width */
  gridWidth?: number;
  /** Kept so existing callers stay valid. Titles always use up to 2 lines. */
  wrapTitle?: boolean;
  /** TopSellingList only: wrap low-stock note when it does not fit one line. */
  fitLowStockNote?: boolean;
  onPress: () => void;
  onAdd: () => void;
  onIncrement: () => void;
  onDecrement: () => void;
  onWishlist?: () => void;
};

const ProductCard: React.FC<Props> = ({
  item,
  variant,
  cartQty,
  isAdding,
  showWishlist = true,
  actionsLocked = false,
  gridWidth,
  fitLowStockNote = false,
  onPress,
  onAdd,
  onIncrement,
  onDecrement,
  onWishlist,
}) => {
  const { width: screenW } = useWindowDimensions();
  const isGrid = variant === 'grid';
  const cardWidth = isGrid
    ? gridWidth ?? getGridCardWidth(screenW)
    : HORIZONTAL_CARD_WIDTH;
  const imageHeight = isGrid ? IMAGE_HEIGHT_GRID : IMAGE_HEIGHT_HORIZONTAL;

  const discountFromPrice =
    item?.mrp > item?.selling_price
      ? Math.round(((item.mrp - item.selling_price) / item.mrp) * 100)
      : 0;
  const discount =
    roundDiscountPercent(item?.discount) || discountFromPrice;

  trackListingStock(item);
  const stockQty = getProductStockQty(item);
  const isOutOfStock = isProductOutOfStock(item);
  const maxQuantity =
    stockQty == null || !Number.isFinite(stockQty) ? null : stockQty;
  const productImageUri = String(
    item?.image_url || item?.image || item?.thumbnail || '',
  ).trim();

  useEffect(() => {
    if (!productImageUri) return;
    Image.prefetch(productImageUri).catch(() => { });
  }, [productImageUri]);

  const ratingValue = Number(item?.avg_rating);
  const ratingLabel = Number.isFinite(ratingValue) ? ratingValue.toFixed(1) : '0.0';

  const lowStockNote =
    !isOutOfStock &&
      maxQuantity != null &&
      maxQuantity > 0 &&
      maxQuantity <= LOW_STOCK_THRESHOLD
      ? maxQuantity === 1
        ? 'Hurry! Only 1 item left in stock.'
        : `Selling fast! Only ${maxQuantity} items left.`
      : '';
  const [stockNoteLines, setStockNoteLines] = useState(1);
  useEffect(() => {
    setStockNoteLines(1);
  }, [lowStockNote, cardWidth, fitLowStockNote]);
  const wrapStockNote = Boolean(fitLowStockNote && lowStockNote);
  const stockNoteLineCount = wrapStockNote ? stockNoteLines : 1;
  const subtitleStackH = lowStockNote
    ? SUBTITLE_H + 2 + SUBTITLE_H * stockNoteLineCount
    : SUBTITLE_H;
  // Card height stays fixed. Short titles and missing stock notes only pull the lines below upward.
  const infoHeight =
    INFO_HEIGHT + (wrapStockNote && stockNoteLines > 1 ? SUBTITLE_H : 0);
  const cardHeight =
    (isGrid ? IMAGE_HEIGHT_GRID : IMAGE_HEIGHT_HORIZONTAL) + infoHeight;

  const handleAdd = () => {
    if (actionsLocked) return;
    const block = getAddQtyBlockMessage(item, 1);
    if (block) {
      showSuccessToast(block, 'error');
      return;
    }
    if (!canAddProductWithoutPrescription(item)) return;
    onAdd();
  };

  const handleIncrement = () => {
    if (actionsLocked) return;
    const block = getAddQtyBlockMessage(item, cartQty + 1);
    if (block) {
      showSuccessToast(block, 'error');
      return;
    }
    if (!canAddProductWithoutPrescription(item)) return;
    onIncrement();
  };

  const handleDecrement = () => {
    if (isOutOfStock || actionsLocked) return;
    onDecrement();
  };

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        isGrid ? styles.cardGrid : styles.cardHorizontal,
        isGrid
          ? { width: '100%', alignSelf: 'stretch' }
          : { width: cardWidth, height: cardHeight },
        pressed && styles.cardPressed,
      ]}
    >
      <View
        style={[
          styles.imageZone,
          isGrid
            ? { width: '100%', aspectRatio: 1.24 }
            : { height: imageHeight },
        ]}
      >
        {productImageUri ? (
          <Image
            source={{
              uri: productImageUri,
              ...(Platform.OS === 'ios' ? { cache: 'force-cache' as const } : null),
            }}
            style={[styles.productImage, isOutOfStock && styles.imageDimmed]}
            resizeMode="cover"
            fadeDuration={0}
          />
        ) : (
          <View style={styles.imagePlaceholder}>
            <TablerIcon name="package" size={36} color="#CBD5E1" />
          </View>
        )}

        {isOutOfStock && (
          <View style={styles.outOfStockBadge}>
            <Text style={styles.outOfStockText} allowFontScaling={false}>
              Out of Stock
            </Text>
          </View>
        )}
        {/* // : discount > 0 ? (
        //   <View style={styles.discountBadge}>
        //     <Text style={styles.discountText} allowFontScaling={false}>
        //       {formatDiscountOff(discount)}
        //     </Text>
        //   </View>
        // ) : null} */}

        {showWishlist && onWishlist && !actionsLocked && (
          <WishlistButton
            isWishlisted={isItemWishlisted(item)}
            onPress={onWishlist}
          />
        )}

        <View style={styles.addOverlay} pointerEvents="box-none">
          <BlinkitAddButton
            quantity={isOutOfStock ? 0 : cartQty}
            isAdding={isAdding}
            locked={actionsLocked}
            outOfStock={isOutOfStock}
            maxQuantity={isOutOfStock ? 0 : maxQuantity}
            compact
            onAdd={handleAdd}
            onIncrement={handleIncrement}
            onDecrement={handleDecrement}
          />
        </View>
      </View>

      <View
        style={[styles.infoZone, { height: infoHeight }]}
      >
        <Text
          numberOfLines={TITLE_LINES}
          ellipsizeMode="clip"
          style={styles.title}
          allowFontScaling={false}
        >
          {item.product_name || item.name || 'Product'}
        </Text>
        <View
          style={[
            styles.subtitleCol,
            { height: subtitleStackH },
          ]}
        >
          <Text
            numberOfLines={1}
            style={styles.subtitle}
            allowFontScaling={false}
          >
            {item.brand_name || ' '}
          </Text>
          {!!lowStockNote && (
            <>
              {wrapStockNote ? (
                <Text
                  style={[styles.subtitle, styles.stockNote, styles.stockNoteMeasure]}
                  allowFontScaling={false}
                  onTextLayout={event => {
                    const next = Math.min(
                      STOCK_NOTE_MAX_LINES,
                      Math.max(1, event.nativeEvent.lines?.length || 1),
                    );
                    setStockNoteLines(prev => (prev === next ? prev : next));
                  }}
                >
                  {lowStockNote}
                </Text>
              ) : null}
              <Text
                numberOfLines={stockNoteLineCount}
                style={[styles.subtitle, styles.stockNote]}
                allowFontScaling={false}
              >
                {lowStockNote}
              </Text>
            </>
          )}
        </View>

        <View style={styles.priceRow}>
          <RupeeAmount
            value={item?.selling_price || item?.price || 0}
            style={styles.price}
          />
          <View style={styles.ratingRow}>
            <View style={styles.ratingIconWrap}>
              <TablerIcon
                name="star-filled"
                size={11}
                color="#FBBF24"
              />
            </View>
            <Text
              style={styles.ratingText}
              numberOfLines={1}
              allowFontScaling={false}
            >
              {ratingLabel}
            </Text>
          </View>
        </View>

        <View style={styles.mrpRow}>
          {Number(item?.mrp) > Number(item?.selling_price || 0) ? (
            <>
              <Text style={styles.mrpPrefix} allowFontScaling={false}>
                MRP
              </Text>
              <RupeeAmount value={item.mrp} style={styles.oldPrice} />
              {discount > 0 ? (
                <View
                  style={[
                    styles.discountBadge,
                    screenW < 360 && styles.discountBadgeCompact,
                  ]}
                >
                  <Text
                    style={[
                      styles.discountText,
                      screenW < 360 && styles.discountTextCompact,
                    ]}
                    allowFontScaling={false}
                    numberOfLines={1}
                  >
                    {formatDiscountOff(discount)}
                  </Text>
                </View>
              ) : null}
            </>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
};

export default memo(ProductCard);

const styles = StyleSheet.create({
  card: {
    ...CARD_SURFACE,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
  },
  /** Spacing handled by parent FlatList / cardWrap */
  cardGrid: {
    marginRight: 0,
    marginBottom: 0,
  },
  cardHorizontal: {
    marginRight: 10,
    marginBottom: 0,
  },
  cardPressed: {
    opacity: 0.96,
    transform: [{ scale: 0.985 }],
  },
  imageZone: {
    width: '100%',
    backgroundColor: '#F8FAFB',
    position: 'relative',
    overflow: 'hidden',
    borderTopLeftRadius: RADIUS.md,
    borderTopRightRadius: RADIUS.md,
  },
  productImage: {
    width: '100%',
    height: '100%',
  },
  imageDimmed: {
    opacity: 0.55,
  },
  imagePlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
  },
  discountBadge: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    flexShrink: 0,
    marginLeft: 2,
    maxWidth: '46%',
  },
  discountBadgeCompact: {
    paddingHorizontal: 4,
    maxWidth: '42%',
  },
  discountText: {
    color: '#FFF',
    fontSize: 9,
    lineHeight: 12,
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  discountTextCompact: {
    fontSize: 8,
    lineHeight: 11,
  },
  outOfStockBadge: {
    position: 'absolute',
    top: 0,
    left: 0,
    backgroundColor: '#DC2626',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderBottomRightRadius: 10,
    zIndex: 5,
  },
  stockNote: {
    color: '#B91C1C',
    fontFamily: Fonts.PoppinsSemiBold,
  },
  stockNoteMeasure: {
    position: 'absolute',
    opacity: 0,
    left: 0,
    right: 0,
    zIndex: -1,
  },
  outOfStockText: {
    color: '#FFF',
    fontSize: TYPO.xs,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  addOverlay: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    zIndex: 20,
  },
  infoZone: {
    height: INFO_HEIGHT,
    paddingHorizontal: 10,
    paddingTop: INFO_PAD_TOP,
    paddingBottom: INFO_PAD_BOTTOM,
    justifyContent: 'flex-start',
  },
  infoZoneWrap: {
    minHeight: INFO_HEIGHT,
    paddingHorizontal: 10,
    paddingTop: INFO_PAD_TOP,
    paddingBottom: INFO_PAD_BOTTOM,
    justifyContent: 'flex-start',
  },
  title: {
    maxHeight: TITLE_BLOCK_H,
    fontSize: TYPO.sm,
    lineHeight: TITLE_H,
    color: '#1E293B',
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  subtitleCol: {
    height: SUBTITLE_STACK_H,
    marginTop: 4,
    justifyContent: 'flex-start',
    gap: 2,
  },
  subtitle: {
    width: '100%',
    minWidth: 0,
    fontSize: TYPO.xs,
    lineHeight: SUBTITLE_H,
    color: '#94A3B8',
    fontFamily: Fonts.PoppinsRegular,
    includeFontPadding: false,
  },
  priceRow: {
    height: PRICE_H,
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    overflow: 'hidden',
  },
  mrpRow: {
    height: MRP_H,
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    overflow: 'hidden',
  },
  mrpPrefix: {
    fontSize: TYPO.xs,
    lineHeight: MRP_H,
    color: '#94A3B8',
    fontFamily: Fonts.PoppinsMedium,
    includeFontPadding: false,
  },
  price: {
    fontSize: TYPO.md,
    lineHeight: PRICE_H,
    height: PRICE_H,
    color: '#111827',
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  oldPrice: {
    flexShrink: 1,
    minWidth: 0,
    fontSize: TYPO.xs,
    lineHeight: MRP_H,
    height: MRP_H,
    color: '#94A3B8',
    textDecorationLine: 'line-through',
    fontFamily: Fonts.PoppinsRegular,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  ratingRow: {
    flexShrink: 0,
    height: PRICE_H,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 2,
  },
  ratingIconWrap: {
    width: 12,
    height: PRICE_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingText: {
    minWidth: 22,
    height: PRICE_H,
    fontSize: TYPO.xs,
    lineHeight: PRICE_H,
    color: '#64748B',
    fontFamily: Fonts.PoppinsMedium,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});
