
// /**
//  * Online flow:
//  * 1) Place prepaid order (API)
//  * 2) Clear placing loader, then open Razorpay SDK quickly
//  * 3) Verify payment
//  */
// export const useProductOnlinePayment = () => {
//   const [isPaying, setIsPaying] = useState(false);
//   const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
//   const paymentStartedRef = useRef(false);

//         const contactNumber = String(
//           customerInfo?.phone_number ??
//           address?.phone_number ??
//           address?.phone ??
//           '',
//         ).replace(/\D/g, '');
//         const customerName =
//           customerInfo?.first_name ??
//           customerInfo?.full_name ??
//           address?.name ??
//           'AyurMuni Customer';

//         // Stop button/loader BEFORE opening SDK — otherwise UI stays stuck
//         // on loading if the native sheet is slow or fails to present.
//         setIsPaying(false);

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { showSuccessToast } from '../config/Key';
import { paymentErrorText } from '../utils/paymentErrorText';
import { Colors } from '../common/Colors';
import {
  toApiPaymentGateway,
  type PaymentGateway,
} from '../config/paymentGateways';
import {
  isRazorpayUserCancelled,
  openRazorpayPayment,
  pickRazorpayKey,
  toRazorpayPaise,
} from '../services/RazorpayService';
import {
  buildIciciVerifyPayload,
  isPayphiNativeLinked,
  isPayphiUserCancelled,
  openPayphiPayment,
  parsePayphiAppInfo,
  parsePayphiPaymentRequest,
  resolveIciciMerchantTxnNo,
} from '../services/PayphiService';
import {
  buildCashfreeVerifyPayload,
  clearCashfreePending,
  enrichCashfreeVerifyPayload,
  harvestCashfreeGateway,
  openCashfreePayment,
  resolveCashfreeCheckout,
  resolveCashfreeCfPaymentId,
  saveCashfreePending,
  verifyCashfreeUntilSettled,
} from '../services/CashfreeService';
import * as _ORDER_SERVICES from '../services/OrderService';
import {
  buildFreeOrderVerifyBody,
  buildPrepaidOrderPayload,
  getVerifiedOrderResult,
  isFreePrepaidOrder,
  isPaymentAlreadyVerified,
  isPrepaidVerifyAcceptable,
  orderPayableAmount,
  OrderCartLine,
} from '../utils/orderPayload';
import { cartItemsLeftOutForStock, formatOrderStockError } from '../utils/productStockUtils';

type CartLine = OrderCartLine & {
  variant_id: string | number;
  quantity: number;
  price: number;
  name?: string;
  discount?: number;
  source?: 'cart' | 'prescribed';
};

type OnlinePaymentArgs = {
  cartItems: CartLine[];
  address: any;
  customerInfo?: any;
  shippingFee: number;
  codCharges?: number;
  shippingMethod?: 'STD' | 'EXPRESS';
  coupon_code?: string;
  /** Local UI discount only — not sent on place-order */
  couponDiscount?: number;
  prepaidAmount?: number;
  /** cashfree | razorpay | icici — sent as payment_gateway on POST /order/ */
  gateway?: PaymentGateway;
  onCouponRejected?: () => void;
  /** Place-order rejected some cart lines as unavailable. Caller drops them. */
  onUnavailableItems?: (response: any) => void;
  onSuccess: (
    orderResult: any,
    orderedCartItems: Array<{
      variant_id: string;
      quantity: number;
      source?: 'cart' | 'prescribed';
    }>,
  ) => void;
};

/** Merge top-level + data + nested payment — Razorpay/ICICI fields can live in any of these. */
const pickPaymentData = (orderResponse: any) => {
  if (!orderResponse || typeof orderResponse !== 'object') return null;

  const data =
    orderResponse.data && typeof orderResponse.data === 'object'
      ? orderResponse.data
      : {};
  const nestedPayment =
    (data.payment && typeof data.payment === 'object' && data.payment) ||
    (orderResponse.payment &&
      typeof orderResponse.payment === 'object' &&
      orderResponse.payment) ||
    (data.order?.payment &&
      typeof data.order.payment === 'object' &&
      data.order.payment) ||
    {};

  // Do NOT spread `data.order` over payment fields — nested order often omits
  // amount / payment_id / gateway_order_id and wiped them (ICICI SDK never opened).
  const merged = {
    ...orderResponse,
    ...data,
    ...nestedPayment,
  };

  // Keep order entity available without clobbering payment keys
  if (data.order && typeof data.order === 'object') {
    merged.order = data.order;
  }
  if (data.icici && typeof data.icici === 'object') {
    merged.icici = data.icici;
  }
  if (data.summary && typeof data.summary === 'object') {
    merged.summary = data.summary;
  }

  return merged;
};

const pickRazorpayOrderId = (paymentData: any): string => {
  // Never fall back to app `order_id` (UUID) — Razorpay needs order_xxxxx
  const candidates = [
    paymentData?.razorpay_order_id,
    paymentData?.razorpayOrderId,
    paymentData?.rzp_order_id,
    paymentData?.gateway_order_id,
    paymentData?.checkout?.razorpay_order_id,
    paymentData?.checkout?.order_id,
  ];
  for (const value of candidates) {
    const id = String(value ?? '').trim();
    if (id) return id;
  }
  return '';
};

const verifySucceeded = (response: any) =>
  Boolean(response?.success) || isPaymentAlreadyVerified(response);

/**
 * Online flow:
 * 1) Place prepaid order with selected payment_gateway
 * 2) Open Cashfree / Razorpay / ICICI PayPhi SDK
 * 3) Verify payment
 */
export const useProductOnlinePayment = () => {
  const [isPaying, setIsPaying] = useState(false);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const paymentStartedRef = useRef(false);
  /** True while the native gateway is open. App resume should show verification. */
  const gatewayOpenRef = useRef(false);
  const leftAppDuringGatewayRef = useRef(false);

  useEffect(() => {
    const sub = AppState.addEventListener('change', next => {
      if (!gatewayOpenRef.current) return;
      if (next === 'background' || next === 'inactive') {
        leftAppDuringGatewayRef.current = true;
        return;
      }
      if (next === 'active' && leftAppDuringGatewayRef.current) {
        setIsVerifyingPayment(true);
      }
    });
    return () => sub.remove();
  }, []);

  const payOnline = useCallback(
    async ({
      cartItems,
      address,
      customerInfo = {},
      shippingFee,
      codCharges = 0,
      shippingMethod = 'STD',
      coupon_code,
      couponDiscount,
      prepaidAmount,
      gateway = 'cashfree',
      onCouponRejected,
      onUnavailableItems,
      onSuccess,
    }: OnlinePaymentArgs) => {
      if (isPaying || paymentStartedRef.current) return;

      if (!address?.id) {
        showSuccessToast('Please select a delivery address', 'error');
        return;
      }
      if (!cartItems.length) {
        showSuccessToast('Cart is empty', 'error');
        return;
      }
      if (cartItems.some(item => !(item.cart_item_id ?? item.id))) {
        showSuccessToast('Cart item id missing. Please refresh cart.', 'error');
        return;
      }
      const subtotal = cartItems.reduce(
        (sum, item) => sum + Number(item.price) * Number(item.quantity),
        0,
      );
      const payableAmount = Math.round(
        prepaidAmount ??
        Math.max(0, subtotal + (Number(shippingFee) || 0) - (Number(couponDiscount) || 0)),
      );

      const showVerification = () => {
        setIsVerifyingPayment(true);
      };
      const stopVerification = () => {
        gatewayOpenRef.current = false;
        leftAppDuringGatewayRef.current = false;
        setIsVerifyingPayment(false);
      };
      const armGatewayReturn = () => {
        leftAppDuringGatewayRef.current = false;
        gatewayOpenRef.current = true;
      };

      try {
        setIsPaying(true);
        paymentStartedRef.current = true;

        // POST /order/ — include payment_gateway (e.g. "cashfree")
        const apiGateway = toApiPaymentGateway(gateway);
        const placePayload = buildPrepaidOrderPayload({
          delivery_address_id: address.id,
          cartItems,
          shipping_charges: shippingFee,
          cod_charges: 0,
          shipping_method: shippingMethod,
          prepaid_amount: payableAmount,
          coupon_code,
          payment_gateway: apiGateway,
        });
        delete (placePayload as any).payment_method;
        placePayload.payment_gateway = apiGateway;

        let activeItems = cartItems;
        let activeAmount = payableAmount;
        let orderResponse = await _ORDER_SERVICES.place_order_API(
          placePayload,
        );
        let toldStock = false;

        for (let attempt = 0; attempt < 4 && !orderResponse?.success; attempt += 1) {
          const rejected = cartItemsLeftOutForStock(orderResponse, activeItems);
          if (!rejected.length) break;

          const removed = activeItems.filter((item: any) =>
            rejected.includes(String(item.cart_item_id || item.id || '')),
          );
          const kept = activeItems.filter(
            (item: any) =>
              !rejected.includes(String(item.cart_item_id || item.id || '')),
          );
          onUnavailableItems?.(orderResponse);
          if (!kept.length) {
            if (!toldStock) showSuccessToast('Out of stock', 'error');
            return;
          }

          const removedValue = removed.reduce(
            (sum: number, item: any) =>
              sum + Number(item.price || 0) * Number(item.quantity || 0),
            0,
          );
          activeItems = kept;
          activeAmount = Math.max(0, Math.round(activeAmount - removedValue));
          const nextPayload = buildPrepaidOrderPayload({
            delivery_address_id: address.id,
            cartItems: activeItems,
            shipping_charges: shippingFee,
            cod_charges: 0,
            shipping_method: shippingMethod,
            prepaid_amount: activeAmount,
            coupon_code,
            payment_gateway: apiGateway,
          });
          delete (nextPayload as any).payment_method;
          nextPayload.payment_gateway = apiGateway;
          orderResponse = await _ORDER_SERVICES.place_order_API(nextPayload);
        }

        if (!orderResponse?.success) {
          const failMsg = String(
            orderResponse?.message ||
            orderResponse?.data?.message ||
            orderResponse?.data?.detail ||
            'Order failed',
          );
          const lower = failMsg.toLowerCase();
          const productMissing =
            lower.includes('product not found') ||
            lower.includes('product_not_found') ||
            orderResponse?.status === 404;

          // Coupon often causes "Product not found" when it doesn't match cart products
          if (coupon_code && (productMissing || lower.includes('coupon') || lower.includes('matching product') || lower.includes('does not apply'))) {
            console.warn('[PAY] place-order failed with coupon — retry without coupon', {
              coupon_code,
              message: failMsg,
              data: orderResponse?.data,
            });
            onCouponRejected?.();
            const retryPayload = buildPrepaidOrderPayload({
              delivery_address_id: address.id,
              cartItems: activeItems,
              shipping_charges: shippingFee,
              cod_charges: 0,
              shipping_method: shippingMethod,
              prepaid_amount: activeAmount,
              payment_gateway: apiGateway,
            });
            delete (retryPayload as any).payment_method;
            retryPayload.payment_gateway = apiGateway;
            orderResponse = await _ORDER_SERVICES.place_order_API(retryPayload);
            console.log('ONLINE_ORDER_RETRY_NO_COUPON =>', orderResponse);
            if (!orderResponse?.success) {
              const retryMsg = String(
                orderResponse?.message ||
                orderResponse?.data?.message ||
                failMsg,
              );
              showSuccessToast(
                formatOrderStockError(retryMsg) || 'Order failed',
                'error',
              );
              return;
            }
            // success on retry — continue with payment below
          } else {
            showSuccessToast(
              formatOrderStockError(failMsg) || failMsg,
              'error',
            );
            return;
          }
        }

        const paymentData = pickPaymentData(orderResponse);

        const contactNumber = String(
          customerInfo?.phone_number ??
          customerInfo?.mobile ??
          address?.phone_number ??
          address?.phone ??
          '',
        ).replace(/\D/g, '');
        const customerName = String(
          customerInfo?.first_name ??
          customerInfo?.full_name ??
          address?.full_name ??
          address?.name ??
          'AyurMuni Customer',
        );
        const customerEmail = String(
          customerInfo?.email ?? address?.email ?? 'customer@ayurmuni.com',
        );

        const finishSuccess = (verifyResponse: any, extra: Record<string, any> = {}) => {
          showSuccessToast('Payment Successful', 'success');
          onSuccess(
            getVerifiedOrderResult(verifyResponse) ?? {
              ...paymentData,
              ...extra,
              payment_status: 'paid',
            },
            activeItems.map((item: any) => ({
              id: item.id,
              cart_item_id: item.id ?? item.cart_item_id,
              variant_id: String(item.variant_id),
              quantity: Number(item.quantity),
              name: item.name,
              image: item.image,
              price: item.price,
              source: item.source,
            })),
          );
        };

        const orderedLines = activeItems.map((item: any) => ({
          id: item.id,
          cart_item_id: item.id ?? item.cart_item_id,
          variant_id: String(item.variant_id),
          quantity: Number(item.quantity),
          name: item.name,
          image: item.image,
          price: item.price,
          source: item.source,
        }));

        // ₹0 order: verify the free_ id, then confirm. Do not open a gateway.
        if (isFreePrepaidOrder(orderResponse, paymentData)) {
          const verifyBody = buildFreeOrderVerifyBody(paymentData);
          let verifyResponse: any = null;
          if (verifyBody.payment_id || verifyBody.gateway_order_id) {
            try {
              verifyResponse = await _ORDER_SERVICES.verifyOrderPayment(verifyBody);
            } catch (verifyError: any) {
              verifyResponse =
                verifyError?.response ?? verifyError?.data ?? verifyError;
            }
            if (
              verifyResponse &&
              !verifySucceeded(verifyResponse) &&
              !isPaymentAlreadyVerified(verifyResponse)
            ) {
              showSuccessToast(
                verifyResponse?.message || 'Payment verification failed',
                'error',
              );
              return;
            }
          }
          const placed =
            getVerifiedOrderResult(verifyResponse) ??
            getVerifiedOrderResult(orderResponse) ??
            paymentData;
          const payable = orderPayableAmount({
            ...placed,
            payment_required: false,
            prepaid_amount: placed?.prepaid_amount ?? payableAmount,
          });
          showSuccessToast('Order placed', 'success');
          onSuccess(
            {
              ...placed,
              payment_status: placed?.payment_status || 'paid',
              payment_required: false,
              confirmed: true,
              total_payable_amount: payable,
              prepaid_amount: payable,
            },
            orderedLines,
          );
          return;
        }

        // ── ICICI PayPhi — only when user selected ICICI (never on Razorpay) ─
        if (apiGateway === 'icici') {
          const appInfo = parsePayphiAppInfo(paymentData);
          const payRequest = parsePayphiPaymentRequest(paymentData, {
            amount: payableAmount,
            customerName,
            customerEmail:
              customerEmail && customerEmail.includes('@')
                ? customerEmail
                : 'customer@ayurmuni.com',
            customerMobile: contactNumber
              ? contactNumber.slice(-10)
              : undefined,
          });

          console.warn('[PAY] icici product start', {
            payment_id: paymentData?.payment_id,
            gateway_order_id: paymentData?.gateway_order_id,
            amount: paymentData?.amount ?? payableAmount,
            merchantId: appInfo?.merchantId,
            appId: appInfo?.appId,
            merchantTxnNo: payRequest?.merchantTxnNo,
            hasIciciBlock: Boolean(paymentData?.icici),
            nativeLinked: isPayphiNativeLinked(),
            hasAppInfo: Boolean(appInfo),
            hasPayRequest: Boolean(payRequest),
          });

          // Clear loader before native sheet so UI is not stuck if SDK is slow
          setIsPaying(false);
          armGatewayReturn();

          let nativeOpenFailed: any = null;
          if (isPayphiNativeLinked() && appInfo && payRequest) {
            try {
              const payphiResult = await openPayphiPayment(appInfo, payRequest);
              console.warn('[PAY] icici product native', payphiResult);

              if (
                isPayphiUserCancelled(payphiResult) ||
                payphiResult.status === 'cancelled'
              ) {
                console.warn('[PAY] icici cancelled', payphiResult);
                stopVerification();
                showSuccessToast('Payment not completed', 'error');
                return;
              }
              if (payphiResult.status === 'failed') {
                console.warn('[PAY] icici failed', payphiResult);
                stopVerification();
                showSuccessToast(
                  payphiResult.message || String(payphiResult.raw ?? ''),
                  'error',
                );
                return;
              }

              showVerification();

              const merchantTxnNo = resolveIciciMerchantTxnNo(
                paymentData,
                payphiResult.gatewayOrderId || payRequest.merchantTxnNo,
              );
              if (!paymentData?.payment_id || !merchantTxnNo) {
                stopVerification();
                showSuccessToast(
                  'ICICI verify failed: missing payment_id or gateway_order_id.',
                  'error',
                );
                return;
              }

              const txnPaymentId =
                String(payphiResult.gatewayPaymentId || '').trim() ||
                merchantTxnNo;

              showVerification();
              // Same 4-key body as docs; signature = txn id (not PayPhi secureHash)
              const verifyBody = buildIciciVerifyPayload({
                paymentId: String(paymentData.payment_id),
                merchantTxnNo,
                gatewayPaymentId: txnPaymentId,
              });
              console.warn('[PAY] icici product verify prep', {
                ...verifyBody,
                sdk_secureHash: payphiResult.gatewaySignature || null,
              });

              let verifyResponse: any;
              try {
                verifyResponse =
                  await _ORDER_SERVICES.verifyOrderPayment(verifyBody);
              } catch (verifyError: any) {
                verifyResponse =
                  verifyError?.response ?? verifyError?.data ?? verifyError;
              }

              // If backend still rejects, retry once with original place-order
              // gateway_order_id when it is a PayPhi-safe id (not Razorpay order_*).
              const verifyMsg = String(
                verifyResponse?.message ||
                verifyResponse?.data?.message ||
                '',
              ).toLowerCase();
              const placeOrderTxn = String(
                paymentData?.icici?.merchantTxnNo ||
                paymentData?.gateway_order_id ||
                '',
              ).trim();
              if (
                !verifyResponse?.success &&
                verifyMsg.includes('signature') &&
                placeOrderTxn &&
                placeOrderTxn !== merchantTxnNo &&
                !/^order_/i.test(placeOrderTxn)
              ) {
                const retryBody = buildIciciVerifyPayload({
                  paymentId: String(paymentData.payment_id),
                  merchantTxnNo: placeOrderTxn.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20),
                  gatewayPaymentId: txnPaymentId,
                });
                console.warn('[PAY] icici product verify retry', retryBody);
                try {
                  verifyResponse =
                    await _ORDER_SERVICES.verifyOrderPayment(retryBody);
                } catch (verifyError: any) {
                  verifyResponse =
                    verifyError?.response ?? verifyError?.data ?? verifyError;
                }
              }

              console.warn('[PAY] icici product verify', verifyResponse);

              if (verifySucceeded(verifyResponse)) {
                gatewayOpenRef.current = false;
                leftAppDuringGatewayRef.current = false;
                finishSuccess(verifyResponse, {
                  gateway_payment_id: txnPaymentId,
                  payment_gateway: 'icici',
                });
                return;
              }
              stopVerification();
              if (payphiResult.status === 'pending') {
                console.warn('[PAY] icici pending', payphiResult);
                showSuccessToast(
                  payphiResult.message ||
                  'Payment is being processed. Check My Orders shortly.',
                  'success',
                );
                return;
              }
              showSuccessToast(
                verifyResponse?.message || 'Payment verification failed',
                'error',
              );
              return;
            } catch (error: any) {
              nativeOpenFailed = error;
              console.warn('[PAY] icici product native error', {
                code: error?.code,
                message: error?.message,
                error,
              });
            }
          }

          stopVerification();
          console.warn('[PAY] icici product stop', {
            code: nativeOpenFailed?.code,
            message: nativeOpenFailed?.message,
            native: isPayphiNativeLinked(),
            hasAppInfo: Boolean(appInfo),
            hasPayRequest: Boolean(payRequest),
          });
          if (!isPayphiNativeLinked()) {
            showSuccessToast(
              'ICICI PayPhi SDK is not linked in this build. Rebuild the app after installing react-native-payphi-sdk.',
              'error',
            );
          } else if (!appInfo || !payRequest) {
            showSuccessToast(
              'ICICI payment data incomplete (merchantId / amount / email). Try again or contact support.',
              'error',
            );
          } else if (nativeOpenFailed?.message || nativeOpenFailed?.code) {
            showSuccessToast(
              String(nativeOpenFailed?.message || nativeOpenFailed?.code),
              'error',
            );
          } else {
            showSuccessToast(
              'Unable to open ICICI payment. Please try again.',
              'error',
            );
          }
          return;
        }

        // ── Cashfree ──────────────────────────────────────────────
        if (apiGateway === 'cashfree') {
          let cfSession;
          try {
            cfSession = await resolveCashfreeCheckout(paymentData);
          } catch (sessionError: any) {
            console.warn('ONLINE_CASHFREE_SESSION =>', sessionError);
            showSuccessToast(
              sessionError?.message ||
              'Cashfree session was not created. Backend must return payment_session_id.',
              'error',
            );
            return;
          }

          const djangoPaymentIdPreview = String(
            paymentData?.payment_id || cfSession.paymentId || '',
          ).trim();
          const cfOrderPreview =
            String(paymentData?.gateway_order_id || '').trim() ||
            cfSession.orderId;
          if (djangoPaymentIdPreview && cfOrderPreview) {
            await saveCashfreePending({
              kind: 'order',
              paymentId: djangoPaymentIdPreview,
              orderId: String(cfOrderPreview),
              sessionId: cfSession.paymentSessionId,
              meta: {
                order_id:
                  paymentData?.order_id ||
                  paymentData?.id ||
                  paymentData?.order?.id ||
                  '',
              },
            });
          }

          setIsPaying(false);
          armGatewayReturn();
          const cfResult = await openCashfreePayment(cfSession, {
            onReturned: status => {
              if (status === 'success') showVerification();
            },
          });
          console.warn('ONLINE_CASHFREE_RESULT =>', cfResult);

          if (cfResult.status === 'cancelled') {
            await clearCashfreePending();
            stopVerification();
            showSuccessToast('Payment not completed', 'error');
            return;
          }
          if (cfResult.status === 'failed') {
            await clearCashfreePending();
            stopVerification();
            showSuccessToast(
              cfResult.message || 'Cashfree payment failed',
              'error',
            );
            return;
          }

          showVerification();

          const harvested = harvestCashfreeGateway(
            cfResult.raw || cfResult,
            djangoPaymentIdPreview,
          );
          const cfOrderId =
            String(paymentData?.gateway_order_id || '').trim() ||
            harvested.gateway_order_id ||
            cfResult.orderId ||
            cfSession.orderId;
          const djangoPaymentId = djangoPaymentIdPreview;

          let cfGatewayPaymentId =
            harvested.gateway_payment_id ||
            String(cfResult.gatewayPaymentId || '').trim();
          if (!/^\d{8,}$/.test(cfGatewayPaymentId)) {
            cfGatewayPaymentId = await resolveCashfreeCfPaymentId({
              orderId: cfOrderId,
              appId: cfSession.appId,
              appSecret: cfSession.appSecret,
              hintPaymentId: cfResult.gatewayPaymentId,
              environment: cfSession.environment,
            });
          }

          showVerification();
          let verifyBody;
          try {
            verifyBody = buildCashfreeVerifyPayload({
              paymentId: djangoPaymentId,
              orderId: cfOrderId,
              gatewayPaymentId: cfGatewayPaymentId,
              gatewaySignature: cfGatewayPaymentId,
              // orderId: null,
              // gatewayPaymentId: null,
              // gatewaySignature: null,
            });
            verifyBody = await enrichCashfreeVerifyPayload(verifyBody, []);
          } catch (buildError: any) {
            stopVerification();
            showSuccessToast(
              buildError?.message || 'Unable to build Cashfree verify payload.',
              'error',
            );
            return;
          }

          let verifyResponse: any;
          try {
            verifyResponse = await verifyCashfreeUntilSettled(
              body =>
                _ORDER_SERVICES.verifyOrderPayment({
                  ...body,
                  payment_gateway: 'cashfree',
                  cashfree_order_id: cfOrderId,
                }),
              verifyBody,
            );
          } catch (verifyError: any) {
            verifyResponse =
              verifyError?.response ?? verifyError?.data ?? verifyError;
          }
          if (verifySucceeded(verifyResponse)) {
            await clearCashfreePending();
            gatewayOpenRef.current = false;
            leftAppDuringGatewayRef.current = false;
            finishSuccess(verifyResponse, {
              cashfree_order_id: cfResult.orderId,
              payment_gateway: 'cashfree',
            });
            return;
          }
          stopVerification();
          showSuccessToast(
            verifyResponse?.message ||
            'Cashfree received the payment. The server still needs to confirm this order.',
            'error',
          );
          return;
        }

        // ── Razorpay ──────────────────────────────────────────────
        if (apiGateway !== 'razorpay') {
          showSuccessToast(
            `Unsupported payment gateway: ${apiGateway}`,
            'error',
          );
          return;
        }

        const razorpayKey = pickRazorpayKey(paymentData);
        const razorpayOrderId = pickRazorpayOrderId(paymentData);

        console.log('ONLINE_RAZORPAY_FIELDS =>', {
          selected: apiGateway,
          hasKey: Boolean(razorpayKey),
          orderId: razorpayOrderId,
          payment_id: paymentData?.payment_id,
          keys: paymentData ? Object.keys(paymentData) : [],
        });

        if (!razorpayKey || !razorpayOrderId) {
          showSuccessToast(
            !razorpayKey
              ? 'Payment key missing from order response'
              : 'Razorpay order was not created',
            'error',
          );
          return;
        }

        const amountPaise = toRazorpayPaise(
          paymentData?.amount,
          payableAmount,
        );

        let razorpayResult: any;
        armGatewayReturn();
        try {
          razorpayResult = await openRazorpayPayment({
            key: razorpayKey,
            amount: amountPaise,
            order_id: razorpayOrderId,
            name: customerName,
            email: customerEmail,
            contact: contactNumber
              ? `91${contactNumber.slice(-10)}`
              : '919999999999',
            description: 'Product Order Payment',
            themeColor: Colors.primaryColor,
          });
        } catch (error: any) {
          console.log('ONLINE_RAZORPAY_CATCH =>', error);
          stopVerification();
          if (isRazorpayUserCancelled(error)) {
            showSuccessToast('Payment not completed', 'error');
            return;
          }
          showSuccessToast(
            paymentErrorText(error) || 'Unable to complete payment. Please try again.',
            'error',
          );
          return;
        } finally {
          setIsPaying(false);
        }

        showVerification();

        const gatewayOrderId = razorpayResult?.razorpay_order_id || razorpayOrderId;
        const verifyBody: Record<string, any> = {
          payment_id: paymentData?.payment_id,
          razorpay_order_id: gatewayOrderId,
          razorpay_payment_id: razorpayResult?.razorpay_payment_id,
          razorpay_signature: razorpayResult?.razorpay_signature,
          gateway_order_id: gatewayOrderId,
          gateway_payment_id: razorpayResult?.razorpay_payment_id,
          gateway_signature: razorpayResult?.razorpay_signature,
          payment_gateway: 'razorpay',
        };

        console.log('ONLINE_VERIFY_PAYLOAD =>', verifyBody);

        let verifyResponse: any;
        try {
          verifyResponse = await _ORDER_SERVICES.verifyOrderPayment(verifyBody);
          console.log('ONLINE_VERIFY_RESPONSE =>', verifyResponse);
        } catch (verifyError: any) {
          console.log('ONLINE_VERIFY_ERROR =>', verifyError);
          verifyResponse =
            verifyError?.response ?? verifyError?.data ?? verifyError;
        }

        if (isPrepaidVerifyAcceptable(verifyResponse, razorpayResult)) {
          gatewayOpenRef.current = false;
          leftAppDuringGatewayRef.current = false;
          finishSuccess(verifyResponse, {
            razorpay_payment_id: razorpayResult?.razorpay_payment_id,
          });
          return;
        }

        stopVerification();
        showSuccessToast(
          formatOrderStockError(verifyResponse?.message) ||
          verifyResponse?.message ||
          'Payment verification failed. Some items may be out of stock.',
          'error',
        );
      } catch (error: any) {
        console.log('ONLINE_PAYMENT_FATAL =>', error);
        stopVerification();
        if (isRazorpayUserCancelled(error)) {
          showSuccessToast('Payment not completed', 'error');
          return;
        }
        showSuccessToast(
          'Something went wrong. Please try again.',
          'error',
        );
      } finally {
        setIsPaying(false);
        paymentStartedRef.current = false;
      }
    },
    [isPaying],
  );

  return { isPaying, isVerifyingPayment, payOnline };
};
