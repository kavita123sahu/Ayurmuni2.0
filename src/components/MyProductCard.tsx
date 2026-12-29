import React, { memo } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    Image,
    StyleSheet,
    Pressable,
} from 'react-native';
import { navigateToProductDetails } from '../navigation/productNavigation';
import TablerIcon from './TablerIcon';
import BlinkitAddButton from './BlinkitAddButton';
import { Fonts } from '../common/Fonts';
import { CARD_SURFACE } from '../constants/cardStyles';
import { resolveImageUri } from '../utils/imageUtils';
import { resolveCartItemImage } from '../common/DataInterface';
import { isPrescriptionRequired } from '../utils/prescriptionUtils';
import {
    resolveCartItemDiscountPercent,
    resolveCartItemMrp,
    resolveCartItemSellingPrice,
} from '../utils/cartPriceUtils';
import { formatDiscountOff, formatRupee, RupeeAmount } from '../utils/currencyUtils';
import {
    getCartInventoryQty,
    LOW_STOCK_THRESHOLD,
} from '../utils/productStockUtils';

type Props = {
    item: any;
    type: 'cart' | 'prescribed';
    isSelected: boolean;
    navigation: any;
    toggleItemSelection: (id: string) => void;
    updateQuantity: (itemId: string, action: 'plus' | 'minus' | 'remove') => void;
};

const MyProductCard = ({
    item,
    type,
    isSelected,
    navigation,
    toggleItemSelection,
    updateQuantity,
}: Props) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const displayQty = qty;

    const unitSelling = resolveCartItemSellingPrice(item) || Number(item.price) || 0;
    const unitMrp = resolveCartItemMrp(item);
    const priceQty = Math.max(1, displayQty);
    const sellingLineTotal = Math.round(unitSelling * priceQty);
    const mrpLineTotal = Math.round(unitMrp * priceQty);
    const showMrp =
        unitMrp > 0 && unitSelling > 0 && unitMrp > unitSelling;
    const discountLabel = formatDiscountOff(
        resolveCartItemDiscountPercent(item),
        'off',
    );

    const imageUri =
        resolveImageUri(item?.image) || resolveCartItemImage(item);

    const rxRequired = isPrescriptionRequired(item);
    const isPrescribed = type === 'prescribed';
    const stockQty = getCartInventoryQty(item);
    const isOutOfStock =
        Boolean(item?._isOutOfStock) || (stockQty != null && stockQty <= 0);
    const increaseBlocked =
        !isOutOfStock && stockQty != null && qty >= stockQty;
    const overStockNote =
        !isOutOfStock &&
            stockQty != null &&
            stockQty > 0 &&
            qty > stockQty
            ? `Only ${Math.floor(stockQty)} in stock. Decrease quantity.`
            : '';
    const lowStockNote =
        !isOutOfStock &&
            stockQty != null &&
            stockQty > 0 &&
            stockQty <= LOW_STOCK_THRESHOLD
            ? stockQty === 1
                ? 'Hurry! Only 1 item left in stock.'
                : `Only ${stockQty} items left.`
            : '';

    // Prescribed: qty −/remove hit cart API; + blocked in handler when Rx required
    const showPrescribedControls = isPrescribed && !isOutOfStock;
    const showNormalControls = !isPrescribed;
    const showOutOfStockControls = isOutOfStock;
    const rxLabel = String(item?.rx_label || '').trim();
    const rxStatusLabel = String(item?.rx_status_label || '').trim();
    const doctorLabel = String(item?.doctorName || '').trim();

    return (
        <View style={styles.card}>
            <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                    if (isOutOfStock) return;
                    toggleItemSelection(item.id);
                }}
                style={[
                    styles.checkbox,
                    isSelected && styles.checkboxActive,
                    isOutOfStock && styles.checkboxDisabled,
                ]}
            >
                {isSelected && !isOutOfStock && (
                    <TablerIcon name="check" size={12} color="#FFF" />
                )}
            </TouchableOpacity>

            <Pressable
                style={({ pressed }) => [
                    styles.cardMain,
                    pressed && styles.cardPressed,
                ]}
                onPress={() =>
                    navigateToProductDetails(
                        navigation,
                        item?.variant_id ??
                            item?.variant?.variant_id ??
                            item?.variant?.id ??
                            item?.product_variant_id,
                    )
                }
            >
                <View style={styles.imageWrap}>
                    {imageUri ? (
                        <Image source={{ uri: imageUri }} style={styles.image} />
                    ) : (
                        <View style={styles.imagePlaceholder}>
                            <TablerIcon name="package" size={28} color="#CBD5E1" />
                        </View>
                    )}
                    {isOutOfStock ? (
                        <View style={styles.outOfStockBadge}>
                            <Text style={styles.outOfStockBadgeText}>Out of stock</Text>
                        </View>
                    ) : null}
                </View>

                <View style={styles.info}>
                    <Text numberOfLines={2} style={styles.name}>
                        {item.name}
                    </Text>

                    <View style={styles.metaCol}>
                        {overStockNote ? (
                            <Text numberOfLines={2} style={styles.overStockHint}>
                                {overStockNote}
                            </Text>
                        ) : (
                            <>
                                {(!!item.brand_name || !!item.size) && (
                                    <View style={styles.metaRow}>
                                        {!!item.brand_name && (
                                            <Text
                                                numberOfLines={1}
                                                style={styles.brand}
                                            >
                                                {item.brand_name}
                                            </Text>
                                        )}
                                        {!!item.size && (
                                            <Text style={styles.size}>
                                                ({item.size})
                                            </Text>
                                        )}
                                    </View>
                                )}
                                {!!lowStockNote && (
                                    <Text
                                        numberOfLines={1}
                                        style={styles.stockNote}
                                    >
                                        {lowStockNote}
                                    </Text>
                                )}
                            </>
                        )}
                    </View>

                    <View style={styles.priceRow}>
                        <RupeeAmount
                            value={sellingLineTotal}
                            style={styles.sellingPrice}
                        />
                        {displayQty > 1 ? (
                            <Text
                                style={styles.lineTotal}
                                numberOfLines={1}
                                allowFontScaling={false}
                            >
                                {`${formatRupee(Math.round(unitSelling))} × ${displayQty}`}
                            </Text>
                        ) : null}
                        {showMrp ? (
                            <RupeeAmount
                                value={mrpLineTotal}
                                style={styles.mrpStrike}
                            />
                        ) : null}
                        {discountLabel ? (
                            <Text style={styles.discountBadge}>{discountLabel}</Text>
                        ) : null}
                    </View>

                    {isPrescribed ? (
                        <View style={styles.rxMetaBlock}>
                            <View
                                style={[
                                    styles.prescribedPill,
                                    item?.rx_status_bg
                                        ? { backgroundColor: item.rx_status_bg }
                                        : null,
                                ]}
                            >
                                <TablerIcon
                                    name={
                                        item?.prescription_source === 'upload'
                                            ? 'upload'
                                            : 'stethoscope'
                                    }
                                    size={12}
                                    color={item?.rx_status_color || '#047857'}
                                />
                                <Text
                                    // numberOfLines={1}
                                    style={[
                                        styles.prescribedText,
                                        item?.rx_status_color
                                            ? { color: item.rx_status_color }
                                            : null,
                                    ]}
                                >
                                    {[
                                        rxLabel ||
                                            (item?.prescription_source === 'upload'
                                                ? 'Uploaded prescription'
                                                : 'Doctor prescribed'),
                                        doctorLabel || null,
                                        rxStatusLabel || null,
                                    ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                </Text>
                            </View>
                            {/* {!rxRequired ? (
                                <Text style={styles.prescribedHint} numberOfLines={2}>
                                    Doctor qty {Number(item?.doctor_qty) || qty}
                                </Text>
                            ) : null} */}
                        </View>
                    ) : null}
                </View>
            </Pressable>

            <View
                style={styles.qtyWrap}
                onStartShouldSetResponder={() => true}
            >
                {showOutOfStockControls ? (
                    <View style={styles.outOfStockBox}>
                        <Text style={styles.outOfStockText}>Out of stock</Text>
                    </View>
                ) : null}

                {showPrescribedControls ? (
                    <BlinkitAddButton
                        quantity={displayQty}
                        compact
                        minQuantity={0}
                        maxQuantity={stockQty}
                        onAdd={() => updateQuantity(String(item.id), 'plus')}
                        onIncrement={() =>
                            updateQuantity(String(item.id), 'plus')
                        }
                        onDecrement={() =>
                            updateQuantity(String(item.id), 'minus')
                        }
                    />
                ) : null}

                {showNormalControls && !isOutOfStock ? (
                    <BlinkitAddButton
                        quantity={qty}
                        compact
                        maxQuantity={stockQty}
                        onAdd={() => updateQuantity(String(item.id), 'plus')}
                        onIncrement={() =>
                            updateQuantity(String(item.id), 'plus')
                        }
                        onDecrement={() =>
                            updateQuantity(String(item.id), 'minus')
                        }
                    />
                ) : null}

                {/* Remove → cart update API (qty 0) for prescribed + My Cart */}
                {/* {(showNormalControls || isPrescribed) ? (
                    <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() =>
                            updateQuantity(String(item.id), 'remove')
                        }
                        style={styles.removeBtn}
                    >
                        <TablerIcon name="trash" size={14} color="#B91C1C" />
                        <Text style={styles.removeBtnText}>Remove</Text>
                    </TouchableOpacity>
                ) : null} */}
            </View>
        </View>
    );
};

export default memo(MyProductCard);

const styles = StyleSheet.create({
    card: {
        ...CARD_SURFACE,
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 12,
        padding: 8,
        marginBottom: 8,
        gap: 10,
    },
    cardMain: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        minWidth: 0,
        gap: 10,
    },
    cardPressed: {
        opacity: 0.96,
    },
    checkbox: {
        width: 22,
        height: 22,
        borderRadius: 7,
        borderWidth: 1.5,
        borderColor: '#CAD5D1',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#FFF',
    },
    checkboxActive: {
        backgroundColor: '#0D614E',
        borderColor: '#0D614E',
    },
    checkboxDisabled: {
        opacity: 0.5,
        borderColor: '#E5E7EB',
        backgroundColor: '#F8FAFC',
    },
    imageWrap: {
        width: 64,
        height: 64,
        borderRadius: 12,
        overflow: 'hidden',
        backgroundColor: '#F8FAFC',
    },
    image: {
        width: '100%',
        height: '100%',
    },
    imagePlaceholder: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    info: {
        flex: 1,
        minWidth: 0,
        gap: 2,
    },
    name: {
        fontSize: 13,
        color: '#0F172A',
        fontFamily: Fonts.PoppinsSemiBold,
        lineHeight: 17,
    },
    metaCol: {
        gap: 2,
    },
    metaRow: {
        minHeight: 16,
        flexDirection: 'row',
        justifyContent: 'flex-start',
        alignItems: 'center',
        gap: 5,
        flexWrap: 'nowrap',
        minWidth: 0,
    },
    brand: {
        flexShrink: 1,
        minWidth: 0,
        fontSize: 12,
        color: '#64748B',
        fontFamily: Fonts.PoppinsMedium,
    },
    size: {
        fontSize: 11,
        color: '#94A3B8',
        fontFamily: Fonts.PoppinsRegular,
    },
    priceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 6,
        minHeight: 20,
    },
    sellingPrice: {
        fontSize: 15,
        lineHeight: 20,
        height: 20,
        color: '#0D614E',
        fontFamily: Fonts.PoppinsSemiBold,
        includeFontPadding: false,
        textAlignVertical: 'center',
    },
    mrpStrike: {
        fontSize: 12,
        lineHeight: 16,
        height: 16,
        color: '#94A3B8',
        textDecorationLine: 'line-through',
        fontFamily: Fonts.PoppinsMedium,
        includeFontPadding: false,
        textAlignVertical: 'center',
    },
    discountBadge: {
        fontSize: 10,
        lineHeight: 14,
        color: '#C2410C',
        fontFamily: Fonts.PoppinsSemiBold,
        backgroundColor: '#FFF7ED',
        overflow: 'hidden',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
    },
    lineTotal: {
        fontSize: 12,
        color: '#334155',
        fontFamily: Fonts.PoppinsSemiBold,
    },
    mrpLineHint: {
        fontSize: 10,
        color: '#94A3B8',
        fontFamily: Fonts.PoppinsRegular,
    },
    rxMetaBlock: {
        marginTop: 4,
        gap: 2,
        maxWidth: '100%',
    },
    prescribedPill: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
        backgroundColor: '#ECFDF5',
        maxWidth: '100%',
    },
    prescribedText: {
        flexShrink: 1,
        fontSize: 10,
        color: '#047857',
        fontFamily: Fonts.PoppinsMedium,
    },
    overStockHint: {
        marginTop: 4,
        fontSize: 11,
        lineHeight: 15,
        color: '#B45309',
        fontFamily: Fonts.PoppinsMedium,
    },
    prescribedHint: {
        marginTop: 4,
        fontFamily: Fonts.PoppinsMedium,
        color: '#64748B',
    },
    qtyWrap: {
        alignItems: 'center',
        gap: 6,
    },
    prescribedQtyBox: {
        minWidth: 52,
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 6,
        borderRadius: 10,
        backgroundColor: '#F1F5F9',
    },
    prescribedQtyValue: {
        fontSize: 14,
        color: '#0F172A',
        fontFamily: Fonts.PoppinsSemiBold,
    },
    prescribedQtyLabel: {
        fontSize: 9,
        color: '#64748B',
        fontFamily: Fonts.PoppinsMedium,
    },
    removeBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        marginTop: 2,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#FECACA',
        backgroundColor: '#FEF2F2',
        minWidth: 84,
    },
    removeBtnText: {
        fontSize: 11,
        color: '#B91C1C',
        fontFamily: Fonts.PoppinsSemiBold,
    },
    stockNote: {
        fontSize: 11,
        lineHeight: 14,
        color: '#B91C1C',
        fontFamily: Fonts.PoppinsMedium,
    },
    outOfStockBox: {
        backgroundColor: '#FEF3F2',
        borderRadius: 8,
        paddingHorizontal: 8,
        paddingVertical: 6,
        alignItems: 'center',
        justifyContent: 'center',
    },
    outOfStockText: {
        color: '#B91C1C',
        fontFamily: Fonts.PoppinsMedium,
        fontSize: 12,
    },
    outOfStockBadge: {
        position: 'absolute',
        top: 6,
        right: 6,
        backgroundColor: 'rgba(249, 115, 22, 0.95)',
        paddingHorizontal: 6,
        paddingVertical: 4,
        borderRadius: 6,
    },
    outOfStockBadgeText: {
        color: '#fff',
        fontSize: 11,
        fontFamily: Fonts.PoppinsSemiBold,
    },
});
