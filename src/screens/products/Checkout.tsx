import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    View,
    Text,
    ScrollView,
    StyleSheet,
    TouchableOpacity,
    Image,
    StatusBar,
    ActivityIndicator,
    BackHandler,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import AppHeader from '../../components/AppHeader';
import { Fonts } from '../../common/Fonts';
import { Colors } from '../../common/Colors';
import { useCustomerProfile } from '../../hooks/useCustomerProfile';
import { usePlaceOrder } from '../../hooks/UsePlaceOrder';
import { getOrderFeeQuote } from '../../services/OrderService';
import { useProductOnlinePayment } from '../../hooks/useProductOnlinePayment';
import TablerIcon from '../../components/TablerIcon';
import { showSuccessToast } from '../../config/Key';
import { resolveImageUri, resolveProductImageUri } from '../../utils/imageUtils';
import { resolveCartItemImage } from '../../common/DataInterface';
import { isOrderVerifySuccessful } from '../../utils/orderPayload';
import { cartItemsLeftOutForStock, formatOrderStockError } from '../../utils/productStockUtils';
import {
    isCodAvailableForItems,
    resolvePayOnDelivery,
} from '../../utils/payOnDeliveryUtils';
import { formatRupee, RupeeAmount } from '../../utils/currencyUtils';
import CouponApplyCard from '../../components/CouponApplyCard';
import {
    feeRateLabel,
    calculateOrderFees,
    parseFeeQuoteConfig,
    type FeeQuoteConfig,
} from '../../utils/feeQuote';
import { useCheckoutCoupons } from '../../hooks/useCheckoutCoupons';
import { logMetaInitiateCheckout } from '../../utils/metaEvents';
import { ADDRESS_UPDATED, AddressEvents } from '../../common/Utils';
import {
    resolveDefaultGateway,
    type PaymentGateway,
} from '../../config/paymentGateways';
import PaymentGatewaySelector from '../../components/payment/PaymentGatewaySelector';
import { usePaymentGateways } from '../../hooks/usePaymentGateways';
import {
    BUTTON,
    RADIUS,
    SPACING,
    TYPO,
    getScreenPaddingH,
    moderateScale,
} from '../../constants/responsive';

type PaymentMethod = 'cod' | 'online';

const SummaryRow = ({
    label,
    value,
    emphasize,
    success,
}: {
    label: string;
    value: string;
    emphasize?: boolean;
    success?: boolean;
}) => (
    <View style={styles.summaryRow}>
        <Text
            style={[
                styles.summaryLabel,
                emphasize && styles.summaryLabelStrong,
                success && styles.summarySuccess,
            ]}
            numberOfLines={2}
        >
            {label}
        </Text>
        <Text
            style={[
                styles.summaryValue,
                emphasize && styles.summaryValueStrong,
                success && styles.summarySuccess,
            ]}
            numberOfLines={1}
        >
            {value}
        </Text>
    </View>
);

const Checkout: React.FC = (props: any) => {
    const { selectedProducts = [] } = props.route.params ?? {};
    const insets = useSafeAreaInsets();
    const footerBottomPad = Math.max(insets.bottom, 8);

    const [deliveryMethod] = useState('standard');
    const [billExpanded, setBillExpanded] = useState(false);

    const codAvailable = useMemo(
        () => isCodAvailableForItems(selectedProducts),
        [selectedProducts],
    );

    const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>(
        isCodAvailableForItems(selectedProducts) ? 'cod' : 'online',
    );

    useEffect(() => {
        if (!codAvailable && selectedMethod === 'cod') {
            setSelectedMethod('online');
        }
    }, [codAvailable, selectedMethod]);

    // Soft focus refresh (throttled) — avoid force-fetch lag on every return
    const { customerData, refreshCustomer } = useCustomerProfile({
        refreshOnFocus: true,
    });
    const { isPlacing, orderError, placeOrder } = usePlaceOrder();
    const { isPaying, isVerifyingPayment, payOnline } = useProductOnlinePayment();

    useFocusEffect(
        useCallback(() => {
            if (!isVerifyingPayment) return undefined;
            const sub = BackHandler.addEventListener(
                'hardwareBackPress',
                () => true,
            );
            return () => sub.remove();
        }, [isVerifyingPayment]),
    );

    const {
        gateways: gatewayOptions,
        activeGateways: enabledGateways,
        defaultGateway,
    } = usePaymentGateways();
    const [gateway, setGateway] = useState<PaymentGateway>(defaultGateway);
    useEffect(() => {
        if (!enabledGateways.includes(gateway)) {
            setGateway(resolveDefaultGateway(customerData, enabledGateways));
        }
    }, [enabledGateways, gateway, customerData]);

    // Address chosen by user tap on Manage Address (not AsyncStorage / GPS local)
    const routeSelectedAddress = props.route?.params?.selectedAddress ?? null;
    const [selectedAddress, setSelectedAddress] = useState<any>(
        routeSelectedAddress,
    );

    useEffect(() => {
        if (routeSelectedAddress?.id) {
            setSelectedAddress(routeSelectedAddress);
        }
    }, [routeSelectedAddress]);

    useEffect(() => {
        const sub = AddressEvents.addListener(ADDRESS_UPDATED, (payload: any) => {
            if (payload?.id) {
                setSelectedAddress(payload);
            }
            // Soft refresh is enough — list already updated via event payload
            refreshCustomer(false);
        });
        return () => sub.remove();
    }, [refreshCustomer]);

    const defaultFromProfile =
        customerData?.addresses?.find((item: any) => item?.is_default) || null;

    // Prefer the address the user just tapped; fall back to API default
    const defaultAddress = selectedAddress?.id
        ? selectedAddress
        : defaultFromProfile;

    useEffect(() => {
        if (!selectedAddress?.id && defaultFromProfile?.id) {
            setSelectedAddress(defaultFromProfile);
        }
    }, [defaultFromProfile, selectedAddress?.id]);

    const [excludedIds, setExcludedIds] = useState<string[]>([]);

    const cartItems = useMemo(
        () =>
            selectedProducts
                .filter((item: any) => {
                    const lineId = String(item.cart_item_id || item.id || '').trim();
                    if (lineId && excludedIds.includes(lineId)) return false;
                    // Doctor-prescribed lines stay in checkout when they are in stock.
                    if (String(item?.source || '') === 'prescribed') return true;
                    if (item?._isOutOfStock) return false;
                    const stock = item?.available_quantity;
                    const lineQty = Math.max(0, Number(item?.quantity) || 0);
                    if (
                        stock != null &&
                        stock !== '' &&
                        Number(stock) <= 0 &&
                        !(lineQty > 0 && Number(stock) >= lineQty)
                    ) {
                        return false;
                    }
                    return true;
                })
                .map((item: any) => {
                    const lineId = String(
                        item.cart_item_id || item.id || '',
                    ).trim();
                    return {
                        id: lineId,
                        cart_item_id: lineId,
                        variant_id: item.variant_id,
                        quantity: item.quantity,
                        price: item.price,
                        name: item.name,
                        product_name:
                            item.product_name ||
                            item.variant?.product_name ||
                            item.variant?.product?.name,
                        title: item.variant?.title || item.title,
                        variant_title: item.variant?.variant_title,
                        image:
                            resolveImageUri(item.image) ||
                            resolveCartItemImage(item) ||
                            resolveProductImageUri(item),
                        discount: item.discount ?? 0,
                        source: item.source,
                        gift_wrap: Boolean(item.gift_wrap),
                        pay_on_delivery: resolvePayOnDelivery(item),
                    };
                }),
        [selectedProducts, excludedIds],
    );

    const dropUnavailableItems = useCallback(
        (response: any, ids: any[], quiet = false) => {
            const rejected = cartItemsLeftOutForStock(response, ids);
            if (!rejected.length) return false;
            setExcludedIds(prev => [...new Set([...prev, ...rejected])]);
            if (!quiet) {
                showSuccessToast('Out of stock', 'error');
            }
            return true;
        },
        [],
    );

    const [feeConfig, setFeeConfig] = useState<FeeQuoteConfig | null>(null);
    const [feeQuoteLoading, setFeeQuoteLoading] = useState(false);
    const [feeQuoteError, setFeeQuoteError] = useState<string | null>(null);



    const subtotal = useMemo(
        () =>
            cartItems.reduce(
                (sum: number, item: any) =>
                    sum + Number(item.price) * Number(item.quantity),
                0,
            ),
        [cartItems],
    );

    const cartItemIds = useMemo(
        () =>
            cartItems
                .map((item: any) =>
                    String(item.cart_item_id || item.id || '').trim(),
                )
                .filter(Boolean),
        [cartItems],
    );
    const cartItemIdsKey = cartItemIds.join(',');

    const {
        coupons,
        eligibleCoupons,
        loading: couponsLoading,
        applied: appliedCoupon,
        error: couponError,
        discount: couponDiscount,
        applyCode,
        remove: removeCoupon,
    } = useCheckoutCoupons('product', subtotal, cartItemIds);

    const feeQuoteReqId = useRef(0);
    const feeConfigRef = useRef<FeeQuoteConfig | null>(null);
    feeConfigRef.current = feeConfig;
    const feeQuoteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const parseQuoteResponse = useCallback(
        (response: any, couponCode?: string | null) => {
            const quoteData = response?.data ?? response;
            const parsed =
                parseFeeQuoteConfig(quoteData, subtotal, {
                    ignoreConsultationFee: true,
                }) ??
                parseFeeQuoteConfig(response, subtotal, {
                    ignoreConsultationFee: true,
                });
            if (!parsed) return null;
            parsed.quotedCouponCode = String(couponCode || '').trim();
            return parsed;
        },
        [subtotal],
    );

    const fetchOrderFees = useCallback(async () => {
        if (!cartItemIds.length) {
            setFeeConfig(null);
            setFeeQuoteError(null);
            setFeeQuoteLoading(false);
            return;
        }
        const reqId = ++feeQuoteReqId.current;
        const couponCode = String(appliedCoupon?.code || '').trim();
        // Keep previous fees on screen while revalidating — feels instant
        const hadFees = Boolean(feeConfigRef.current);
        if (!hadFees) {
            setFeeQuoteLoading(true);
        }
        setFeeQuoteError(null);
        try {
            let response = await getOrderFeeQuote({
                cart_item_ids: cartItemIds,
                ...(couponCode ? { coupon_code: couponCode } : {}),
            });
            if (reqId !== feeQuoteReqId.current) return;

            if (dropUnavailableItems(response, cartItems)) {
                setFeeQuoteLoading(false);
                return;
            }

            let parsed =
                response?.success === false
                    ? null
                    : parseQuoteResponse(response, couponCode);

            // Coupon / product mismatch — fall back to base quote without coupon
            if (!parsed && couponCode) {
                const baseResponse = await getOrderFeeQuote({
                    cart_item_ids: cartItemIds,
                });
                if (reqId !== feeQuoteReqId.current) return;
                if (dropUnavailableItems(baseResponse, cartItems)) {
                    return;
                }
                if (baseResponse?.success !== false) {
                    parsed = parseQuoteResponse(baseResponse, null);
                    response = baseResponse;
                }
            }

            if (parsed) {
                setFeeConfig(parsed);
                setFeeQuoteError(null);
            } else if (!feeConfigRef.current) {
                setFeeConfig(null);
                setFeeQuoteError(
                    'We couldn’t load your bill. Please try again.',
                );
            }
        } catch (error: any) {
            if (reqId !== feeQuoteReqId.current) return;
            if (!feeConfigRef.current) {
                setFeeConfig(null);
                setFeeQuoteError(
                    'We couldn’t load your bill. Please try again.',
                );
            }
        } finally {
            if (reqId === feeQuoteReqId.current) {
                setFeeQuoteLoading(false);
            }
        }
    }, [cartItemIdsKey, cartItemIds, cartItems, appliedCoupon?.code, parseQuoteResponse, dropUnavailableItems]);

    // Debounce coupon-driven fee refetches; fetch immediately on first cart load
    useEffect(() => {
        if (feeQuoteTimerRef.current) {
            clearTimeout(feeQuoteTimerRef.current);
            feeQuoteTimerRef.current = null;
        }
        const delay = feeConfigRef.current ? 280 : 0;
        feeQuoteTimerRef.current = setTimeout(() => {
            fetchOrderFees();
        }, delay);
        return () => {
            if (feeQuoteTimerRef.current) {
                clearTimeout(feeQuoteTimerRef.current);
            }
        };
    }, [fetchOrderFees]);

    const checkoutFeeQuote = useMemo((): FeeQuoteConfig | null => {
        if (!feeConfig) return null;
        const summaryGst = feeConfig.summaryProductGst;
        return {
            ...feeConfig,
            // Match cart/website: charge GST only when the fee-quote summary
            // sends a product GST amount. Do not invent it from a config %.
            gstPresent: summaryGst != null ? summaryGst > 0 : false,
            gst:
                summaryGst != null && summaryGst > 0
                    ? { flat: summaryGst, percent: 0 }
                    : { flat: 0, percent: 0 },
        };
    }, [feeConfig]);

    const feeBreakdown = useMemo(
        () =>
            calculateOrderFees({
                quote: checkoutFeeQuote,
                fallbackSubtotal: subtotal,
                localDiscount: couponDiscount,
                includeCod: selectedMethod === 'cod',
                couponCode: appliedCoupon?.code,
            }),
        [checkoutFeeQuote, subtotal, couponDiscount, selectedMethod, appliedCoupon?.code],
    );

    const shippingFee = feeBreakdown.shipping;
    const codFee = feeBreakdown.cod;
    const total = feeBreakdown.total;
    const onlineOrderIsFree = selectedMethod !== 'cod' && Number(total) <= 0;
    const isFreeShip = shippingFee === 0;
    const isLoading = isPlacing || isPaying || isVerifyingPayment;
    // Allow place when we have fees (or quote failed → local fallback). Don't block
    // Pay while a background fee revalidation is in flight.
    const feesReady =
        Boolean(feeConfig) || (!feeQuoteLoading && cartItemIds.length > 0);
    const payDisabled =
        isLoading || (feeQuoteLoading && !feeConfig);

    const itemCount = cartItems.length;
    const checkoutTrackedRef = useRef(false);

    useEffect(() => {
        if (checkoutTrackedRef.current || !cartItems.length) return;
        checkoutTrackedRef.current = true;
        logMetaInitiateCheckout({
            value: Number(total) || Number(subtotal) || 0,
            numItems: cartItems.reduce(
                (sum: number, item: any) => sum + (Number(item.quantity) || 0),
                0,
            ),
            source: 'checkout',
            contentIds: cartItems
                .map((item: any) => String(item.variant_id || '').trim())
                .filter(Boolean)
                .join(','),
        });
    }, [cartItems, subtotal, total]);

    const addressLine = useMemo(() => {
        if (!defaultAddress) return '';
        return [
            defaultAddress?.address_line_1,
            defaultAddress?.address_line_2,
            defaultAddress?.city,
            defaultAddress?.state,
            defaultAddress?.zipcode || defaultAddress?.pincode,
        ]
            .filter(Boolean)
            .join(', ');
    }, [defaultAddress]);

    const addressTypeLabel = useMemo(() => {
        const type = String(defaultAddress?.address_type || 'Home').trim();
        if (!type) return 'Home';
        return type.charAt(0).toUpperCase() + type.slice(1).toLowerCase();
    }, [defaultAddress?.address_type]);

    const isCouponOrderError = (message?: string) => {
        const msg = String(message || '').toLowerCase();
        return (
            msg.includes('coupon') ||
            msg.includes('matching product') ||
            msg.includes('does not apply')
        );
    };

    const handleCOD = async () => {
        if (!codAvailable) {
            showSuccessToast('COD is disabled for this order', 'error');
            return;
        }
        if (!defaultAddress?.id) {
            showSuccessToast('Please select a delivery address', 'error');
            return;
        }

        if (!cartItems.length) {
            showSuccessToast(
                'These items are out of stock. Remove them to continue.',
                'error',
            );
            return;
        }

        const result = await placeOrder(cartItems, {
            delivery_address_id: defaultAddress.id,
            shipping_charges: shippingFee,
            cod_charges: codFee,
            payment_type: 'cod',
            payment_method: 'cash',
            shipping_method: deliveryMethod === 'express' ? 'EXPRESS' : 'STD',
            prepaid_amount: total,
            coupon_code: appliedCoupon?.code,
        });

        if (isOrderVerifySuccessful(result)) {
            props.navigation.replace('OrderConfirmation', {
                orderResult: result?.data?.order ?? result?.data,
                orderedCartItems: cartItems.map((item: any) => ({
                    id: item.cart_item_id || item.id,
                    cart_item_id: item.cart_item_id || item.id,
                    variant_id: String(item.variant_id),
                    quantity: Number(item.quantity),
                    name: item.name,
                    image: item.image,
                    price: item.price,
                    source: item.source,
                })),
            });
            return;
        }

        const rejectedIds = cartItemsLeftOutForStock(result, cartItems);
        if (rejectedIds.length) {
            const kept = cartItems.filter(
                (item: any) =>
                    !rejectedIds.includes(String(item.cart_item_id || item.id || '')),
            );
            dropUnavailableItems(result, cartItems, true);
            // showSuccessToast('Out of stock', 'error');
            if (!kept.length) {
                return;
            }
            const removedValue = cartItems
                .filter((item: any) =>
                    rejectedIds.includes(String(item.cart_item_id || item.id || '')),
                )
                .reduce(
                    (sum: number, item: any) =>
                        sum + Number(item.price || 0) * Number(item.quantity || 0),
                    0,
                );
            const retry = await placeOrder(kept, {
                delivery_address_id: defaultAddress.id,
                shipping_charges: shippingFee,
                cod_charges: codFee,
                payment_type: 'cod',
                payment_method: 'cash',
                shipping_method: deliveryMethod === 'express' ? 'EXPRESS' : 'STD',
                prepaid_amount: Math.max(0, Math.round(Number(total) - removedValue)),
                coupon_code: appliedCoupon?.code,
            });
            if (isOrderVerifySuccessful(retry)) {
                props.navigation.replace('OrderConfirmation', {
                    orderResult: retry?.data?.order ?? retry?.data,
                    orderedCartItems: kept.map((item: any) => ({
                        id: item.cart_item_id || item.id,
                        cart_item_id: item.cart_item_id || item.id,
                        variant_id: String(item.variant_id),
                        quantity: Number(item.quantity),
                        name: item.name,
                        image: item.image,
                        price: item.price,
                        source: item.source,
                    })),
                });
            }
            return;
        }

        const failMsg =
            formatOrderStockError(result?.message) ||
            formatOrderStockError(result?.data?.message) ||
            result?.message ||
            result?.data?.message ||
            orderError ||
            'Order failed';
        if (isCouponOrderError(failMsg) && appliedCoupon) {
            removeCoupon();
            showSuccessToast(
                'This coupon does not apply to items in your cart. Coupon removed — try placing the order again.',
                'error',
            );
            return;
        }

        showSuccessToast(failMsg, 'error');
    };

    const handleOnline = async () => {
        if (!cartItems.length) {
            showSuccessToast(
                'These items are out of stock. Remove them to continue.',
                'error',
            );
            return;
        }

        await payOnline({
            cartItems,
            address: defaultAddress,
            customerInfo: customerData ?? {},
            shippingFee,
            codCharges: 0,
            shippingMethod: deliveryMethod === 'express' ? 'EXPRESS' : 'STD',
            coupon_code: appliedCoupon?.code,
            prepaidAmount: total,
            gateway,
            onCouponRejected: () => {
                removeCoupon();
            },
            onUnavailableItems: response => {
                dropUnavailableItems(response, cartItems, true);
            },
            onSuccess: (orderResult, orderedCartItems) => {
                props.navigation.replace('OrderConfirmation', {
                    orderResult,
                    orderedCartItems: (orderedCartItems || cartItems).map(
                        (item: any) => ({
                            id: item.cart_item_id || item.id,
                            cart_item_id: item.cart_item_id || item.id,
                            variant_id: String(item.variant_id),
                            quantity: Number(item.quantity),
                            name: item.name,
                            image:
                                item.image ||
                                resolveProductImageUri(item) ||
                                '',
                            price: item.price,
                            source: item.source,
                        }),
                    ),
                });
            },
        });
    };

    const handlePlaceOrder = () => {
        // Only block first fee load — background revalidation must not stall COD/Online
        if (feeQuoteLoading && !feeConfig) {
            return;
        }
        if (!cartItems.length) {
            showSuccessToast(
                'These items are out of stock. Remove them to continue.',
                'error',
            );
            return;
        }
        if (!defaultAddress?.id) {
            showSuccessToast(
                'Please add a delivery address before checkout',
                'error',
            );
            return;
        }

        if (selectedMethod === 'cod') {
            if (!codAvailable) {
                showSuccessToast('COD is disabled for this order', 'error');
                return;
            }
            handleCOD();
        } else {
            handleOnline();
        }
    };

    const openProductDetails = (variantId: string) => {
        if (!variantId) return;
        props.navigation.navigate('ProductDetails', { varientID: variantId });
    };

    const openAddress = () => {
        props.navigation.navigate('ManageAdrees', { returnTo: 'Checkout' });
    };

    return (
        <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
            <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

            <AppHeader
                title="Checkout"
                onLeftPress={() => {
                    if (isVerifyingPayment) return;
                    props.navigation.goBack();
                }}
            />

            <ScrollView
                contentContainerStyle={[
                    styles.content,
                    { paddingBottom: 72 + footerBottomPad },
                ]}
                contentInsetAdjustmentBehavior="never"
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
            >
                {/* Deliver to — hero strip */}
                <TouchableOpacity
                    activeOpacity={0.85}
                    style={styles.addressCard}
                    onPress={openAddress}
                >
                    {defaultAddress ? (
                        <>
                            <View
                                style={[
                                    styles.addressIcon,
                                    { backgroundColor: '#ECF8F3' },
                                ]}
                            >
                                <TablerIcon
                                    name="map-pin"
                                    size={15}
                                    color={Colors.primaryColor}
                                />
                            </View>
                            <View style={styles.addressBody}>
                                <View style={styles.addressTop}>
                                    <Text style={styles.deliverTo}>
                                        Deliver to
                                    </Text>
                                    <View style={styles.homePill}>
                                        <Text style={styles.homePillText}>
                                            {addressTypeLabel}
                                        </Text>
                                    </View>
                                </View>
                                <Text style={styles.addressText}>
                                    {addressLine}
                                </Text>
                            </View>
                            <View style={styles.changeWrap}>
                                <Text style={styles.changeText}>Change</Text>
                                <TablerIcon
                                    name="chevron-right"
                                    size={14}
                                    color={Colors.primaryColor}
                                />
                            </View>
                        </>
                    ) : (
                        <>
                            <View
                                style={[
                                    styles.addressIcon,
                                    { backgroundColor: '#FEF3C7' },
                                ]}
                            >
                                <TablerIcon
                                    name="map-pin"
                                    size={15}
                                    color="#B45309"
                                />
                            </View>
                            <View style={styles.addressBody}>
                                <Text style={styles.emptyTitle}>
                                    Add delivery address
                                </Text>
                                <Text style={styles.emptySub}>
                                    Required to place your order
                                </Text>
                            </View>
                            <View style={styles.addPill}>
                                <Text style={styles.addPillText}>Add</Text>
                            </View>
                        </>
                    )}
                </TouchableOpacity>

                {/* Items — list rows */}
                <View style={styles.card}>
                    <View style={[styles.cardHeader, styles.cardHeaderTight]}>
                        <Text style={styles.cardTitle}>
                            {itemCount}{' '}
                            {itemCount === 1 ? 'item' : 'items'} in order
                        </Text>
                    </View>

                    {cartItems.map((item: any) => (
                        <TouchableOpacity
                            key={item.id ?? item.variant_id}
                            style={styles.itemRow}
                            activeOpacity={0.85}
                            onPress={() =>
                                openProductDetails(String(item.variant_id))
                            }
                        >
                            {item.image ? (
                                <Image
                                    source={{ uri: item.image }}
                                    style={styles.itemImage}
                                    resizeMode="cover"
                                />
                            ) : (
                                <View style={styles.itemImagePlaceholder}>
                                    <TablerIcon
                                        name="package"
                                        size={18}
                                        color="#94A3B8"
                                    />
                                </View>
                            )}
                            <View style={styles.itemInfo}>
                                <Text style={styles.itemName} numberOfLines={2}>
                                    {item.name}
                                </Text>
                                <Text style={styles.itemQty}>
                                    Qty {item.quantity}
                                </Text>
                            </View>
                            <View style={styles.itemPriceWrap}>
                                <RupeeAmount
                                    value={Math.round(
                                        Number(item.price) *
                                        Number(item.quantity),
                                    )}
                                    style={styles.itemPrice}
                                    iconSize={12}
                                />
                            </View>
                        </TouchableOpacity>
                    ))}
                </View>

                {/* Pay + gateway + coupon — one card */}
                <View style={styles.card}>
                    <Text style={[styles.cardTitle, { marginBottom: 8 }]}>
                        Payment
                    </Text>

                    <View style={styles.payRow}>
                        <TouchableOpacity
                            style={[
                                styles.payChip,
                                selectedMethod === 'online' &&
                                styles.payChipActive,
                            ]}
                            onPress={() => setSelectedMethod('online')}
                            activeOpacity={0.85}
                        >
                            <TablerIcon
                                name="credit-card"
                                size={15}
                                color={
                                    selectedMethod === 'online'
                                        ? Colors.primaryColor
                                        : '#64748B'
                                }
                            />
                            <Text
                                style={[
                                    styles.payChipTitle,
                                    selectedMethod === 'online' &&
                                    styles.payChipTitleActive,
                                ]}
                            >
                                Online
                            </Text>
                            {selectedMethod === 'online' ? (
                                <View style={styles.checkDot}>
                                    <TablerIcon
                                        name="check"
                                        size={10}
                                        color="#FFF"
                                    />
                                </View>
                            ) : null}
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[
                                styles.payChip,
                                selectedMethod === 'cod' && styles.payChipActive,
                                !codAvailable && styles.payChipDisabled,
                            ]}
                            onPress={() => {
                                if (!codAvailable) return;
                                setSelectedMethod('cod');
                            }}
                            disabled={!codAvailable}
                            activeOpacity={codAvailable ? 0.85 : 1}
                        >
                            <TablerIcon
                                name="cash"
                                size={15}
                                color={
                                    !codAvailable
                                        ? '#94A3B8'
                                        : selectedMethod === 'cod'
                                            ? Colors.primaryColor
                                            : '#64748B'
                                }
                            />
                            <Text
                                style={[
                                    styles.payChipTitle,
                                    selectedMethod === 'cod' &&
                                    styles.payChipTitleActive,
                                    !codAvailable && styles.payChipMuted,
                                ]}
                            >
                                COD
                            </Text>
                            {selectedMethod === 'cod' && codAvailable ? (
                                <View style={styles.checkDot}>
                                    <TablerIcon
                                        name="check"
                                        size={10}
                                        color="#FFF"
                                    />
                                </View>
                            ) : null}
                        </TouchableOpacity>
                    </View>

                    {!codAvailable ? (
                        <View style={styles.codNote}>
                            <Text style={styles.codNoteText}>
                                Cash on delivery isn't available for this order.
                                Pay online with UPI, card or wallet.
                            </Text>
                        </View>
                    ) : null}

                    {selectedMethod === 'online' &&
                        !onlineOrderIsFree &&
                        gatewayOptions.length > 0 ? (
                        <View style={styles.gatewayWrap}>
                            <Text style={styles.sectionLabel}>Pay using</Text>
                            <PaymentGatewaySelector
                                options={gatewayOptions}
                                selected={gateway}
                                onSelect={setGateway}
                                disabled={isPaying || isPlacing}
                                compact
                            />
                        </View>
                    ) : null}

                    <View style={styles.sectionDivider} />

                    <CouponApplyCard
                        coupons={coupons}
                        eligibleCoupons={eligibleCoupons}
                        cartAmount={subtotal}
                        loading={couponsLoading}
                        applied={appliedCoupon}
                        discount={feeBreakdown.discount || couponDiscount}
                        payable={total}
                        error={couponError}
                        checkoutScope="product"
                        cartItemIds={cartItemIds}
                        embedded
                        onApply={applyCode}
                        onRemove={removeCoupon}
                    />
                </View>

                {/* Bill summary */}
                <View style={styles.card}>
                    <TouchableOpacity
                        style={[styles.cardHeader, styles.cardHeaderTight]}
                        activeOpacity={0.8}
                        onPress={() => setBillExpanded(v => !v)}
                    >
                        <Text style={styles.cardTitle}>Bill Details</Text>
                        <View style={styles.billHeaderRight}>
                            {feesReady ? (
                                <RupeeAmount
                                    value={total}
                                    decimals={Number(total) === 0 ? 0 : 2}
                                    style={styles.billPeekTotal}
                                    iconSize={12}
                                    iconColor={Colors.primaryColor}
                                />
                            ) : null}
                            <TablerIcon
                                name={billExpanded ? 'chevron-up' : 'chevron-down'}
                                size={16}
                                color="#94A3B8"
                            />
                        </View>
                    </TouchableOpacity>

                    {feeQuoteLoading && !feesReady ? (
                        <View style={styles.feeLoadingRow}>
                            <ActivityIndicator
                                size="small"
                                color={Colors.primaryColor}
                            />
                            <Text style={styles.feeLoadingText}>
                                Preparing your bill
                            </Text>
                        </View>
                    ) : feeQuoteError && !feesReady ? (
                        <TouchableOpacity
                            onPress={fetchOrderFees}
                            activeOpacity={0.75}
                        >
                            <Text style={styles.feeQuoteError}>
                                {feeQuoteError}
                                {'\n'}
                                <Text style={styles.feeQuoteRetry}>Tap to retry</Text>
                            </Text>
                        </TouchableOpacity>
                    ) : feeQuoteLoading && feesReady ? (
                        <View style={styles.feeLoadingRow}>
                            <ActivityIndicator
                                size="small"
                                color={Colors.primaryColor}
                            />
                            <Text style={styles.feeLoadingText}>
                                Updating your bill
                            </Text>
                        </View>
                    ) : null}

                    {feesReady ? (
                        <SummaryRow
                            label={
                                feeBreakdown.freeDelivery
                                    ? `Delivery · free above ${formatRupee(
                                        feeBreakdown.freeDeliveryMinimum,
                                    )}`
                                    : 'Delivery'
                            }
                            value={
                                isFreeShip
                                    ? 'FREE'
                                    : formatRupee(shippingFee, {
                                        decimals: 2,
                                    })
                            }
                            success={isFreeShip}
                        />
                    ) : null}

                    {billExpanded && feesReady ? (
                        <>
                            <SummaryRow
                                label="Item total"
                                value={formatRupee(feeBreakdown.baseAmount, {
                                    decimals: 2,
                                })}
                            />
                            {feeBreakdown.discount > 0 ||
                                feeBreakdown.itemsAfterDiscount !==
                                feeBreakdown.baseAmount ? (
                                <SummaryRow
                                    label="Subtotal"
                                    value={formatRupee(
                                        feeBreakdown.itemsAfterDiscount,
                                        { decimals: 2 },
                                    )}
                                />
                            ) : null}

                            {selectedMethod === 'cod' ? (
                                <SummaryRow
                                    label="COD charges"
                                    value={formatRupee(codFee, { decimals: 2 })}
                                />
                            ) : null}

                            {feeBreakdown.platformFee > 0 ? (
                                <SummaryRow
                                    label={feeRateLabel(
                                        'Platform fee',
                                        feeBreakdown.platformRate,
                                    )}
                                    value={formatRupee(
                                        feeBreakdown.platformFee,
                                        { decimals: 2 },
                                    )}
                                />
                            ) : null}
                            {feeBreakdown.gstPresent && feeBreakdown.gst > 0 ? (
                                <SummaryRow
                                    label={feeRateLabel(
                                        'GST',
                                        feeBreakdown.gstRate,
                                    )}
                                    value={formatRupee(feeBreakdown.gst, {
                                        decimals: 2,
                                    })}
                                />
                            ) : null}
                            <View style={styles.billDivider} />
                        </>
                    ) : null}

                    {feesReady && feeBreakdown.discount > 0 ? (
                        <SummaryRow
                            label={
                                appliedCoupon?.code
                                    ? `Coupon (${appliedCoupon.code})`
                                    : 'Coupon discount'
                            }
                            value={`− ${formatRupee(feeBreakdown.discount, {
                                decimals: 2,
                            })}`}
                            success
                        />
                    ) : null}

                    <View
                        style={[
                            styles.totalStrip,
                            !feesReady && styles.totalStripMuted,
                        ]}
                    >
                        <LinearGradient
                            colors={['#ECFDF5', '#D1FAE5']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={StyleSheet.absoluteFillObject}
                            pointerEvents="none"
                        />
                        <Text style={styles.totalStripLabel}>Grand total</Text>
                        <View style={styles.amountCol}>
                            {feesReady ? (
                                <RupeeAmount
                                    value={total}
                                    decimals={Number(total) === 0 ? 0 : 2}
                                    style={styles.totalStripValue}
                                    iconSize={14}
                                    iconColor={Colors.primaryColor}
                                />
                            ) : (
                                <Text style={styles.totalStripPending}>—</Text>
                            )}
                        </View>
                    </View>
                </View>

                <View style={styles.trustLine}>
                    <TablerIcon
                        name="shield"
                        size={13}
                        color={Colors.primaryColor}
                    />
                    <Text style={styles.trustLineText}>
                        Secure checkout · Delivered in 24 hrs · Genuine Ayurveda
                    </Text>
                </View>

                {!!orderError ? (
                    <View style={styles.errorBox}>
                        <TablerIcon
                            name="alert-circle"
                            size={16}
                            color="#B91C1C"
                        />
                        <Text style={styles.errorText}>{orderError}</Text>
                    </View>
                ) : null}
            </ScrollView>

            {/* Sticky CTA */}
            <View
                style={[styles.stickyBar, { paddingBottom: footerBottomPad }]}
            >
                <View style={styles.stickyRow}>
                    <View style={styles.stickyPriceBox}>
                        {feesReady ? (
                            <RupeeAmount
                                value={total}
                                decimals={Number(total) === 0 ? 0 : 2}
                                style={styles.stickyPrice}
                                iconSize={16}
                                iconColor={Colors.primaryColor}
                            />
                        ) : (
                            <Text style={[styles.stickyPrice, styles.stickyPriceMuted]}>
                                —
                            </Text>
                        )}
                        <Text style={styles.stickyHint} numberOfLines={1}>
                            {payDisabled
                                ? feeQuoteLoading
                                    ? 'Preparing your total…'
                                    : feeQuoteError
                                        ? 'Bill unavailable'
                                        : selectedMethod === 'cod'
                                            ? 'Pay on delivery'
                                            : 'Pay now'
                                : selectedMethod === 'cod'
                                    ? 'Pay on delivery'
                                    : onlineOrderIsFree
                                        ? 'Place order'
                                        : 'Pay now'}
                            {' · '}
                            {itemCount} {itemCount === 1 ? 'item' : 'items'}
                        </Text>
                    </View>

                    <TouchableOpacity
                        activeOpacity={0.85}
                        disabled={payDisabled}
                        onPress={handlePlaceOrder}
                        style={[
                            styles.primaryBtnWrap,
                            {
                                backgroundColor: payDisabled
                                    ? '#94A3B8'
                                    : '#0D614E',
                            },
                            payDisabled && styles.primaryBtnWrapDisabled,
                        ]}
                    >
                        <LinearGradient
                            colors={
                                payDisabled
                                    ? ['#94A3B8', '#94A3B8']
                                    : ['#0D614E', '#14937A']
                            }
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={StyleSheet.absoluteFillObject}
                            pointerEvents="none"
                        />
                        <View style={styles.primaryBtn}>
                            {isLoading ? (
                                <ActivityIndicator
                                    color="#FFFFFF"
                                    size="small"
                                />
                            ) : (
                                <>
                                    <Text style={styles.primaryBtnText}>
                                        {selectedMethod === 'cod' || onlineOrderIsFree
                                            ? 'Place order'
                                            : 'Pay now'}
                                    </Text>
                                    <TablerIcon
                                        name="arrow-right"
                                        size={16}
                                        color="#FFFFFF"
                                    />
                                </>
                            )}
                        </View>
                    </TouchableOpacity>
                </View>
            </View>

            {isVerifyingPayment ? (
                <View style={styles.verificationScreen}>
                    <View style={styles.verificationContent}>
                        <ActivityIndicator
                            size="large"
                            color={Colors.primaryColor}
                        />
                        <Text style={styles.verificationTitle}>
                            Checking your payment
                        </Text>
                        <Text style={styles.verificationSubtitle}>
                            You are back from the payment gateway.{'\n'}
                            Please wait while we confirm this payment.{'\n'}
                            Do not press back or close the app.
                        </Text>
                        <View style={styles.verificationInfo}>
                            <TablerIcon
                                name="shield"
                                size={16}
                                color={Colors.primaryColor}
                            />
                            <Text style={styles.verificationInfoText}>
                                Do not press back or close the app
                            </Text>
                        </View>
                    </View>
                </View>
            ) : null}
        </SafeAreaView>
    );
};

export default Checkout;

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#F4F7F6',
    },
    content: {
        paddingHorizontal: getScreenPaddingH(),
        paddingTop: 6,
        paddingBottom: SPACING.sm,
    },

    addressCard: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: '#E8EEF2',
        marginBottom: 8,
    },
    addressIcon: {
        width: 32,
        height: 32,
        borderRadius: 9,
        alignItems: 'center',
        justifyContent: 'center',
    },
    addressBody: {
        flex: 1,
        minWidth: 0,
    },
    addressTop: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 1,
    },
    deliverTo: {
        fontSize: 11,
        fontFamily: Fonts.PoppinsMedium,
        color: '#94A3B8',
    },
    homePill: {
        backgroundColor: '#ECF8F3',
        paddingHorizontal: 7,
        paddingVertical: 1,
        borderRadius: 4,
    },
    homePillText: {
        fontSize: 10,
        fontFamily: Fonts.PoppinsSemiBold,
        color: Colors.primaryColor,
        includeFontPadding: false,
    },
    addressText: {
        fontSize: 12,
        lineHeight: 16,
        fontFamily: Fonts.PoppinsMedium,
        color: '#0F172A',
    },
    changeWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
    },
    changeText: {
        fontSize: 12,
        fontFamily: Fonts.PoppinsSemiBold,
        color: Colors.primaryColor,
    },
    emptyTitle: {
        fontSize: 13,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
    },
    emptySub: {
        marginTop: 1,
        fontSize: 11,
        fontFamily: Fonts.PoppinsMedium,
        color: '#94A3B8',
    },
    addPill: {
        backgroundColor: Colors.primaryColor,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
    },
    addPillText: {
        fontSize: 12,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#FFFFFF',
    },

    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingTop: 10,
        paddingBottom: 10,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: '#E8EEF2',
        marginBottom: 8,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10,
    },
    cardHeaderTight: {
        marginBottom: 8,
    },
    cardTitle: {
        fontSize: 13,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
        includeFontPadding: false,
    },
    sectionLabel: {
        fontSize: 11,
        fontFamily: Fonts.PoppinsMedium,
        color: '#64748B',
        marginBottom: 6,
        includeFontPadding: false,
    },
    sectionDivider: {
        height: StyleSheet.hairlineWidth,
        backgroundColor: '#E8EEF2',
        marginVertical: 10,
    },

    itemRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 8,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#F1F5F9',
    },
    itemImage: {
        width: 52,
        height: 52,
        borderRadius: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E8EEF2',
    },
    itemImagePlaceholder: {
        width: 52,
        height: 52,
        borderRadius: 10,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#E8EEF2',
        alignItems: 'center',
        justifyContent: 'center',
    },
    itemInfo: {
        flex: 1,
        minWidth: 0,
    },
    itemName: {
        fontSize: 12,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
        lineHeight: 16,
        includeFontPadding: false,
    },
    itemQty: {
        marginTop: 2,
        fontSize: 11,
        fontFamily: Fonts.PoppinsMedium,
        color: '#64748B',
        includeFontPadding: false,
    },
    itemPriceWrap: {
        minWidth: 64,
        alignItems: 'flex-end',
    },
    itemPrice: {
        fontSize: 13,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
        includeFontPadding: false,
    },

    payRow: {
        flexDirection: 'row',
        gap: 8,
    },
    payChip: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 10,
        borderRadius: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1.2,
        borderColor: '#E2E8F0',
    },
    payChipActive: {
        backgroundColor: '#ECF8F3',
        borderColor: Colors.primaryColor,
    },
    payChipDisabled: {
        opacity: 0.5,
    },
    payChipTitle: {
        fontSize: 12,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#334155',
        includeFontPadding: false,
    },
    payChipTitleActive: {
        color: Colors.primaryColor,
    },
    payChipMuted: {
        color: '#94A3B8',
    },
    codNote: {
        marginTop: 10,
        backgroundColor: '#FFF8E8',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    codNoteText: {
        fontSize: 12,
        lineHeight: 18,
        color: '#8A6A2F',
        fontFamily: Fonts.PoppinsMedium,
        includeFontPadding: false,
    },
    checkDot: {
        width: 16,
        height: 16,
        borderRadius: 8,
        backgroundColor: Colors.primaryColor,
        alignItems: 'center',
        justifyContent: 'center',
    },
    gatewayWrap: {
        marginTop: 10,
    },

    summaryRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        marginBottom: 8,
        gap: 12,
        minHeight: 18,
    },
    summaryLabel: {
        flex: 1,
        flexShrink: 1,
        fontSize: 12,
        lineHeight: 18,
        fontFamily: Fonts.PoppinsMedium,
        color: '#64748B',
        includeFontPadding: false,
        paddingRight: 4,
    },
    summaryLabelStrong: {
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
    },
    summaryValue: {
        width: 92,
        fontSize: 12,
        lineHeight: 18,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
        textAlign: 'right',
        includeFontPadding: false,
    },
    summaryValueStrong: {
        fontSize: 13,
        color: Colors.primaryColor,
    },
    summarySuccess: {
        color: '#15803D',
    },
    feeLoadingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingTop: 2,
        paddingBottom: 6,
    },
    feeLoadingText: {
        fontSize: 12,
        color: '#64748B',
        fontFamily: Fonts.PoppinsMedium,
    },
    feeQuoteError: {
        fontSize: TYPO.sm,
        lineHeight: moderateScale(16),
        color: '#B91C1C',
        fontFamily: Fonts.PoppinsMedium,
        paddingBottom: SPACING.sm,
    },
    feeQuoteRetry: {
        fontSize: TYPO.caption,
        color: Colors.primaryColor,
        fontFamily: Fonts.PoppinsSemiBold,
    },
    billHeaderRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    billPeekTotal: {
        fontSize: 12,
        fontFamily: Fonts.PoppinsSemiBold,
        color: Colors.primaryColor,
        includeFontPadding: false,
    },
    billDivider: {
        height: StyleSheet.hairlineWidth,
        backgroundColor: '#E2E8F0',
        marginVertical: 6,
    },
    totalStrip: {
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 9,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        overflow: 'visible',
        position: 'relative',
        backgroundColor: '#ECFDF5',
    },
    totalStripMuted: {
        opacity: 0.55,
    },
    totalStripLabel: {
        flex: 1,
        minWidth: 0,
        fontSize: 13,
        lineHeight: 18,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#14532D',
        includeFontPadding: false,
        zIndex: 1,
    },
    amountCol: {
        flexShrink: 0,
        alignItems: 'flex-end',
        justifyContent: 'center',
        zIndex: 1,
    },
    totalStripValue: {
        fontSize: 15,
        lineHeight: 20,
        fontFamily: Fonts.PoppinsBold,
        color: Colors.primaryColor,
        includeFontPadding: false,
    },
    totalStripPending: {
        fontSize: 15,
        lineHeight: 20,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#94A3B8',
        textAlign: 'right',
        includeFontPadding: false,
    },

    trustLine: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 6,
        marginBottom: 4,
    },
    trustLineText: {
        fontSize: 10,
        fontFamily: Fonts.PoppinsMedium,
        color: '#64748B',
        includeFontPadding: false,
    },

    errorBox: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        backgroundColor: '#FEF2F2',
        borderRadius: 10,
        padding: 10,
        borderWidth: 1,
        borderColor: '#FECACA',
        marginBottom: 8,
    },
    errorText: {
        flex: 1,
        fontSize: 12,
        fontFamily: Fonts.PoppinsMedium,
        color: '#B91C1C',
        lineHeight: 17,
    },

    stickyBar: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: '#FFFFFF',
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#E8F2EE',
        paddingTop: 8,
        paddingHorizontal: 12,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.06,
        shadowRadius: 8,
        elevation: 8,
    },
    stickyRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    stickyPriceBox: {
        flexShrink: 1,
        minWidth: 0,
        maxWidth: '42%',
    },
    stickyPrice: {
        fontSize: TYPO.xl,
        fontFamily: Fonts.PoppinsBold,
        color: Colors.primaryColor,
        includeFontPadding: false,
    },
    stickyPriceMuted: {
        color: '#94A3B8',
    },
    stickyHint: {
        fontSize: TYPO.xs,
        fontFamily: Fonts.PoppinsMedium,
        color: '#94A3B8',
        includeFontPadding: false,
    },
    primaryBtnWrap: {
        flex: 1,
        minWidth: 0,
        borderRadius: RADIUS.md,
        overflow: 'hidden',
        position: 'relative',
    },
    primaryBtnWrapDisabled: {
        opacity: 0.72,
    },
    primaryBtn: {
        minHeight: BUTTON.height,
        borderRadius: RADIUS.md,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: SPACING.sm,
        paddingHorizontal: SPACING.md,
        zIndex: 1,
    },
    primaryBtnText: {
        fontSize: TYPO.button,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#FFFFFF',
    },

    verificationScreen: {
        ...StyleSheet.absoluteFillObject,
        zIndex: 40,
        elevation: 24,
        backgroundColor: '#FFFFFF',
        justifyContent: 'center',
    },
    verificationContent: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 28,
    },
    verificationTitle: {
        marginTop: 20,
        fontSize: 20,
        color: '#0F172A',
        fontFamily: Fonts.PoppinsSemiBold,
    },
    verificationSubtitle: {
        marginTop: 8,
        fontSize: 13,
        color: '#64748B',
        textAlign: 'center',
        lineHeight: 20,
        fontFamily: Fonts.PoppinsRegular,
    },
    verificationInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 22,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 12,
        backgroundColor: '#F5F8F6',
        gap: 8,
    },
    verificationInfoText: {
        color: '#475569',
        fontSize: 12,
        fontFamily: Fonts.PoppinsMedium,
    },
});
