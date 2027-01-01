import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    View,
    Text,
    Image,
    ScrollView,
    StyleSheet,
    TouchableOpacity,
    StatusBar,
    ActivityIndicator,
    Modal,
    Pressable,
    UIManager,
    findNodeHandle,
    type LayoutChangeEvent,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AppHeader from '../../components/AppHeader';
import Detailimages from '../../components/Detailimages';
import ReviewSection from '../../components/ReviewSecton';
import { useProductData } from '../../hooks/useProductData';
import { Fonts } from '../../common/Fonts';
import { useCartActions } from '../../hooks/Cart';
import { useAppSelector } from '../../store/hooks';
import { selectIsAddingVariant } from '../../store/slices/cartSlice';
import { requireAuth } from '../../services/guestAuth';
import { notifyMeProduct } from '../../services/ProductServices';
import { showSuccessToast } from '../../config/Key';
import {
    clearStockNotifyRequest,
    hasStockNotifyRequest,
    saveStockNotifyRequest,
} from '../../utils/stockNotify';
import { Colors } from '../../common/Colors';
import { handleShareAction } from '../../hooks/DownloadFuction';
import { getProductShareMessage, getProductShareUrl } from '../../utils/shareMessage';
import { ProductDetailShimmer } from '../../simmerScreen/ShimmerHook';
import TablerIcon from '../../components/TablerIcon';
import ProductDetailsDiscovery from '../../components/ProductDetailsDiscovery';
import AyurmuniCloseCard from '../../components/AyurmuniCloseCard';
import {
    isItemWishlisted,
    toggleWishlistItem,
} from '../../hooks/useWishlistSync';
import { logMetaViewContent } from '../../utils/metaEvents';
import {
    WishlistEvents,
    WISHLIST_UPDATED,
    type WishlistUpdatedPayload,
} from '../../common/Utils';
import {
    buildProductGallery,
    cacheVariantImage,
    extractAPlusBlocks,
    resolveProductImageUri,
    splitHighlightLines,
} from '../../utils/imageUtils';
import {
    canAddProductWithoutPrescription,
    isPrescriptionRequired,
} from '../../utils/prescriptionUtils';
import {
    getAddQtyBlockMessage,
    trackListingStock,
    getProductStockDisplay,
    getProductStockQty,
    isProductLowStock,
    isProductOutOfStock,
    LOW_STOCK_THRESHOLD,
} from '../../utils/productStockUtils';
import { formatDiscountOff, formatRupee, RupeeAmount, roundDiscountPercent } from '../../utils/currencyUtils';
import { isProductInfoStickyVisible } from '../../utils/productStickyBar';
import { SCREEN } from '../../constants/responsive';
import LinearGradient from 'react-native-linear-gradient';

const GALLERY_H = Math.round(Math.min(SCREEN.width * 0.7, 290));

const measureNodeInWindow = (
    node: unknown,
    callback: (x: number, y: number, width: number, height: number) => void,
) => {
    const host = node as {
        measureInWindow?: (
            cb: (x: number, y: number, width: number, height: number) => void,
        ) => void;
    } | null;
    if (host?.measureInWindow) {
        host.measureInWindow(callback);
        return true;
    }
    const handle = findNodeHandle(node as never);
    if (!handle) {
        return false;
    }
    UIManager.measureInWindow(handle, callback);
    return true;
};

const SectionHeader = ({ title }: { title: string }) => (
    <Text style={styles.sectionHeader}>{title}</Text>
);

const ProductDetailAccordionRow = ({
    icon,
    title,
    preview,
    body,
    open,
    isLast,
    onToggle,
}: {
    icon: string;
    title: string;
    preview?: string;
    body: string;
    open: boolean;
    isLast: boolean;
    onToggle: () => void;
}) => {
    const previewText = String(preview || body || '').trim();
    const [overflows, setOverflows] = useState(false);
    const canToggle = overflows;

    return (
        <View
            style={[
                styles.accordionItem,
                isLast && styles.accordionItemLast,
            ]}
        >
            <TouchableOpacity
                activeOpacity={canToggle ? 0.8 : 1}
                style={styles.accordionHeader}
                disabled={!canToggle}
                onPress={canToggle ? onToggle : undefined}
            >
                <View style={styles.detailIconWrap}>
                    <TablerIcon
                        name={icon as any}
                        size={15}
                        color={Colors.primaryColor}
                    />
                </View>
                <View style={styles.accordionCopy}>
                    <Text style={styles.detailLinkTitle}>{title}</Text>
                    {(!open || !canToggle) && !!previewText ? (
                        <View style={styles.accordionPreviewWrap}>
                            <Text
                                style={[styles.detailLinkPreview, styles.accordionMeasure]}
                                onTextLayout={event => {
                                    const next = (event.nativeEvent.lines?.length || 0) > 1;
                                    setOverflows(prev => (prev === next ? prev : next));
                                }}
                            >
                                {previewText}
                            </Text>
                            <Text
                                style={styles.detailLinkPreview}
                                numberOfLines={canToggle && !open ? 1 : undefined}
                            >
                                {previewText}
                            </Text>
                        </View>
                    ) : null}
                </View>
                {canToggle ? (
                    <TablerIcon
                        name={open ? 'chevron-up' : 'chevron-down'}
                        size={16}
                        color="#94A3B8"
                    />
                ) : null}
            </TouchableOpacity>
            {open && canToggle ? (
                <Text style={styles.accordionBody}>{body}</Text>
            ) : null}
        </View>
    );
};

/** Cart quantity stepper. With `minQuantity` 0, minus at qty 1 becomes "remove". */
const CompactQtyStepper = ({
    quantity,
    onIncrease,
    onDecrease,
    disabled,
    maxQuantity,
    minQuantity = 1,
    large = false,
}: {
    quantity: number;
    onIncrease: () => void;
    onDecrease: () => void;
    disabled?: boolean;
    maxQuantity?: number | null;
    minQuantity?: number;
    large?: boolean;
}) => {
    const atMax =
        maxQuantity != null &&
        Number.isFinite(maxQuantity) &&
        quantity >= maxQuantity;
    const atMin = quantity <= minQuantity;
    const showRemove = minQuantity === 0 && quantity <= 1;
    return (
        <View
            style={[
                styles.qtyStepper,
                large && styles.qtyStepperLarge,
                disabled && styles.qtyStepperDisabled,
            ]}
        >
            <TouchableOpacity
                onPress={onDecrease}
                disabled={disabled || atMin}
                style={[styles.qtyBtn, large && styles.qtyBtnLarge]}
                hitSlop={8}
            >
                <TablerIcon
                    name={showRemove ? 'trash' : 'minus'}
                    size={14}
                    color={
                        disabled || atMin
                            ? 'rgba(255,255,255,0.4)'
                            : '#FFFFFF'
                    }
                    strokeWidth={showRemove ? 2.2 : 2.6}
                />
            </TouchableOpacity>
            <Text style={[styles.qtyValue, large && styles.qtyValueLarge]}>
                {quantity}
            </Text>
            <TouchableOpacity
                onPress={onIncrease}
                disabled={disabled || atMax}
                style={[
                    styles.qtyBtn,
                    large && styles.qtyBtnLarge,
                    (disabled || atMax) && styles.qtyBtnMuted,
                ]}
                hitSlop={8}
            >
                <TablerIcon
                    name="plus"
                    size={14}
                    color={
                        disabled || atMax ? 'rgba(255,255,255,0.4)' : '#FFFFFF'
                    }
                    strokeWidth={2.6}
                />
            </TouchableOpacity>
        </View>
    );
};

type DetailSheetKey =
    | 'description'
    | 'info'
    | 'benefits'
    | 'composition'
    | 'howToUse'
    | 'safety'
    | null;

const DETAIL_SHEET_META: Record<
    Exclude<DetailSheetKey, null>,
    { title: string; icon: string }
> = {
    description: { title: 'Product Description', icon: 'notes' },
    info: { title: 'Product Information', icon: 'clipboard-list' },
    benefits: { title: 'Benefits', icon: 'circle-check' },
    composition: { title: 'Composition', icon: 'ingredient' },
    howToUse: { title: 'How To Use', icon: 'list' },
    safety: { title: 'Safety Information', icon: 'shield' },
};

const formatExpireAt = (value?: string | null) => {
    const raw = String(value ?? '').trim();
    if (!raw) return '';
    const date = new Date(raw.includes('T') ? raw : `${raw.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(date.getTime())) return raw;
    return date.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
};

const ProductDetails = (props: any) => {
    const { varientID } = props?.route?.params;
    const variantKey = String(varientID ?? '');
    const { ProductData, loading, ReviewAll } = useProductData(variantKey);
    const scrollRef = useRef<ScrollView>(null);

    const variants = ProductData?.variants || [];
    const routeVariant = useMemo(
        () =>
            (ProductData?.variants || []).find(
                (v: any) =>
                    String(v?.id) === String(varientID) ||
                    String(v?.variant_id) === String(varientID),
            ) || null,
        [ProductData, varientID],
    );
    const defaultVariant =
        routeVariant ||
        variants.find((v: any) => v?.is_default) ||
        variants[0] ||
        null;
    const [selectedVariant, setSelectedVariant] = useState<any>(null);
    const [pendingCta, setPendingCta] = useState<'add' | 'buy' | null>(null);

    // Route variant is resolved synchronously so the gallery doesn't swap images after first paint.
    const activeVariant = selectedVariant || defaultVariant;
    // Prefer selected pack identity so multi-variant products don't all send route id
    const cartVariantId = String(
        activeVariant?.id ??
        activeVariant?.variant_id ??
        varientID ??
        '',
    ).trim();
    const { updateCartQuantity } = useCartActions();
    const isAdding = useAppSelector(selectIsAddingVariant(cartVariantId));
    const variantQuantities = useAppSelector(s => s.cart.variantQuantities);
    const existingCartQty = useMemo(() => {
        const ids = [
            activeVariant?.id,
            activeVariant?.variant_id,
            cartVariantId,
        ]
            .map(v => String(v ?? '').trim())
            .filter(Boolean);
        const unique = [...new Set(ids)];
        for (const id of unique) {
            const q = Number(variantQuantities[id] ?? 0);
            if (q > 0) return q;
        }
        return 0;
    }, [
        activeVariant?.variant_id,
        activeVariant?.id,
        cartVariantId,
        variantQuantities,
    ]);
    const apiCartQuantity =
        Number(
            ProductData?.variants?.find((variant: any) => variant?.id === activeVariant?.id)
                ?.cart_quantity,
        ) || 0;
    // Redux holds the live (optimistic) cart; API cart_quantity only covers the
    // window before the cart has been loaded into Redux.
    const cartLoaded = useAppSelector(s => Boolean(s.cart.cartData?.my_cart));
    const cartQty = cartLoaded ? existingCartQty : existingCartQty || apiCartQuantity;
    const inCart = cartQty > 0;
    const insets = useSafeAreaInsets();
    const [descExpanded, setDescExpanded] = useState(false);
    const [expandedDetail, setExpandedDetail] = useState<DetailSheetKey>(null);
    const [notifyRequested, setNotifyRequested] = useState(false);
    const [notifyBusy, setNotifyBusy] = useState(false);
    const [isWishlisted, setIsWishlisted] = useState(false);
    const [wishlistBusy, setWishlistBusy] = useState(false);
    const [priceInfoVisible, setPriceInfoVisible] = useState(false);
    const [stickyBarVisible, setStickyBarVisible] = useState(true);
    const productInfoEndYRef = useRef(0);
    const scrollYRef = useRef(0);
    const viewportHRef = useRef(0);
    const stickyBarHeightRef = useRef(72);
    const discoveryRef = useRef<View>(null);
    const purchaseAnchorRef = useRef<View>(null);

    const syncStickyBar = useCallback(() => {
        const next = isProductInfoStickyVisible({
            scrollY: scrollYRef.current,
            viewportHeight: viewportHRef.current,
            productInfoEndY: productInfoEndYRef.current,
            stickyBarHeight: stickyBarHeightRef.current,
        });
        setStickyBarVisible(prev => (prev === next ? prev : next));
    }, []);

    const measureProductInfoEnd = useCallback(() => {
        const scrollNode = scrollRef.current;
        const anchorNode = purchaseAnchorRef.current || discoveryRef.current;
        if (!scrollNode || !anchorNode) {
            syncStickyBar();
            return;
        }
        const measuredScroll = measureNodeInWindow(scrollNode, (_sx, sy, _sw, sh) => {
            if (sh > 0) {
                viewportHRef.current = sh;
            }
            const measuredAnchor = measureNodeInWindow(anchorNode, (_ax, ay) => {
                const y = ay - sy + scrollYRef.current;
                if (y > 0) {
                    productInfoEndYRef.current = y;
                }
                syncStickyBar();
            });
            if (!measuredAnchor) {
                syncStickyBar();
            }
        });
        if (!measuredScroll) {
            syncStickyBar();
        }
    }, [syncStickyBar]);

    // Related / trending / best: reset UI + jump to top while skeleton loads
    useEffect(() => {
        setSelectedVariant(null);
        setPendingCta(null);
        setDescExpanded(false);
        setExpandedDetail(null);
        setIsWishlisted(false);
        setWishlistBusy(false);
        productInfoEndYRef.current = 0;
        scrollYRef.current = 0;
        setStickyBarVisible(true);
        scrollRef.current?.scrollTo({ y: 0, animated: false });
    }, [variantKey]);

    const productViewTrackedRef = useRef('');
    useEffect(() => {
        if (loading || !ProductData) return;
        const contentId = String(
            activeVariant?.variant_id ??
            activeVariant?.id ??
            varientID ??
            '',
        ).trim();
        if (!contentId || productViewTrackedRef.current === contentId) return;
        productViewTrackedRef.current = contentId;
        logMetaViewContent({
            contentId,
            contentType: 'product',
            name: ProductData?.name,
            price: Number(
                activeVariant?.selling_price ?? ProductData?.selling_price,
            ),
            source: 'product_details',
        });
    }, [
        loading,
        ProductData,
        ProductData?.name,
        ProductData?.selling_price,
        activeVariant?.id,
        activeVariant?.variant_id,
        activeVariant?.selling_price,
        varientID,
    ]);

    useEffect(() => {
        if (!variants?.length) {
            setSelectedVariant(null);
            return;
        }
        const routeMatch = variants.find(
            (v: any) =>
                String(v?.id) === String(varientID) ||
                String(v?.variant_id) === String(varientID),
        );
        setSelectedVariant(routeMatch || defaultVariant);
    }, [ProductData, varientID]);

    useEffect(() => {
        const variantId = String(
            activeVariant?.variant_id ??
            activeVariant?.id ??
            varientID ??
            '',
        ).trim();
        setIsWishlisted(
            isItemWishlisted({
                variant_id: variantId,
                is_wishlist_item:
                    activeVariant?.is_wishlist_item ??
                    ProductData?.is_wishlist_item,
            }),
        );
    }, [
        activeVariant?.id,
        activeVariant?.variant_id,
        activeVariant?.is_wishlist_item,
        ProductData?.is_wishlist_item,
        varientID,
    ]);

    useEffect(() => {
        const variantId = String(
            activeVariant?.variant_id ??
            activeVariant?.id ??
            varientID ??
            '',
        ).trim();
        if (!variantId) return;
        const sub = WishlistEvents.addListener(
            WISHLIST_UPDATED,
            (...args: unknown[]) => {
                const payload = args[0] as WishlistUpdatedPayload | undefined;
                if (payload && String(payload.variantId) === variantId) {
                    setIsWishlisted(Boolean(payload.isWishlisted));
                }
            },
        );
        return () => sub.remove();
    }, [activeVariant?.id, activeVariant?.variant_id, varientID]);

    const galleryImages = useMemo(
        () => buildProductGallery(activeVariant, ProductData),
        [activeVariant, ProductData],
    );

    const aPlusBlocks = useMemo(
        () => extractAPlusBlocks(ProductData),
        [ProductData],
    );

    const coverImageUri = useMemo(
        () =>
            resolveProductImageUri(activeVariant) ||
            resolveProductImageUri(ProductData),
        [activeVariant, ProductData],
    );

    const discoveryProductId = useMemo(() => {
        const id =
            ProductData?.product_id ??
            ProductData?.id ??
            activeVariant?.product_id ??
            null;
        return id ? String(id) : null;
    }, [ProductData?.product_id, ProductData?.id, activeVariant?.product_id]);

    useEffect(() => {
        if (activeVariant?.id && coverImageUri) {
            cacheVariantImage(activeVariant.id, coverImageUri);
        }
    }, [activeVariant?.id, coverImageUri]);

    trackListingStock(activeVariant);
    const stockQty = getProductStockQty(activeVariant);
    const maxQty =
        stockQty == null || !Number.isFinite(stockQty) || stockQty <= 0
            ? null
            : stockQty;

    const productForRx = useMemo(
        () => ({
            ...ProductData,
            ...activeVariant,
            prescription_required:
                activeVariant?.prescription_required ??
                ProductData?.prescription_required,
        }),
        [ProductData, activeVariant],
    );

    /** Sets the cart line to an absolute quantity (0 removes it). */
    const changeCartQty = useCallback(
        async (next: number, clickSource = 'product_details') => {
            if (!cartVariantId) return false;
            if (next > cartQty) {
                const stockMsg = getAddQtyBlockMessage(activeVariant, next);
                if (stockMsg) {
                    showSuccessToast(stockMsg, 'error');
                    return false;
                }
                if (maxQty != null && next > maxQty) return false;
            }
            const success = await updateCartQuantity(cartVariantId, Math.max(0, next), {
                currentQuantity: cartQty,
                prescriptionRequired: isPrescriptionRequired(productForRx),
                clickSource,
            });
            if (!success) {
                showSuccessToast('Unable to update cart. Please try again.', 'error');
            }
            return success;
        },
        [activeVariant, cartQty, cartVariantId, maxQty, productForRx, updateCartQuantity],
    );

    const increaseQty = () => changeCartQty(cartQty + 1);
    const decreaseQty = () => changeCartQty(cartQty - 1);

    /** First add puts 1 in the cart; when already in the cart, "Buy now" just opens the cart. */
    const handleAddToCart = useCallback(
        async (goToCart = false) => {
            if (inCart) {
                if (goToCart) props.navigation.navigate('MyCart');
                return;
            }
            if (!(await requireAuth('Please login to add items to cart'))) return;
            if (!canAddProductWithoutPrescription(productForRx)) return;

            if (activeVariant?.id && coverImageUri) {
                cacheVariantImage(activeVariant.id, coverImageUri);
            }

            setPendingCta(goToCart ? 'buy' : 'add');
            const success = await changeCartQty(
                1,
                goToCart ? 'product_details_buy_now' : 'product_details_add_to_cart',
            );
            setPendingCta(null);

            if (success && goToCart) {
                props.navigation.navigate('MyCart');
            }
        },
        [
            activeVariant?.id,
            changeCartQty,
            coverImageUri,
            inCart,
            productForRx,
            props.navigation,
        ],
    );

    const handleToggleWishlist = async () => {
        if (wishlistBusy) return;
        if (!(await requireAuth('Please login to save wishlist items'))) return;

        const variantId = String(
            selectedVariant?.id ??
            selectedVariant?.variant_id ??
            activeVariant?.id ??
            activeVariant?.variant_id ??
            varientID ??
            '',
        ).trim();
        if (!variantId) {
            showSuccessToast('Product variant unavailable', 'error');
            return;
        }

        const previous = isWishlisted;
        setWishlistBusy(true);
        const result = await toggleWishlistItem({
            variant_id: variantId,
            is_wishlist_item: previous,
        });
        const next = isItemWishlisted({ variant_id: variantId });
        setIsWishlisted(next);
        setSelectedVariant((prev: any) =>
            prev ? { ...prev, is_wishlist_item: next } : prev,
        );
        if (result === 'ok') {
            showSuccessToast(
                next ? 'Added to wishlist' : 'Removed from wishlist',
                'success',
            );
        } else if (result === 'error') {
            showSuccessToast('Unable to update wishlist', 'error');
        }
        setWishlistBusy(false);
    };

    const stockDisplay = getProductStockDisplay(activeVariant);
    const isOutOfStock = isProductOutOfStock(activeVariant);
    const isLowStock = isProductLowStock(activeVariant);
    const lowstockText = stockDisplay?.qty === 1 ? 'Hurry! Only 1 item left' : `Selling fast! Only ${stockDisplay?.qty} items left`;
    const notifyVariantId = String(
        activeVariant?.id ?? activeVariant?.variant_id ?? varientID ?? '',
    ).trim();

    useEffect(() => {
        let active = true;
        if (!notifyVariantId) {
            setNotifyRequested(false);
            return;
        }
        const apiFlag =
            activeVariant?.is_notified ??
            ProductData?.is_notified;
        if (apiFlag === true || apiFlag === false || apiFlag === 1 || apiFlag === 0 || apiFlag === 'true' || apiFlag === 'false') {
            setNotifyRequested(apiFlag === true || apiFlag === 1 || apiFlag === 'true');
            return;
        }
        hasStockNotifyRequest(notifyVariantId).then(requested => {
            if (active) setNotifyRequested(requested);
        });
        return () => {
            active = false;
        };
    }, [
        notifyVariantId,
        activeVariant?.is_notified,
        ProductData?.is_notified,
    ]);

    const handleNotifyMe = useCallback(async () => {
        if (notifyBusy) return;
        if (!(await requireAuth('Please login to get a restock notification'))) return;
        if (!notifyVariantId) {
            showSuccessToast('Product unavailable', 'error');
            return;
        }
        const nextRequested = !notifyRequested;
        setNotifyBusy(true);
        try {
            const res: any = await notifyMeProduct(notifyVariantId);
            if (res?.success === false) {
                showSuccessToast(
                    res?.message || 'Unable to update notify request',
                    'error',
                );
                return;
            }
            const responseFlag =
                res?.data?.is_notified ??
                res?.is_notified ??
                res?.data?.variants?.find?.(
                    (variant: any) =>
                        String(variant?.id) === String(notifyVariantId),
                )?.is_notified;
            const requested =
                responseFlag === true ||
                    responseFlag === false ||
                    responseFlag === 'true' ||
                    responseFlag === 'false'
                    ? responseFlag === true || responseFlag === 'true'
                    : nextRequested;
            if (requested) {
                await saveStockNotifyRequest(notifyVariantId);
            } else {
                await clearStockNotifyRequest(notifyVariantId);
            }
            setNotifyRequested(requested);
            showSuccessToast(
                res?.message ||
                (requested
                    ? 'We will notify you when this product is back in stock'
                    : 'Notify request removed'),
                'success',
            );
        } catch {
            showSuccessToast('Unable to update notify request', 'error');
        } finally {
            setNotifyBusy(false);
        }
    }, [notifyBusy, notifyRequested, notifyVariantId]);
    const rxRequired = isPrescriptionRequired({
        ...ProductData,
        ...activeVariant,
    });

    const cartDisplayQty = Math.max(cartQty, 1);
    const totalPrice = (activeVariant?.selling_price || 0) * cartDisplayQty;
    const saveAmount = Math.max(
        0,
        (Number(activeVariant?.mrp) || 0) -
        (Number(activeVariant?.selling_price) || 0),
    );

    const ratingValue = Number(
        activeVariant?.avg_rating || ProductData?.avg_rating || 0,
    );
    const reviewCount = ReviewAll?.length || 0;

    const bestDealVariantId = useMemo(() => {
        if (!Array.isArray(variants) || variants.length < 2) return null;
        let bestId: any = null;
        let bestDisc = 0;
        variants.forEach((v: any) => {
            const disc = Number(v?.discount) || 0;
            if (disc > bestDisc) {
                bestDisc = disc;
                bestId = v?.id;
            }
        });
        return bestDisc > 0 ? bestId : null;
    }, [variants]);

    const pack = selectedVariant || activeVariant;
    const expireLabel = formatExpireAt(
        pack?.expire_at || pack?.expiry_date || pack?.expires_at || pack?.expiry,
    );
    const packMrp = Number(pack?.mrp) || 0;
    const packSelling = Number(pack?.selling_price) || 0;
    const packSave = Math.max(0, packMrp - packSelling);
    const packDiscountPct =
        roundDiscountPercent(pack?.discount) > 0
            ? roundDiscountPercent(pack.discount)
            : packMrp > 0 && packSave > 0
                ? roundDiscountPercent((packSave / packMrp) * 100)
                : 0;
    const packGstPercent = (() => {
        const raw =
            pack?.gst_percent ??
            pack?.tax_percent ??
            pack?.gst_percentage ??
            pack?.gst ??
            ProductData?.gst_percent ??
            ProductData?.tax_percent ??
            ProductData?.gst_percentage;
        const n = Number(String(raw ?? '').replace(/[^\d.]/g, ''));
        return Number.isFinite(n) && n > 0 && n <= 100 ? n : 0;
    })();
    const deliveryMessage = ProductData?.delivery_expection;

    const fullDescription = String(
        ProductData?.full_description || ProductData?.description || '',
    ).trim();

    const delivery_expection = ProductData?.delivery_expection?.trim();
    const shortDescription = String(ProductData?.short_description || '').trim();
    const highlightSource = ProductData?.benifits || ProductData?.highlights || '';
    const highlightLines = useMemo(
        () => splitHighlightLines(highlightSource),
        [highlightSource],
    );
    const aboutPreview =
        fullDescription.length > 140 && !descExpanded
            ? `${fullDescription.slice(0, 140).trim()}…`
            : fullDescription;

    const getDetailBody = (key: Exclude<DetailSheetKey, null>) => {
        switch (key) {
            case 'description':
                return fullDescription || 'No description available.';
            case 'benefits':
                return String(ProductData?.benifits || '').trim();
            case 'composition':
                return String(ProductData?.compositions || '').trim();
            case 'howToUse':
                return String(ProductData?.how_to_use || '').trim();
            case 'safety':
                return String(ProductData?.safety_information || '').trim();
            default:
                return '';
        }
    };

    const specItems = useMemo(
        () =>
            [
                { label: 'Brand', value: ProductData?.brand_name },
                {
                    label: 'Pack size',
                    value: (activeVariant?.size || activeVariant?.title) + " " + activeVariant?.weightage,
                },
                { label: 'Manufacturer', value: ProductData?.manufacturer },
                { label: 'Origin', value: ProductData?.origin },
                { label: 'Treatment', value: ProductData?.treatment_type },
                { label: 'Dosage', value: ProductData?.dosages },
            ].filter(item => Boolean(item.value)),
        [ProductData, activeVariant],
    );

    const detailLinks = useMemo(() => {
        const links: Array<{
            key: Exclude<DetailSheetKey, null>;
            label: string;
            preview?: string;
            show: boolean;
        }> = [
                {
                    key: 'description',
                    label: 'Product Description',
                    preview: fullDescription,
                    show: Boolean(fullDescription),
                },
                {
                    key: 'info',
                    label: 'Product Information',
                    preview: [
                        ProductData?.manufacturer,
                        ProductData?.origin,
                        ProductData?.treatment_type,
                    ]
                        .filter(Boolean)
                        .join(' · '),
                    show: Boolean(
                        ProductData?.manufacturer ||
                        ProductData?.origin ||
                        ProductData?.treatment_type ||
                        ProductData?.dosages,
                    ),
                },
                {
                    key: 'benefits',
                    label: 'Benefits',
                    preview: ProductData?.benifits,
                    show: Boolean(ProductData?.benifits),
                },
                {
                    key: 'composition',
                    label: 'Composition',
                    preview: ProductData?.compositions,
                    show: Boolean(ProductData?.compositions),
                },
                {
                    key: 'howToUse',
                    label: 'How To Use',
                    preview: ProductData?.how_to_use,
                    show: Boolean(ProductData?.how_to_use),
                },
                {
                    key: 'safety',
                    label: 'Safety Information',
                    preview: ProductData?.safety_information,
                    show: Boolean(ProductData?.safety_information),
                },
            ];
        return links.filter(l => l.show);
    }, [ProductData, fullDescription]);

    if (loading || !ProductData || !activeVariant) {
        return (
            <SafeAreaView style={styles.safeArea}>
                <AppHeader
                    title="Product Details"
                    showCart
                    onLeftPress={() => props.navigation.goBack()}
                />
                {!loading && ProductData && !activeVariant ? (
                    <View style={{ padding: 24, alignItems: 'center' }}>
                        <Text style={{ color: '#64748B', textAlign: 'center' }}>
                            This product is currently unavailable.
                        </Text>
                    </View>
                ) : (
                    <ProductDetailShimmer />
                )}
            </SafeAreaView>
        );
    }

    const accordionLinks = detailLinks.filter(l => l.key !== 'info');
    const ctaBusy = isAdding || pendingCta != null;
    const addBusy = pendingCta === 'add' || (isAdding && pendingCta !== 'buy');
    const buyBusy = pendingCta === 'buy';
    const stickyPad = Math.max(insets.bottom, 8);

    const renderPurchaseBar = (mode: 'sticky' | 'inline' = 'sticky') => (
        <View
            style={
                mode === 'sticky'
                    ? [styles.stickyBar, { paddingBottom: stickyPad }]
                    : styles.inlinePurchaseBar
            }
            onLayout={(event: LayoutChangeEvent) => {
                if (mode === 'sticky') {
                    stickyBarHeightRef.current = event.nativeEvent.layout.height;
                    syncStickyBar();
                }
            }}
        >
            <View style={styles.stickyRow}>
                <View style={styles.stickyPriceBox}>
                    <RupeeAmount
                        value={totalPrice.toFixed(0)}
                        style={styles.stickyPrice}
                    />
                    {inCart ? (
                        <Text style={styles.stickyHint}>{cartQty} in cart</Text>
                    ) : saveAmount > 0 ? (
                        <Text style={styles.stickySave}>
                            Save {formatRupee(saveAmount * cartDisplayQty)}
                        </Text>
                    ) : (
                        <Text style={styles.stickyHint}>Total</Text>
                    )}
                </View>
                {inCart ? (
                    <View style={styles.stickyStepperWrap}>
                        <CompactQtyStepper
                            quantity={cartQty}
                            onIncrease={increaseQty}
                            onDecrease={decreaseQty}
                            disabled={isOutOfStock}
                            maxQuantity={maxQty}
                            minQuantity={0}
                            large
                        />
                    </View>
                ) : (
                    <TouchableOpacity
                        style={[
                            styles.secondaryBtn,
                            (isOutOfStock || ctaBusy) && styles.btnDisabled,
                        ]}
                        onPress={() => handleAddToCart(false)}
                        activeOpacity={0.85}
                        disabled={isOutOfStock || ctaBusy}
                    >
                        {addBusy ? (
                            <ActivityIndicator size="small" color={Colors.primaryColor} />
                        ) : (
                            <View style={styles.ctaInner}>
                                <TablerIcon
                                    name="shopping-cart"
                                    size={15}
                                    color={isOutOfStock ? '#94A3B8' : Colors.primaryColor}
                                />
                                <Text style={styles.secondaryBtnText}>
                                    {isOutOfStock ? 'Sold out' : 'Add to cart'}
                                </Text>
                            </View>
                        )}
                    </TouchableOpacity>
                )}
                {!inCart && isOutOfStock ? (
                    <TouchableOpacity
                        onPress={handleNotifyMe}
                        activeOpacity={0.85}
                        disabled={notifyBusy}
                        style={styles.primaryBtnWrap}
                    >
                        <LinearGradient
                            colors={['#0D614E', '#14937A']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={styles.primaryBtn}
                        >
                            {notifyBusy ? (
                                <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                                <View style={styles.ctaInner}>
                                    <TablerIcon name="bell" size={15} color="#FFFFFF" />
                                    <Text style={styles.primaryBtnText}>
                                        {notifyRequested ? 'Notified' : 'Notify Me'}
                                    </Text>
                                </View>
                            )}
                        </LinearGradient>
                    </TouchableOpacity>
                ) : (
                    <TouchableOpacity
                        onPress={() => handleAddToCart(true)}
                        activeOpacity={0.85}
                        disabled={(!inCart && isOutOfStock) || ctaBusy}
                        style={styles.primaryBtnWrap}
                    >
                        <LinearGradient
                            colors={
                                (!inCart && isOutOfStock) || ctaBusy
                                    ? ['#6c9180', '#6c9180']
                                    : ['#0D614E', '#14937A']
                            }
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={styles.primaryBtn}
                        >
                            {buyBusy ? (
                                <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                                <Text style={styles.primaryBtnText}>
                                    {inCart ? 'Go to cart' : 'Buy now'}
                                </Text>
                            )}
                        </LinearGradient>
                    </TouchableOpacity>
                )}
            </View>
        </View>
    );

    return (
        <SafeAreaView style={styles.safeArea}>
            <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

            <AppHeader
                title="Product Details"
                showCart
                rightIconName="share"
                onLeftPress={() => props.navigation.goBack()}
                onRightPress={() =>
                    handleShareAction({
                        type: 'native',
                        message: getProductShareMessage({
                            name: ProductData?.name,
                            size: [
                                activeVariant?.size || activeVariant?.title,
                                activeVariant?.weightage,
                            ]
                                .map((part: unknown) => String(part || '').trim())
                                .filter(Boolean)
                                .join(' '),
                            price:
                                activeVariant?.selling_price ??
                                ProductData?.selling_price,
                            url: getProductShareUrl(
                                activeVariant?.variant_id ||
                                    activeVariant?.id ||
                                    cartVariantId ||
                                    varientID,
                            ),
                        }),
                    })
                }
            />

            <ScrollView
                key={variantKey}
                ref={scrollRef}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
                scrollEventThrottle={16}
                onLayout={(event: LayoutChangeEvent) => {
                    viewportHRef.current = event.nativeEvent.layout.height;
                    measureProductInfoEnd();
                }}
                onScroll={(event: NativeSyntheticEvent<NativeScrollEvent>) => {
                    scrollYRef.current = event.nativeEvent.contentOffset.y;
                    viewportHRef.current = event.nativeEvent.layoutMeasurement.height;
                    measureProductInfoEnd();
                }}
            >
                <View style={styles.galleryWrap}>
                    <Detailimages
                        itemHeight={GALLERY_H}
                        DynamicResize="contain"
                        fullBleed
                        showPreviewChip={false}
                        images={galleryImages}
                    />
                    <TouchableOpacity
                        style={styles.wishFab}
                        onPress={handleToggleWishlist}
                        activeOpacity={0.85}
                        disabled={wishlistBusy}
                    >
                        <TablerIcon
                            name={isWishlisted ? 'heart-filled' : 'heart'}
                            size={18}
                            color={isWishlisted ? '#0D614E' : '#0F172A'}
                        />
                    </TouchableOpacity>
                    {roundDiscountPercent(selectedVariant?.discount) > 0 && (
                        <View style={styles.discountOverlay} pointerEvents="none">
                            <LinearGradient
                                colors={['#15803D', '#22C55E']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={styles.discountOverlayFill}
                            />
                            <Text style={styles.discountOverlayText}>
                                {formatDiscountOff(selectedVariant.discount)}
                            </Text>
                        </View>
                    )}
                </View>

                <View style={styles.heroCard}>
                    <View style={styles.metaRow}>
                        {!!ProductData?.brand_name && (
                            <Text style={styles.brandName} numberOfLines={1}>
                                {ProductData.brand_name}
                            </Text>
                        )}
                        {rxRequired ? (
                            <View style={styles.rxBadge}>
                                <TablerIcon name="prescription" size={11} color="#B45309" />
                                <Text style={styles.rxText}>Rx</Text>
                            </View>
                        ) : null}
                        {ratingValue > 0 ? (
                            <View style={styles.ratingPill}>
                                <TablerIcon name="star-filled" size={10} color="#FFFFFF" />
                                <Text style={styles.ratingText}>
                                    {ratingValue.toFixed(1)}
                                </Text>
                            </View>
                        ) : null}
                        {reviewCount > 0 ? (
                            <Text style={styles.reviewCount}>
                                {reviewCount} {reviewCount === 1 ? 'rating' : 'ratings'}
                            </Text>
                        ) : null}
                    </View>

                    <Text style={styles.productName}>{ProductData?.name}</Text>

                    {!!(selectedVariant?.size || selectedVariant?.title) && (
                        // <Text style={styles.packLine} numberOfLines={1}>
                        //     {[selectedVariant?.title, selectedVariant?.size]
                        //         .filter(Boolean)
                        //         .join(' · ')}
                        //     {" "}
                        //     {selectedVariant?.weightage + " " + selectedVariant?.physical_state}
                        // </Text>

                        <Text style={styles.packLine} >
                            <Text style={styles.variantName}>
                                {[selectedVariant?.title,]
                                    .filter(Boolean)
                                    .join(' · ')
                                }
                            </Text>
                            {" "}
                            <Text style={styles.variantName}>
                                {[
                                    [selectedVariant?.size, selectedVariant?.weightage]
                                        .filter(Boolean)
                                        .join(''),
                                    selectedVariant?.physical_state?.toString()?.replace(/^./, (char: string) => char.toUpperCase()) || ''
                                    // selectedVariant?.physical_state,
                                ]
                                    .filter(Boolean)
                                    .map((item, index) => index === 0 ? `(${item})` : item)
                                    .join(' ')}
                            </Text>
                            {/* <Text style={styles.variantName}>
                                {[ selectedVariant?.size + "" + selectedVariant?.weightage, ".", selectedVariant?.physical_state]
                                    .filter(Boolean)
                                    .join(' ')}
                            </Text> */}
                        </Text>
                    )}

                    {!!shortDescription && (
                        <Text style={styles.shortDescription} numberOfLines={3}>
                            {shortDescription}
                        </Text>
                    )}

                    <View style={styles.priceRow}>
                        <View style={styles.priceLeft}>
                            <View style={styles.priceLine}>
                                <RupeeAmount
                                    value={selectedVariant?.selling_price}
                                    style={styles.sellingPrice}
                                    iconColor="#282C3F"
                                />
                                {Number(selectedVariant?.mrp) >
                                    Number(selectedVariant?.selling_price || 0) ? (
                                    <View style={styles.mrpWrap}>
                                        <Text style={styles.mrpPrefix}>MRP </Text>
                                        <RupeeAmount
                                            value={selectedVariant?.mrp}
                                            style={styles.mrpPrice}
                                            iconColor="#94969F"
                                        />
                                    </View>
                                ) : null}
                                {roundDiscountPercent(selectedVariant?.discount) > 0 ||
                                    saveAmount > 0 ? (
                                    <Text style={styles.discountInline}>
                                        (
                                        {roundDiscountPercent(selectedVariant?.discount) > 0
                                            ? formatDiscountOff(selectedVariant.discount)
                                            : formatDiscountOff(
                                                (saveAmount /
                                                    Math.max(
                                                        Number(selectedVariant?.mrp) || 1,
                                                        1,
                                                    )) *
                                                100,
                                            )}
                                        )
                                    </Text>
                                ) : null}
                            </View>
                            <Text style={styles.taxNote}>inclusive of all taxes</Text>
                            {isLowStock ? (
                                <View style={styles.hurryStrip}>
                                    <TablerIcon name="flame" size={14} color="#C2410C" />
                                    <Text style={styles.hurryText}>
                                        {lowstockText}
                                        {/* Hurry! Only {stockDisplay.qty} left at this price */}
                                    </Text>
                                </View>
                            ) : (
                                <View
                                    style={[
                                        styles.stockChip,
                                        { backgroundColor: stockDisplay.backgroundColor },
                                    ]}
                                >
                                    <View style={[styles.stockDot, { backgroundColor: stockDisplay.color }]} />
                                    <Text style={[styles.stockLabel, { color: stockDisplay.color }]}>
                                        {stockDisplay.label}
                                    </Text>
                                </View>
                            )}
                        </View>
                        {/* <View style={styles.qtyBlock}>
                            {inCart ? (
                                <>
                                    <Text style={styles.inCartBadge}>
                                        {cartQty} in cart
                                    </Text>
                                    <CompactQtyStepper
                                        quantity={cartQty}
                                        onIncrease={increaseQty}
                                        onDecrease={decreaseQty}
                                        disabled={isOutOfStock}
                                        maxQuantity={maxQty}
                                        minQuantity={0}
                                    />
                                </>
                            ) : (
                                <TouchableOpacity
                                    style={[
                                        styles.inlineAddBtn,
                                        (isOutOfStock || ctaBusy) && styles.btnDisabled,
                                    ]}
                                    onPress={() => handleAddToCart(false)}
                                    disabled={isOutOfStock || ctaBusy}
                                    activeOpacity={0.85}
                                >
                                    {addBusy ? (
                                        <ActivityIndicator size="small" color="#FFFFFF" />
                                    ) : (
                                        <>
                                            <TablerIcon
                                                name="shopping-cart"
                                                size={14}
                                                color="#FFFFFF"
                                            />
                                            <Text style={styles.inlineAddText}>
                                                {isOutOfStock ? 'Sold out' : 'Add to cart'}
                                            </Text>
                                        </>
                                    )}
                                </TouchableOpacity>
                            )}
                            {inCart &&
                                maxQty != null &&
                                maxQty > 0 &&
                                maxQty <= LOW_STOCK_THRESHOLD &&
                                cartQty >= maxQty ? (
                                <Text style={styles.qtyLimitNote}>
                                    {maxQty === 1
                                        ? 'Only 1 item available.'
                                        : `Only ${maxQty} items available.`}
                                </Text>
                            ) : null}
                        </View> */}
                    </View>

                    {saveAmount > 0 ? (
                        <View style={styles.offerStrip}>
                            <LinearGradient
                                pointerEvents="none"
                                colors={['#ECFDF5', '#D1FAE5']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.offerStripFill}
                            />
                            <View style={styles.offerIcon}>
                                <TablerIcon name="bolt" size={13} color="#15803D" />
                            </View>
                            <Text style={styles.offerText}>
                                You save {formatRupee(saveAmount)} on this pack
                            </Text>
                        </View>
                    ) : null}

                    {delivery_expection ? (
                        <View style={styles.deliveryRow}>
                            <View style={styles.deliveryIcon}>
                                <TablerIcon name="truck" size={14} color={Colors.primaryColor} />
                            </View>
                            <Text style={styles.deliveryText}>
                                {delivery_expection}{' '}

                            </Text>
                        </View>) : null}

                </View>
                {variants.length > 0 && (
                    <View style={styles.card}>
                        <View style={styles.sectionTitleRow}>
                            <Text style={styles.sectionHeader}>Select pack</Text>
                            {inCart ? (
                                <Text style={styles.inCartHint}>{cartQty} in cart</Text>
                            ) : null}
                        </View>
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.variantRow}
                        >
                            {variants.map((item: any) => {
                                const selected = selectedVariant?.id === item?.id;
                                const isBest = bestDealVariantId === item?.id;
                                const imageUri = resolveProductImageUri(item) || coverImageUri;
                                const weightLabel = [item?.weightage, (item?.physical_state?.toString()?.replace(/^./, (char: string) => char.toUpperCase()) || '')]
                                    .filter(Boolean)
                                    .join(' ');
                                const sizeLabel = String(item?.size || item?.title || 'Pack').trim();
                                return (
                                    <TouchableOpacity
                                        key={item?.id}
                                        activeOpacity={0.8}
                                        onPress={() => setSelectedVariant(item)}
                                        style={[
                                            styles.variantCard,
                                            selected && styles.variantCardSelected,
                                        ]}
                                    >
                                        {isBest ? (
                                            <View style={styles.bestPill}>
                                                <Text style={styles.bestPillText}>BEST</Text>
                                            </View>
                                        ) : null}
                                        {selected ? (
                                            <View style={styles.variantCheck}>
                                                <TablerIcon name="check" size={10} color="#FFFFFF" />
                                            </View>
                                        ) : null}
                                        <View style={styles.variantImageWrap}>
                                            {imageUri ? (
                                                <Image
                                                    source={{ uri: imageUri }}
                                                    style={styles.variantImage}
                                                    resizeMode="contain"
                                                />
                                            ) : (
                                                <View style={styles.variantImagePlaceholder}>
                                                    <TablerIcon name="package" size={22} color="#94A3B8" />
                                                </View>
                                            )}
                                        </View>

                                        {!!weightLabel && (
                                            <Text
                                                numberOfLines={1}
                                                style={[
                                                    styles.variantDetails,
                                                    selected && styles.variantDetailsSelected,
                                                ]}
                                            >
                                                {sizeLabel}{weightLabel}
                                            </Text>
                                        )}
                                        <RupeeAmount
                                            value={item?.selling_price}
                                            style={[
                                                // styles.variantPrice,
                                                selected && styles.variantPriceSelected,
                                            ]}
                                        />
                                    </TouchableOpacity>
                                );
                            })}
                        </ScrollView>
                    </View>
                )}
                <View style={styles.trustStrip}>

                    {/* <View style={styles.trustItem}>
                        <View style={[styles.trustIcon, { backgroundColor: '#E0F2FE' }]}>
                            <TablerIcon name="truck" size={15} color="#0369A1" />
                        </View>
                        <Text style={styles.trustText}>
                            {pack?.is_free_shipping ? 'Free delivery' : 'Fast delivery'}
                        </Text>
                    </View> */}
                    <View style={styles.trustDivider} />

                    <View style={styles.trustItem}>
                        <View style={[styles.trustIcon, { backgroundColor: '#FEF3C7' }]}>
                            <TablerIcon name="cash" size={15} color="#B45309" />
                        </View>
                        <Text style={styles.trustText}>
                            {pack?.pay_on_delivery ? 'COD available' : 'Online pay'}
                        </Text>
                    </View>
                    <View style={styles.trustDivider} />
                    <View style={styles.trustItem}>
                        <View style={[styles.trustIcon, { backgroundColor: '#EAF8F4' }]}>
                            {
                                pack?.is_returnable ? (
                                    <TablerIcon name="refresh" size={15} color={Colors.primaryColor} />
                                ) : (
                                    <TablerIcon name="circle-x" size={15} color={Colors.primaryColor} />
                                )
                            }
                        </View>
                        <Text style={styles.trustText}>
                            {pack?.returnable_days
                                ? `${pack.returnable_days}D return`
                                : pack?.is_returnable ? 'Easy returns' : 'Non-returnable'}
                        </Text>
                    </View>

                    <View style={styles.trustDivider} />
                    {!!expireLabel ? (
                        <>
                            <View style={styles.trustItem}>
                                <View style={[styles.trustIcon, { backgroundColor: '#FFF1F2' }]}>
                                    <TablerIcon name="calendar" size={15} color="#BE123C" />
                                </View>
                                <Text style={styles.trustText} numberOfLines={2}>
                                    {`Expires\n${expireLabel}`}
                                </Text>
                            </View>
                            <View style={styles.trustDivider} />
                        </>
                    ) : null}
                    <View style={styles.trustDivider} />
                    <TouchableOpacity
                        style={styles.priceInfoBtn}
                        activeOpacity={0.8}
                        onPress={() => setPriceInfoVisible(true)}
                        accessibilityRole="button"
                        accessibilityLabel="Price info"
                    >
                        <View style={styles.priceInfoBtnIcon}>
                            <TablerIcon name="currency-rupee" size={14} color="#FFFFFF" />
                        </View>
                        <Text style={styles.priceInfoBtnText} numberOfLines={1}>
                            Price info
                        </Text>
                    </TouchableOpacity>
                </View>

                {(highlightLines.length > 0 || !!fullDescription) && (
                    <View style={styles.card}>
                        {highlightLines.length > 0 ? (
                            <>
                                <SectionHeader title="Highlights" />
                                <View style={styles.highlightList}>
                                    {highlightLines.map((line, index) => (
                                        <View key={`hl-${index}`} style={styles.highlightRow}>
                                            <TablerIcon
                                                name="circle-check"
                                                size={14}
                                                color={Colors.primaryColor}
                                            />
                                            <Text style={styles.highlightText}>{line}</Text>
                                        </View>
                                    ))}
                                </View>
                            </>
                        ) : null}

                    </View>
                )}

                {aPlusBlocks.length > 0 && (
                    <View style={styles.card}>
                        <SectionHeader title="From the brand" />
                        {aPlusBlocks.map(block => (
                            <View key={block.id} style={styles.aPlusBlock}>
                                {!!block.imageUri && (
                                    <Image
                                        source={{ uri: block.imageUri }}
                                        style={styles.aPlusImage}
                                        resizeMode="cover"
                                    />
                                )}
                                {!!block.title && (
                                    <Text style={styles.aPlusTitle}>{block.title}</Text>
                                )}
                                {!!block.body && (
                                    <Text style={styles.aPlusBody}>{block.body}</Text>
                                )}
                            </View>
                        ))}
                    </View>
                )}

                {(specItems.length > 0 || accordionLinks.length > 0) && (
                    <View style={styles.card}>
                        <View style={styles.detailsHead}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.detailsTitle}>Product details</Text>
                                <Text style={styles.detailsSub}>
                                    {specItems.length > 0
                                        ? `${specItems.length} specifications`
                                        : 'Key information about this product'}
                                </Text>
                            </View>
                        </View>

                        {specItems.length > 0 ? (
                            <View style={styles.specGrid}>
                                {specItems.map((item, index) => (
                                    <View
                                        key={item.label}
                                        style={[
                                            styles.specCell,
                                            index % 2 === 0 && styles.specCellLeft,
                                        ]}
                                    >
                                        <Text style={styles.specLabel}>{item.label}</Text>
                                        <Text style={styles.specValue} numberOfLines={2}>
                                            {item.value}
                                        </Text>
                                    </View>
                                ))}
                            </View>
                        ) : null}

                        {accordionLinks.length > 0 ? (
                            <View style={specItems.length > 0 ? styles.accordionWrap : undefined}>
                                {accordionLinks.map((link, index) => {
                                    const open = expandedDetail === link.key;
                                    const body = getDetailBody(link.key);
                                    return (
                                        <ProductDetailAccordionRow
                                            key={`${link.key}:${String(link.preview || '')}`}
                                            icon={DETAIL_SHEET_META[link.key].icon}
                                            title={link.label}
                                            preview={link.preview}
                                            body={body}
                                            open={open}
                                            isLast={index === accordionLinks.length - 1}
                                            onToggle={() =>
                                                setExpandedDetail(open ? null : link.key)
                                            }
                                        />
                                    );
                                })}
                            </View>
                        ) : null}
                    </View>
                )}

                {Array.isArray(ReviewAll) && ReviewAll.length > 0 ? (
                    <View style={styles.card}>
                        <ReviewSection
                            navigation={props.navigation}
                            reviews={ReviewAll}
                            entityType="product"
                            variantId={String(varientID || '')}
                            title="Ratings & reviews"
                        />
                    </View>
                ) : null}

                {!!discoveryProductId && (
                    <>
                        <View
                            ref={purchaseAnchorRef}
                            onLayout={(event: LayoutChangeEvent) => {
                                if (event.nativeEvent.layout.y > 0) {
                                    productInfoEndYRef.current = event.nativeEvent.layout.y;
                                }
                                measureProductInfoEnd();
                            }}
                        >
                            {renderPurchaseBar('inline')}
                        </View>
                        <View
                            ref={discoveryRef}
                            style={styles.discoveryWrap}
                            onLayout={() => {
                                measureProductInfoEnd();
                            }}
                        >
                            <ProductDetailsDiscovery
                                productId={discoveryProductId}
                                navigation={props.navigation}
                                excludeVariantId={varientID}
                            />
                        </View>
                    </>
                )}

                <AyurmuniCloseCard variant="balance" style={styles.closeCard} />

                <View style={{ height: stickyBarVisible || !discoveryProductId ? 108 : 16 }} />
            </ScrollView>

            {stickyBarVisible ? renderPurchaseBar('sticky') : null}

            <Modal
                visible={priceInfoVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setPriceInfoVisible(false)}
            >
                <Pressable
                    style={styles.priceInfoOverlay}
                    onPress={() => setPriceInfoVisible(false)}
                >
                    <Pressable
                        style={styles.priceInfoCard}
                        onPress={e => e.stopPropagation()}
                    >
                        <View style={styles.priceInfoHeader}>
                            <Text style={styles.priceInfoTitle}>Price info</Text>
                            <TouchableOpacity
                                onPress={() => setPriceInfoVisible(false)}
                                hitSlop={8}
                                accessibilityRole="button"
                                accessibilityLabel="Close price info"
                            >
                                <TablerIcon name="x" size={18} color="#64748B" />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.priceInfoRow}>
                            <Text style={styles.priceInfoLabel}>Selling price</Text>
                            <RupeeAmount
                                value={packSelling}
                                style={styles.priceInfoValue}
                            />
                        </View>
                        {packMrp > 0 ? (
                            <View style={styles.priceInfoRow}>
                                <Text style={styles.priceInfoLabel}>MRP</Text>
                                <RupeeAmount
                                    value={packMrp}
                                    style={styles.priceInfoValue}
                                />
                            </View>
                        ) : null}
                        {packDiscountPct > 0 ? (
                            <View style={styles.priceInfoRow}>
                                <Text style={styles.priceInfoLabel}>Discount</Text>
                                <Text style={styles.priceInfoValue}>
                                    {formatDiscountOff(packDiscountPct)}
                                </Text>
                            </View>
                        ) : null}
                        {packSave > 0 ? (
                            <View style={styles.priceInfoRow}>
                                <Text style={styles.priceInfoLabel}>You save</Text>
                                <RupeeAmount
                                    value={packSave}
                                    style={styles.priceInfoSave}
                                />
                            </View>
                        ) : null}
                        <View style={styles.priceInfoRow}>
                            <Text style={styles.priceInfoLabel}>Taxes</Text>
                            <Text style={styles.priceInfoValue}>
                                {packGstPercent > 0
                                    ? `Inclusive of all taxes (GST ${packGstPercent}%)`
                                    : 'Inclusive of all taxes'}
                            </Text>
                        </View>

                        <Text style={styles.priceInfoNote}>
                            MRP may vary by batch. Any additional charges will be shown at checkout before purchase
                        </Text>
                    </Pressable>
                </Pressable>
            </Modal>
        </SafeAreaView>
    );
};

export default ProductDetails;

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: Colors.background
        // backgroundColor: '#F4F7F6' 
    },
    scrollContent: { paddingBottom: 8 },
    discoveryWrap: {
        marginTop: 6,
        marginHorizontal: -4,
        gap: 2,
    },

    galleryWrap: {
        backgroundColor: '#FFFFFF',
        position: 'relative',
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#EEF2F0',
    },
    discountOverlay: {
        position: 'absolute',
        left: 0,
        top: 15,
        minHeight: 26,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderTopRightRadius: 8,
        borderBottomRightRadius: 8,
        overflow: 'hidden',
        justifyContent: 'center',
        zIndex: 4,
    },
    discountOverlayFill: {
        ...StyleSheet.absoluteFillObject,
        borderTopRightRadius: 8,
        borderBottomRightRadius: 8,
    },
    discountOverlayText: {
        color: '#FFFFFF',
        fontSize: 11,
        lineHeight: 15,
        fontFamily: Fonts.PoppinsSemiBold,
        letterSpacing: 0.3,
        includeFontPadding: false,
    },
    wishFab: {
        position: 'absolute',
        top: 12,
        right: 12,
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 5,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.12,
        shadowRadius: 4,
        elevation: 4,
    },

    heroCard: {
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 14,
        paddingTop: 10,
        paddingBottom: 12,
    },
    card: {
        backgroundColor: '#FFFFFF',
        marginTop: 6,
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    sectionTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    sectionHeader: {
        fontSize: 13,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
        marginBottom: 8,
        includeFontPadding: false,
    },
    inCartHint: {
        fontSize: 11,
        fontFamily: Fonts.PoppinsMedium,
        color: Colors.primaryColor,
        marginBottom: 8,
    },
    qtyBlock: {
        alignItems: 'flex-end',
        gap: 6,
    },
    inCartBadge: {
        fontSize: 11,
        color: Colors.primaryColor,
        fontFamily: Fonts.PoppinsSemiBold,
        backgroundColor: '#E8F3EF',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
        overflow: 'hidden',
    },

    detailsHead: {
        marginBottom: 10,
    },
    detailsTitle: {
        fontSize: 14,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
        includeFontPadding: false,
    },
    detailsSub: {
        marginTop: 1,
        fontSize: 11,
        fontFamily: Fonts.PoppinsMedium,
        color: '#64748B',
    },
    specGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        borderWidth: 1,
        borderColor: '#EEF2F0',
        borderRadius: 12,
        overflow: 'hidden',
        backgroundColor: '#F8FAF9',
    },
    specCell: {
        width: '50%',
        paddingHorizontal: 10,
        paddingVertical: 9,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#EEF2F0',
    },
    specCellLeft: {
        borderRightWidth: StyleSheet.hairlineWidth,
        borderRightColor: '#EEF2F0',
    },
    specLabel: {
        fontSize: 10,
        fontFamily: Fonts.PoppinsMedium,
        color: '#64748B',
        marginBottom: 2,
        includeFontPadding: false,
    },
    specValue: {
        fontSize: 12,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
        lineHeight: 16,
    },
    accordionWrap: {
        marginTop: 8,
    },
    accordionItem: {
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#EEF2F0',
    },
    accordionItemLast: {
        borderBottomWidth: 0,
    },
    accordionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        gap: 8,
    },
    accordionCopy: {
        flex: 1,
        minWidth: 0,
    },
    accordionPreviewWrap: {
        position: 'relative',
    },
    accordionMeasure: {
        position: 'absolute',
        opacity: 0,
        left: 0,
        right: 0,
        zIndex: -1,
    },
    accordionBody: {
        paddingLeft: 36,
        paddingRight: 4,
        paddingBottom: 10,
        fontSize: 12,
        lineHeight: 18,
        color: '#475569',
        fontFamily: Fonts.PoppinsRegular,
    },

    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 4,
        flexWrap: 'wrap',
    },
    brandName: {
        fontSize: 11,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#64748B',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        flexShrink: 1,
    },
    rxBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        backgroundColor: '#FEF3C7',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    rxText: {
        fontSize: 10,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#B45309',
    },
    ratingPill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#15803D',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
        gap: 3,
    },
    ratingText: {
        fontSize: 11,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#FFF',
        includeFontPadding: false,
    },
    reviewCount: {
        fontSize: 11,
        fontFamily: Fonts.PoppinsMedium,
        color: '#64748B',
    },
    productName: {
        fontSize: 16,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
        lineHeight: 22,
        marginBottom: 2,
    },
    packLine: {
        fontSize: 12,
        fontFamily: Fonts.PoppinsMedium,
        color: '#64748B',
        marginBottom: 4,
    },
    shortDescription: {
        fontSize: 12,
        fontFamily: Fonts.PoppinsRegular,
        color: '#64748B',
        lineHeight: 17,
        marginBottom: 8,
    },
    description: {
        fontSize: 12,
        fontFamily: Fonts.PoppinsRegular,
        color: '#475569',
        lineHeight: 18,
    },
    readMore: {
        marginTop: 4,
        fontSize: 12,
        fontFamily: Fonts.PoppinsSemiBold,
        color: Colors.primaryColor,
    },
    highlightList: { gap: 6 },
    highlightRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
    },
    highlightText: {
        flex: 1,
        fontSize: 12,
        lineHeight: 14,
        color: '#334155',
        fontFamily: Fonts.PoppinsRegular,
    },
    aboutBlock: {
        marginTop: 10,
        paddingTop: 10,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#E2E8F0',
    },
    aPlusBlock: { marginBottom: 10 },
    aPlusImage: {
        width: '100%',
        height: 150,
        borderRadius: 10,
        backgroundColor: '#F1F5F9',
        marginBottom: 8,
    },
    aPlusTitle: {
        fontSize: 13,
        color: '#0F172A',
        fontFamily: Fonts.PoppinsSemiBold,
        marginBottom: 2,
    },
    aPlusBody: {
        fontSize: 12,
        lineHeight: 18,
        color: '#475569',
        fontFamily: Fonts.PoppinsRegular,
    },

    priceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    priceLeft: { flex: 1 },
    priceLine: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 6,
    },
    sellingPrice: {
        fontSize: 22,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#282C3F',
        includeFontPadding: false,
    },
    specialLabel: {
        fontSize: 12,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#FF3F6C',
        includeFontPadding: false,
        marginBottom: 2,
    },
    specialRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginBottom: 2,
    },
    mrpWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        marginLeft: 6,
    },
    mrpPrefix: {
        fontSize: 12,
        fontFamily: Fonts.PoppinsRegular,
        color: '#94969F',
        includeFontPadding: false,
    },
    mrpPrice: {
        fontSize: 12,
        fontFamily: Fonts.PoppinsRegular,
        color: '#94969F',
        textDecorationLine: 'line-through',
        includeFontPadding: false,
    },
    discountInline: {
        fontSize: 14,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#FF3F6C',
        marginLeft: 4,
    },
    taxNote: {
        marginTop: 4,
        fontSize: 11,
        color: '#94969F',
        fontFamily: Fonts.PoppinsRegular,
    },
    offerStrip: {
        marginTop: 10,
        minHeight: 38,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#BBF7D0',
        overflow: 'hidden',
        backgroundColor: '#ECFDF5',
    },
    offerStripFill: {
        ...StyleSheet.absoluteFillObject,
        borderRadius: 10,
    },
    offerIcon: {
        width: 22,
        height: 22,
        borderRadius: 11,
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1,
    },
    offerText: {
        flex: 1,
        minWidth: 0,
        zIndex: 1,
        fontSize: 12,
        lineHeight: 16,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#15803D',
        includeFontPadding: false,
    },
    hurryStrip: {
        marginTop: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        alignSelf: 'flex-start',
        backgroundColor: '#FFF7ED',
        paddingHorizontal: 8,
        paddingVertical: 5,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#FED7AA',
    },
    hurryText: {
        fontSize: 11,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#C2410C',
        includeFontPadding: false,
    },
    deliveryRow: {
        marginTop: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 8,
    },
    deliveryIcon: {
        width: 26,
        height: 26,
        borderRadius: 13,
        backgroundColor: '#EAF8F4',
        alignItems: 'center',
        justifyContent: 'center',
    },
    deliveryText: {
        flex: 1,
        fontSize: 12,
        fontFamily: Fonts.PoppinsMedium,
        color: '#475569',
        includeFontPadding: false,
    },
    deliveryStrong: {
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
    },
    freeTag: {
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 5,
    },
    freeTagText: {
        fontSize: 10,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#15803D',
    },
    stockChip: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: 5,
        marginTop: 8,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
    },
    stockDot: { width: 6, height: 6, borderRadius: 3 },
    stockLabel: {
        fontSize: 11,
        fontFamily: Fonts.PoppinsSemiBold,
        includeFontPadding: false,
    },

    qtyStepper: {
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 8,
        backgroundColor: Colors.primaryColor,
        overflow: 'hidden',
        height: 34,
        minWidth: 86,
    },
    qtyStepperDisabled: {
        backgroundColor: '#94A3B8',
    },
    qtyBtn: {
        width: 28,
        height: 34,
        alignItems: 'center',
        justifyContent: 'center',
    },
    qtyBtnMuted: {
        opacity: 0.45,
    },
    qtyLimitNote: {
        marginTop: 6,
        fontSize: 11,
        lineHeight: 15,
        color: '#B91C1C',
        fontFamily: Fonts.PoppinsMedium,
        textAlign: 'right',
    },
    qtyValue: {
        minWidth: 22,
        textAlign: 'center',
        fontSize: 13,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#FFFFFF',
        includeFontPadding: false,
    },
    qtyStepperLarge: {
        height: 46,
        borderRadius: 12,
        justifyContent: 'space-between',
    },
    qtyBtnLarge: {
        width: 40,
        height: 46,
    },
    qtyValueLarge: {
        flex: 1,
        fontSize: 15,
    },
    inlineAddBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        height: 34,
        paddingHorizontal: 12,
        borderRadius: 8,
        backgroundColor: Colors.primaryColor,
    },
    inlineAddText: {
        fontSize: 12,
        lineHeight: 16,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#FFFFFF',
        includeFontPadding: false,
    },
    stickyStepperWrap: {
        flex: 1,
    },

    closeCard: {
        marginTop: 18,
        marginBottom: 8,
        marginHorizontal: 14,
    },
    trustStrip: {
        marginTop: 6,
        backgroundColor: '#FFFFFF',
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 8,
    },
    trustItem: {
        flex: 1,
        alignItems: 'center',
        gap: 4,
    },
    trustIcon: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: '#EAF8F4',
        alignItems: 'center',
        justifyContent: 'center',
    },
    trustText: {
        fontSize: 10,
        color: '#334155',
        fontFamily: Fonts.PoppinsMedium,
        textAlign: 'center',
    },
    priceInfoBtn: {
        // flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        minHeight: 34,
        paddingHorizontal: 5,
        paddingVertical: 5,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: Colors.primaryColor,
        backgroundColor: '#EAF8F4',
    },
    priceInfoBtnIcon: {
        width: 20,
        height: 20,
        borderRadius: 10,
        backgroundColor: Colors.primaryColor,
        alignItems: 'center',
        justifyContent: 'center',
    },
    priceInfoBtnText: {
        fontSize: 11,
        lineHeight: 15,
        color: Colors.primaryColor,
        fontFamily: Fonts.PoppinsSemiBold,
    },
    trustDivider: {
        width: StyleSheet.hairlineWidth,
        height: 28,
        backgroundColor: '#E2E8F0',
    },
    priceInfoOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        justifyContent: 'center',
        paddingHorizontal: 24,
    },
    priceInfoCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        paddingHorizontal: 16,
        paddingTop: 14,
        paddingBottom: 16,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    priceInfoHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    priceInfoTitle: {
        fontSize: 16,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
    },
    priceInfoRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 12,
        paddingVertical: 7,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#E2E8F0',
    },
    priceInfoLabel: {
        flexShrink: 0,
        fontSize: 13,
        fontFamily: Fonts.PoppinsMedium,
        color: '#64748B',
    },
    priceInfoValue: {
        flex: 1,
        textAlign: 'right',
        fontSize: 13,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
    },
    priceInfoSave: {
        flex: 1,
        textAlign: 'right',
        fontSize: 13,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#15803D',
    },
    priceInfoNote: {
        marginTop: 12,
        fontSize: 12,
        lineHeight: 18,
        fontFamily: Fonts.PoppinsRegular,
        color: '#475569',
    },

    variantRow: { paddingVertical: 2, gap: 10, paddingRight: 4 },
    variantCard: {
        width: 112,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingHorizontal: 8,
        paddingTop: 14,
        paddingBottom: 10,
        backgroundColor: '#FFFFFF',
        overflow: 'hidden',
        alignItems: 'center',
    },
    variantCardSelected: {
        backgroundColor: '#F0FBF7',
        borderColor: Colors.primaryColor,
        borderWidth: 1.5,
    },
    variantImageWrap: {
        width: '100%',
        height: 50,
        borderRadius: 12,
        backgroundColor: '#F8FAFC',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 8,
        overflow: 'hidden',
    },
    variantImage: {
        width: '100%',
        height: '100%',
    },
    variantImagePlaceholder: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    bestPill: {
        position: 'absolute',
        top: 0,
        left: 0,
        backgroundColor: '#F59E0B',
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderBottomRightRadius: 8,
        zIndex: 2,
    },
    bestPillText: {
        fontSize: 8,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#FFFFFF',
        letterSpacing: 0.3,
    },
    variantCheck: {
        position: 'absolute',
        top: 4,
        right: 4,
        width: 16,
        height: 16,
        borderRadius: 8,
        backgroundColor: Colors.primaryColor,
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 2,
    },
    variantName: {
        fontSize: 12,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#1E293B',
    },
    variantNameSelected: {
        color: Colors.primaryColor,
    },
    variantDetails: {
        marginTop: 2,
        fontSize: 10,
        fontFamily: Fonts.PoppinsMedium,
        color: '#64748B',
        textAlign: 'center',
        width: '100%',
    },
    variantDetailsSelected: {
        color: '#3D7A6C',
    },
    variantPrice: {
        marginTop: 6,
        fontSize: 13,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
    },
    variantPriceSelected: {
        color: Colors.primaryColor,
    },
    variantOff: {
        marginTop: 1,
        fontSize: 10,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#16A34A',
    },
    variantOffSelected: {
        color: '#15803D',
    },

    detailIconWrap: {
        width: 28,
        height: 28,
        borderRadius: 8,
        backgroundColor: '#EAF8F4',
        alignItems: 'center',
        justifyContent: 'center',
    },
    detailLinkTitle: {
        fontSize: 13,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
    },
    detailLinkPreview: {
        marginTop: 1,
        fontSize: 11,
        fontFamily: Fonts.PoppinsRegular,
        color: '#94A3B8',
    },

    stickyBar: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: '#FFFFFF',
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#E2E8F0',
        paddingHorizontal: 12,
        paddingTop: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.06,
        shadowRadius: 6,
        elevation: 10,
    },
    inlinePurchaseBar: {
        backgroundColor: '#FFFFFF',
        borderTopWidth: StyleSheet.hairlineWidth,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderColor: '#E2E8F0',
        paddingHorizontal: 12,
        paddingTop: 10,
        paddingBottom: 10,
        marginTop: 8,
        marginBottom: 4,
    },
    stickyRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    stickyPriceBox: {
        minWidth: 72,
        marginRight: 2,
    },
    stickyPrice: {
        fontSize: 16,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#0F172A',
        includeFontPadding: false,
    },
    stickySave: {
        fontSize: 10,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#16A34A',
        includeFontPadding: false,
    },
    stickyHint: {
        fontSize: 10,
        fontFamily: Fonts.PoppinsMedium,
        color: Colors.primaryColor,
        includeFontPadding: false,
    },
    secondaryBtn: {
        flex: 1,
        height: 46,
        borderRadius: 12,
        borderWidth: 1.4,
        borderColor: Colors.primaryColor,
        backgroundColor: '#FFFFFF',
        justifyContent: 'center',
        alignItems: 'center',
    },
    secondaryBtnText: {
        fontSize: 13,
        fontFamily: Fonts.PoppinsSemiBold,
        color: Colors.primaryColor,
    },
    ctaInner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    primaryBtnWrap: {
        flex: 1.15,
        borderRadius: 12,
        overflow: 'hidden',
    },
    primaryBtn: {
        height: 46,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    primaryBtnDisabled: { backgroundColor: '#6c9180' },
    primaryBtnText: {
        fontSize: 14,
        fontFamily: Fonts.PoppinsSemiBold,
        color: '#FFFFFF',
    },
    btnDisabled: { opacity: 0.55 },
});