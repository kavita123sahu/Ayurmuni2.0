import React, { useEffect, useMemo, useRef } from 'react';
import {
    View,
    Text,
    ScrollView,
    StyleSheet,
    Image,
    TouchableOpacity,
    FlatList,
    ListRenderItem,
    BackHandler,
    StatusBar,
    Animated,
    Easing,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppHeader from '../../components/AppHeader';
import { Images } from '../../common/Images';
import OrderItem from '../../components/OrderItem';
import { Fonts } from '../../common/Fonts';
import { Colors } from '../../common/Colors';
import TablerIcon from '../../components/TablerIcon';
import { useAppDispatch } from '../../store/hooks';
import {
    removeOrderedItemsFromCart,
    CartLineItem,
} from '../../store/slices/cartSlice';
import { resolveProductImageUri } from '../../utils/imageUtils';
import { formatOrderId } from '../../utils/formatDisplayId';
import { formatRupee } from '../../utils/currencyUtils';
import {
    orderPayableAmount,
    orderPaymentStatusLabel,
} from '../../utils/orderPayload';
import { logMetaPurchase } from '../../utils/metaEvents';

type DeliveryAddress = {
    id: string;
    address_type: string;
    address_line_1: string;
    address_line_2: string;
    city: string;
    state: string;
    zipcode: string;
    country: string;
};

type OrderItemType = {
    id?: string;
    product_name?: string;
    name?: string;
    title?: string;
    quantity?: number;
    variant: any;
    qty?: number;
    unit?: string;
    price?: string | number;
    total_price?: string | number;
    image?: string;
    product?: { name?: string; image?: string };
};

type OrderResult = {
    id: string;
    order_code: string;
    order_status: string;
    payment_method: string;
    payment_type: string;
    cod_charges: string;
    shipping_charges: string;
    total_discount: string;
    prepaid_amount: string;
    total_amount: string;
    created_at: string;
    updated_at: string;
    delivery_address: DeliveryAddress;
    items: OrderItemType[];
};

const formatCurrency = (val?: string | number) =>
    formatRupee(val, { decimals: 2 });

const formatDate = (dateStr?: string, addDays = 0) => {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    if (addDays) d.setDate(d.getDate() + addDays);
    return d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
};

const getItemTitle = (item: OrderItemType) =>
    item?.variant?.variant_title ||
    item?.product_name ||
    item?.name ||
    item?.title ||
    item?.product?.name ||
    'Product';

const getItemQty = (item: OrderItemType) => item.quantity ?? item.qty ?? 1;

const getItemPrice = (item: OrderItemType) =>
    formatCurrency(item.total_price ?? item.price);

const OrderConfirmation: React.FC = (props: any) => {
    const dispatch = useAppDispatch();

    const orderResult: OrderResult | undefined = props.route?.params?.orderResult;
    const orderedCartItems: Array<
        CartLineItem & { image?: string; name?: string; price?: number }
    > = props.route?.params?.orderedCartItems ?? [];
    const clearedCartRef = useRef(false);

    const cartImageByVariant = useMemo(() => {
        const map = new Map<string, string>();
        orderedCartItems.forEach((item: any) => {
            const vid = String(item?.variant_id ?? '');
            const uri =
                resolveProductImageUri(item) || String(item?.image ?? '');
            if (vid && uri) map.set(vid, uri);
        });
        return map;
    }, [orderedCartItems]);

    const getItemImage = (item: OrderItemType) => {
        const fromOrder = resolveProductImageUri(item);
        if (fromOrder) return fromOrder;
        const vid = String(
            item?.variant?.variant_id ?? (item as any)?.variant_id ?? '',
        );
        return cartImageByVariant.get(vid) || String(item?.image ?? '');
    };

    useEffect(() => {
        if (clearedCartRef.current || !orderedCartItems.length) {
            return;
        }

        clearedCartRef.current = true;
        dispatch(removeOrderedItemsFromCart(orderedCartItems));
    }, [dispatch, orderedCartItems]);

    // ---- Animations ----
    const tickScale = useRef(new Animated.Value(0)).current;
    const cardFade = useRef(new Animated.Value(0)).current;
    const cardTranslate = useRef(new Animated.Value(24)).current;
    const detailsFade = useRef(new Animated.Value(0)).current;
    const detailsTranslate = useRef(new Animated.Value(24)).current;
    const summaryFade = useRef(new Animated.Value(0)).current;
    const summaryTranslate = useRef(new Animated.Value(24)).current;

    useEffect(() => {
        Animated.sequence([
            Animated.spring(tickScale, {
                toValue: 1,
                friction: 5,
                tension: 80,
                useNativeDriver: true,
            }),
            Animated.parallel([
                Animated.timing(cardFade, {
                    toValue: 1,
                    duration: 350,
                    easing: Easing.out(Easing.ease),
                    useNativeDriver: true,
                }),
                Animated.timing(cardTranslate, {
                    toValue: 0,
                    duration: 350,
                    easing: Easing.out(Easing.ease),
                    useNativeDriver: true,
                }),
            ]),
            Animated.parallel([
                Animated.timing(detailsFade, {
                    toValue: 1,
                    duration: 300,
                    easing: Easing.out(Easing.ease),
                    useNativeDriver: true,
                }),
                Animated.timing(detailsTranslate, {
                    toValue: 0,
                    duration: 300,
                    easing: Easing.out(Easing.ease),
                    useNativeDriver: true,
                }),
            ]),
            Animated.parallel([
                Animated.timing(summaryFade, {
                    toValue: 1,
                    duration: 300,
                    easing: Easing.out(Easing.ease),
                    useNativeDriver: true,
                }),
                Animated.timing(summaryTranslate, {
                    toValue: 0,
                    duration: 300,
                    easing: Easing.out(Easing.ease),
                    useNativeDriver: true,
                }),
            ]),
        ]).start();
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => {
            props.navigation.replace('OrderDetailsScreen', {
                order: orderResult,
                fromOrderSuccess: true,
            });
        }, 5000);
        return () => clearTimeout(timer);
    }, [orderResult, props.navigation]);

    useEffect(() => {
        const backAction = () => {
            props.navigation.navigate('TabStack', { screen: 'Home' });
            return true;
        };
        const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
        return () => backHandler.remove();
    }, [props.navigation]);

    const items: OrderItemType[] = (() => {
        const orderItems = Array.isArray(orderResult?.items)
            ? orderResult.items
            : [];
        if (orderItems.length > 0) return orderItems;

        // Fallback: show cart lines with images if order payload omitted items
        return orderedCartItems.map((item: any, index: number) => ({
            id: String(item.id ?? index),
            variant: { variant_id: item.variant_id, variant_title: item.name },
            name: item.name,
            quantity: item.quantity,
            price: item.price,
            image: item.image,
        }));
    })();

    const subtotal = items.reduce((sum, item) => {
        const price = Number(item.total_price ?? item.price ?? 0);
        return sum + price;
    }, 0);

    const shipping = Number(orderResult?.shipping_charges ?? 0);
    const codCharges = Number(orderResult?.cod_charges ?? 0);
    const discount = Number(
        orderResult?.total_discount ??
            (orderResult as any)?.coupon_discount ??
            (orderResult as any)?.summary?.coupon_discount ??
            0,
    );
    const payable = orderPayableAmount(orderResult);
    const paymentStatus = orderPaymentStatusLabel(orderResult);
    const purchaseTrackedRef = useRef(false);

    useEffect(() => {
        if (purchaseTrackedRef.current) return;
        purchaseTrackedRef.current = true;
        logMetaPurchase({
            value: Number(payable) || 0,
            orderId: String(orderResult?.order_code || orderResult?.id || ''),
            numItems: items.reduce(
                (sum, item) => sum + Number(getItemQty(item) || 0),
                0,
            ),
            source: 'order_confirmation',
            contentIds: items
                .map(item =>
                    String(item?.variant?.variant_id ?? (item as any)?.variant_id ?? ''),
                )
                .filter(Boolean)
                .join(','),
        });
    }, [items, orderResult, payable]);

    const renderItem: ListRenderItem<OrderItemType> = ({ item }) => (
        <OrderItem
            image={getItemImage(item)}
            title={getItemTitle(item)}
            subtitle={`${item.unit ?? ''}`.trim() || `Qty: ${getItemQty(item)}`}
            price={getItemPrice(item)}
            qty={getItemQty(item)}
        />
    );

    const address = orderResult?.delivery_address;
    const addressLine = address
        ? `${address.address_line_1}, ${address.address_line_2}, ${address.city}, ${address.state} - ${address.zipcode}`
        : '';

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="dark-content" backgroundColor={'#FFFFFFCC'} />

            <AppHeader
                title="Order Confirmation"
            // onLeftPress={() => props.navigation.goBack()}
            />

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
                <Animated.View
                    style={[
                        styles.successCard,
                        { opacity: cardFade, transform: [{ translateY: cardTranslate }] },
                    ]}
                >
                    <Animated.View
                        style={[
                            styles.tickContainer,
                            { transform: [{ scale: tickScale }] },
                        ]}
                    >
                        <TablerIcon name="tick-icon" size={100} color={Colors.primaryColor} />
                    </Animated.View>

                    <Text style={styles.successTitle}>Order Placed Successfully!</Text>

                    <Text style={styles.successDesc}>
                        Thank you for your purchase. Your organic goodies are being prepared and
                        will be on their way soon!
                    </Text>

                    <TouchableOpacity
                        style={styles.trackBtn}
                        activeOpacity={0.8}
                        onPress={() =>
                            props.navigation.replace('OrderDetailsScreen', {
                                order: orderResult,
                                fromOrderSuccess: true,
                            })
                        }
                    >
                        <Text style={styles.trackText}>Track Order</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.continueBtn}
                        activeOpacity={0.8}
                        onPress={() =>
                            props.navigation.navigate('TabStack', { screen: 'Home' })
                        }
                    >
                        <Text style={styles.continueText}>Continue Shopping</Text>
                    </TouchableOpacity>
                </Animated.View>

                <Animated.View
                    style={[
                        styles.orderDetailsContainer,
                        { opacity: detailsFade, transform: [{ translateY: detailsTranslate }] },
                    ]}
                >
                    <Text style={styles.orderDetailsTitle}>Order Details</Text>

                    <View style={styles.rowBetween}>
                        <Text style={styles.label}>Order ID</Text>
                        <Text style={styles.orderId}>
                            #{formatOrderId(orderResult?.order_code ?? orderResult?.id)}
                        </Text>
                    </View>

                    <View style={styles.rowBetween}>
                        <Text style={styles.label}>Estimated Delivery</Text>
                        <Text style={[styles.value, { flex: 1, textAlign: 'right' }]}>
                            Your order will be delivered in 24 hours between appropriate delivery slots
                        </Text>
                    </View>

                    <View style={styles.rowBetween}>
                        <Text style={styles.label}>Payment Method</Text>
                        <Text style={styles.value}>
                            {orderResult?.payment_type === 'cod'
                                ? 'Cash on Delivery'
                                : orderResult?.payment_method || 'Online'}
                        </Text>
                    </View>

                    {!!paymentStatus && (
                        <View style={styles.rowBetween}>
                            <Text style={styles.label}>Payment status</Text>
                            <Text style={styles.value}>{paymentStatus}</Text>
                        </View>
                    )}

                    {!!address && (
                        <View style={{ marginTop: 6 }}>
                            <Text style={styles.label}>Delivery Address</Text>
                            <Text style={[styles.value, { marginTop: 4, lineHeight: 20 }]}>
                                {addressLine}
                            </Text>
                        </View>
                    )}
                </Animated.View>

                <Text style={styles.sectionTitle}>Order Summary</Text>

                <Animated.View
                    style={[
                        styles.card,
                        { opacity: summaryFade, transform: [{ translateY: summaryTranslate }] },
                    ]}
                >
                    <FlatList
                        data={items}
                        renderItem={renderItem}
                        keyExtractor={(item, index) => item.id ?? String(index)}
                        scrollEnabled={false}
                        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
                        ListEmptyComponent={
                            <Text style={styles.label}>No items found</Text>
                        }
                    />

                    <View style={styles.divider} />

                    <View style={styles.rowBetween}>
                        <Text style={styles.label}>Subtotal</Text>
                        <Text style={styles.value}>{formatCurrency(subtotal)}</Text>
                    </View>

                    <View style={styles.rowBetween}>
                        <Text style={styles.label}>Shipping</Text>
                        <Text style={styles.value}>
                            {shipping > 0 ? formatCurrency(shipping) : 'Free'}
                        </Text>
                    </View>

                    {codCharges > 0 && (
                        <View style={styles.rowBetween}>
                            <Text style={styles.label}>COD Charges</Text>
                            <Text style={styles.value}>{formatCurrency(codCharges)}</Text>
                        </View>
                    )}

                    {discount > 0 && (
                        <View style={styles.rowBetween}>
                            <Text style={styles.label}>Discount</Text>
                            <Text style={[styles.value, { color: '#0D614E' }]}>
                                -{formatCurrency(discount)}
                            </Text>
                        </View>
                    )}

                    <View style={styles.rowBetween}>
                        <Text style={styles.totalLabel}>Total</Text>
                        <Text style={styles.totalValue}>
                            {formatRupee(payable, {
                                decimals: payable === 0 ? 0 : 2,
                            })}
                        </Text>
                    </View>
                </Animated.View>
            </ScrollView>

        </SafeAreaView>
    );
};

export default OrderConfirmation;

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#FDFDFB',
    },
    scroll: {
        paddingHorizontal: 20,
        paddingBottom: 30,
    },
    successCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        alignItems: 'center',
        marginBottom: 20,
    },
    tickContainer: {
        backgroundColor: '#ffff',
        height: 80,
        width: 80,
        marginTop: 30,
        borderRadius: 28,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 40,
    },
    tick: {
        height: 80,
        width: 80,
    },
    successTitle: {
        fontSize: 24,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
        marginBottom: 10,
        textAlign: 'center',
        lineHeight: 30,
    },
    successDesc: {
        fontSize: 14,
        color: '#475569',
        textAlign: 'center',
        marginBottom: 40,
        lineHeight: 21,
        fontFamily: Fonts.PoppinsMedium,
    },
    trackBtn: {
        backgroundColor: '#0D614E',
        width: '100%',
        paddingVertical: 12,
        borderRadius: 12,
        alignItems: 'center',
        marginBottom: 10,
    },
    continueBtn: {
        width: '100%',
        paddingVertical: 12,
        borderRadius: 12,
        alignItems: 'center',
        borderColor: '#0D614E1A',
        borderWidth: 1,
    },
    trackText: {
        color: '#FFF',
        fontSize: 14,
        fontFamily: Fonts.PoppinsSemiBold,
    },
    continueText: {
        color: '#0D614E',
        alignItems: 'center',
        fontSize: 14,
        fontFamily: Fonts.PoppinsSemiBold,
    },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        marginBottom: 20,
    },
    orderDetailsContainer: {
        backgroundColor: '#FFFFFF',
        borderRadius: 24,
        paddingHorizontal: 16,
        paddingVertical: 18,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#006B590D',
        shadowColor: '#0000000D',
        shadowOpacity: 0.03,
        shadowRadius: 6,
        elevation: 2,
    },
    orderDetailsTitle: {
        fontSize: 16,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
        marginBottom: 12,
    },
    sectionTitle: {
        fontSize: 18,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
    },
    rowBetween: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 10,
    },
    label: {
        fontSize: 14,
        color: '#64748B',
        fontFamily: Fonts.PoppinsMedium,
    },
    value: {
        fontSize: 14,
        color: '#0F172A',
        fontFamily: Fonts.PoppinsSemiBold,
    },
    orderId: {
        fontSize: 14,
        color: '#0D614E',
        fontFamily: Fonts.PoppinsSemiBold,
    },
    divider: {
        height: 1,
        backgroundColor: '#EEE',
        marginVertical: 10,
    },
    totalLabel: {
        fontSize: 18,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
    },
    totalValue: {
        fontSize: 18,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0D614E',
    },
});