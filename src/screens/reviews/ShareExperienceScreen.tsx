import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import {
  launchCamera,
  launchImageLibrary,
  Asset,
  CameraOptions,
  ImageLibraryOptions,
} from 'react-native-image-picker';
import AppHeader from '../../components/AppHeader';
import TablerIcon from '../../components/TablerIcon';
import { Colors } from '../../common/Colors';
import { Fonts } from '../../common/Fonts';
import { showSuccessToast } from '../../config/Key';
import { useCreateReview } from '../../hooks/useCreateReview';
import {
  buildReviewSubmitPayload,
  uploadReviewAsset,
} from '../../utils/reviewUtils';
import { setPendingProductReview } from '../../utils/pendingProductReview';
import { setPendingDietPlanReview } from '../../utils/pendingDietPlanReview';
import {
  hydrateReviewedDietPlans,
  isDietPlanAssignmentReviewed,
  markDietPlanAssignmentReviewed,
} from '../../utils/reviewedDietPlans';

export type ShareExperienceParams = {
  entityType: 'doctor' | 'product' | 'diet_plan';
  entityName: string;
  entitySubtitle?: string;
  appointmentId?: string;
  variantId?: string;
  orderId?: string;
  patientDietPlanId?: string;
  dietPlanId?: string;
  initialRating?: number;
  initialReview?: string;
  initialImages?: string[];
  isEdit?: boolean;
};

type MediaItem = {
  id: string;
  uri: string;
  type: 'image' | 'video';
  uploadedUrl?: string;
};

const MAX_MEDIA = 5;

const ShareExperienceScreen = ({ route, navigation }: any) => {
  const params = (route?.params ?? {}) as ShareExperienceParams;
  const {
    entityType = 'doctor',
    entityName = '',
    entitySubtitle = '',
    appointmentId = '',
    variantId = '',
    orderId = '',
    patientDietPlanId = '',
    dietPlanId = '',
    initialRating = 0,
  } = params;

  // One review only — ignore edit/PATCH params from older navigation paths
  const isEdit = false;

  const insets = useSafeAreaInsets();
  const { loading, submitReview } = useCreateReview();
  const [rating, setRating] = useState(Math.max(0, Math.min(5, initialRating)));
  const [review, setReview] = useState('');
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (entityType !== 'diet_plan' || !patientDietPlanId) return;
    let active = true;
    (async () => {
      await hydrateReviewedDietPlans();
      if (!active) return;
      if (isDietPlanAssignmentReviewed(patientDietPlanId)) {
        showSuccessToast('You have already reviewed this diet plan', 'error');
        navigation.goBack();
      }
    })();
    return () => {
      active = false;
    };
  }, [entityType, patientDietPlanId, navigation]);

  const canSubmitRefs =
    entityType === 'doctor'
      ? !!appointmentId
      : entityType === 'product'
        ? !!variantId && !!orderId
        : entityType === 'diet_plan'
          ? !!patientDietPlanId
          : false;

  const headerTitle = useMemo(() => {
    if (entityType === 'doctor') return 'Rate Your Consultation';
    if (entityType === 'product') return 'Rate This Product';
    if (entityType === 'diet_plan') return 'Rate This Diet Plan';
    return 'Share Experience';
  }, [entityType]);

  const heroIconName =
    entityType === 'doctor'
      ? 'stethoscope'
      : entityType === 'diet_plan'
        ? 'leaf'
        : 'package';

  const uploadAsset = useCallback(
    async (asset: Asset) => uploadReviewAsset(asset, entityType),
    [entityType],
  );

  const pickMedia = useCallback(
    (source: 'camera' | 'gallery') => {
      if (mediaItems.length >= MAX_MEDIA) {
        showSuccessToast(`You can add up to ${MAX_MEDIA} files`, 'error');
        return;
      }

      const options: CameraOptions & ImageLibraryOptions = {
        mediaType: 'mixed',
        // quality: 0.85,
        maxWidth: 1600,
        maxHeight: 1600,
        videoQuality: 'medium',
      };

      const handler = (response: any) => {
        if (response.didCancel || response.errorCode) {
          return;
        }

        const asset = response.assets?.[0] as Asset | undefined;
        if (!asset?.uri) {
          return;
        }

        const isVideo = String(asset.type ?? '').startsWith('video');
        setMediaItems(prev => [
          ...prev,
          {
            id: `local-${Date.now()}`,
            uri: asset.uri!,
            type: isVideo ? 'video' : 'image',
          },
        ]);
      };

      if (source === 'camera') {
        launchCamera(options as CameraOptions, handler);
      } else {
        launchImageLibrary(options as ImageLibraryOptions, handler);
      }
    },
    [mediaItems.length],
  );

  const showMediaOptions = () => {
    Alert.alert('Add photo or video', 'Choose a source', [
      { text: 'Camera', onPress: () => pickMedia('camera') },
      { text: 'Gallery', onPress: () => pickMedia('gallery') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const removeMedia = (id: string) => {
    setMediaItems(prev => prev.filter(item => item.id !== id));
  };

  const handleSubmit = async () => {
    if (!rating) {
      showSuccessToast('Please select a rating', 'error');
      return;
    }

    if (!canSubmitRefs) {
      showSuccessToast(
        entityType === 'product'
          ? 'Missing order or product reference'
          : entityType === 'diet_plan'
            ? 'Missing diet plan reference'
            : 'Missing appointment reference',
        'error',
      );
      return;
    }

    try {
      setUploading(true);

      // 1) Select media → upload each file → collect URLs
      const uploadedUrls = await Promise.all(
        mediaItems.map(async item => {
          if (item.uploadedUrl) {
            return item.uploadedUrl;
          }

          return uploadAsset({
            uri: item.uri,
            type: item.type === 'video' ? 'video/mp4' : 'image/jpeg',
            fileName:
              item.type === 'video'
                ? `review_${Date.now()}.mp4`
                : `review_${Date.now()}.jpg`,
          } as Asset);
        }),
      );

      // 2) POST review/?entity_type=doctor|product|diet_plan with body IDs + image_urls
      const reviewPayload = buildReviewSubmitPayload({
        rating,
        review,
        imageUrls: uploadedUrls,
        entityType,
        appointmentId,
        orderId,
        variantId,
        patientDietPlanId,
        isEdit,
      });
      console.log('reviewPayload', reviewPayload);

      const response = await submitReview({
        entityType,
        appointmentId: entityType === 'doctor' ? appointmentId : undefined,
        variantId: entityType === 'product' ? variantId : undefined,
        orderId: entityType === 'product' ? orderId : undefined,
        patientDietPlanId:
          entityType === 'diet_plan' ? patientDietPlanId : undefined,
        method: 'POST',
        reviewData: reviewPayload,
      });
      console.log('reviewSubmitResponse', response);
      if (response?.success) {
        showSuccessToast(
          response.message || 'Thank you for sharing your experience!',
          'success',
        );

        // Hand rating back to Order Details — only goBack, no new screen
        if (entityType === 'product' && variantId && orderId) {
          setPendingProductReview({
            variantId: String(variantId),
            orderId: String(orderId),
            rating,
            review: review.trim(),
            image_urls: uploadedUrls.filter(Boolean),
          });
        }

        if (entityType === 'diet_plan' && patientDietPlanId) {
          const responseAvg =
            response?.data?.avg_rating ??
            response?.avg_rating ??
            response?.data?.diet_plan?.avg_rating ??
            null;
          await markDietPlanAssignmentReviewed(String(patientDietPlanId));
          setPendingDietPlanReview({
            patientDietPlanId: String(patientDietPlanId),
            dietPlanId: dietPlanId ? String(dietPlanId) : undefined,
            rating,
            avg_rating:
              responseAvg != null && Number.isFinite(Number(responseAvg))
                ? Number(responseAvg)
                : rating,
          });
        }

        navigation.goBack();
        return;
      }

      showSuccessToast(
        response?.message || 'Unable to submit review',
        'error',
      );
    } catch (error: any) {
      console.log('Review submit error:', error);
      showSuccessToast(
        error?.message || 'Something went wrong while submitting',
        'error',
      );
    } finally {
      setUploading(false);
    }
  };

  const isBusy = loading || uploading;
  // Same 16px gutters as other detail pages (not the wider getScreenPaddingH).
  const hPad = 16;
  // iOS home indicator needs clear space under Submit; Android stays compact.
  const footerBottom =
    Platform.OS === 'ios'
      ? Math.max(insets.bottom, 16) + 8
      : Math.max(insets.bottom, 10);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <AppHeader title={headerTitle} onLeftPress={() => navigation.goBack()} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: hPad },
        ]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustContentInsets={false}
        automaticallyAdjustsScrollIndicatorInsets={false}
        contentInsetAdjustmentBehavior="never"
      >
        {/* View sizes hero — absolute gradient avoids iOS title clipping */}
        <View style={styles.hero}>
          <LinearGradient
            colors={['#0D614E', '#15906F', '#1FA37D']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFillObject}
            pointerEvents="none"
          />
          <View style={styles.heroIconWrap}>
            <TablerIcon
              name={heroIconName as any}
              size={28}
              color="#FFFFFF"
            />
          </View>
          <Text style={styles.heroTitle}>Share Your Experience</Text>
          <Text style={styles.heroName}>{entityName}</Text>
          {!!entitySubtitle && (
            <Text style={styles.heroSubtitle}>{entitySubtitle}</Text>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Your rating</Text>
          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map(star => (
              <TouchableOpacity
                key={star}
                onPress={() => setRating(star)}
                activeOpacity={0.85}
                style={styles.starHit}
              >
                <TablerIcon
                  name={star <= rating ? 'star-filled' : 'star'}
                  size={34}
                  color="#F59E0B"
                />
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.ratingHint}>
            {rating ? `You rated ${rating} out of 5` : 'Tap a star to rate'}
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Tell us more</Text>
          <TextInput
            style={styles.textArea}
            placeholder="What did you like? How was the quality, service, or consultation experience?"
            placeholderTextColor="#94A3B8"
            multiline
            value={review}
            onChangeText={setReview}
            maxLength={800}
          />
          <Text style={styles.charCount}>{review.length}/800</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.mediaHeader}>
            <Text style={[styles.sectionLabel, styles.mediaTitle]}>
              Photos & videos
            </Text>
            <Text style={styles.mediaHint}>Optional • up to {MAX_MEDIA}</Text>
          </View>

          <View style={styles.mediaGrid}>
            {mediaItems.map(item => (
              <View key={item.id} style={styles.mediaTile}>
                {item.type === 'video' ? (
                  <View style={styles.videoTile}>
                    <TablerIcon name="video" size={28} color="#FFFFFF" />
                    <Text style={styles.videoLabel}>Video</Text>
                  </View>
                ) : (
                  <Image source={{ uri: item.uri }} style={styles.mediaImage} />
                )}
                <TouchableOpacity
                  style={styles.removeBtn}
                  onPress={() => removeMedia(item.id)}
                >
                  <TablerIcon name="x" size={14} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            ))}

            {mediaItems.length < MAX_MEDIA && (
              <TouchableOpacity
                style={styles.addTile}
                onPress={showMediaOptions}
                activeOpacity={0.85}
              >
                <TablerIcon name="plus" size={20} color={Colors.primaryColor} />
                <Text style={styles.addTileText}>Add</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          { paddingHorizontal: hPad, paddingBottom: footerBottom },
        ]}
      >
        <TouchableOpacity
          style={[styles.submitBtn, isBusy && styles.submitBtnDisabled]}
          onPress={handleSubmit}
          disabled={isBusy}
          activeOpacity={0.9}
        >
          {isBusy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.submitText}>Submit Review</Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default ShareExperienceScreen;

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F4F7F6',
  },
  scrollContent: {
    paddingBottom: 24,
    paddingTop: 8,
  },
  hero: {
    marginTop: 0,
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 22,
    paddingBottom: 22,
    overflow: 'hidden',
    backgroundColor: '#0D614E',
    alignSelf: 'stretch',
  },
  heroIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    zIndex: 1,
  },
  heroTitle: {
    color: '#E7FFF8',
    fontSize: 13,
    fontFamily: Fonts.PoppinsMedium,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    zIndex: 1,
  },
  heroName: {
    color: '#FFFFFF',
    fontSize: 22,
    lineHeight: 30,
    fontFamily: Fonts.PoppinsSemiBold,
    marginTop: 4,
    alignSelf: 'stretch',
    zIndex: 1,
  },
  heroSubtitle: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 13,
    lineHeight: 20,
    fontFamily: Fonts.PoppinsMedium,
    marginTop: 6,
    alignSelf: 'stretch',
    zIndex: 1,
  },
  card: {
    backgroundColor: '#FFFFFF',
    marginTop: 14,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E8EFEC',
    alignSelf: 'stretch',
    ...Platform.select({
      ios: {
        shadowColor: '#0D614E',
        shadowOpacity: 0.06,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 2 },
    }),
  },
  sectionLabel: {
    fontSize: 15,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsSemiBold,
    marginBottom: 12,
  },
  mediaTitle: {
    marginBottom: 0,
    flexShrink: 1,
    marginRight: 8,
  },
  starsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  starHit: {
    paddingHorizontal: 4,
  },
  ratingHint: {
    marginTop: 10,
    textAlign: 'center',
    color: '#64748B',
    fontSize: 13,
    fontFamily: Fonts.PoppinsMedium,
  },
  textArea: {
    minHeight: 120,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#0F172A',
    fontFamily: Fonts.PoppinsMedium,
    fontSize: 14,
    lineHeight: 20,
    textAlignVertical: 'top',
    alignSelf: 'stretch',
  },
  charCount: {
    marginTop: 8,
    textAlign: 'right',
    color: '#94A3B8',
    fontSize: 12,
    fontFamily: Fonts.PoppinsMedium,
  },
  mediaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    minWidth: 0,
  },
  mediaHint: {
    color: '#94A3B8',
    fontSize: 12,
    fontFamily: Fonts.PoppinsMedium,
    flexShrink: 0,
  },
  mediaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  mediaTile: {
    width: 72,
    height: 72,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    marginRight: 8,
    marginBottom: 8,
  },
  mediaImage: {
    width: '100%',
    height: '100%',
    backgroundColor: '#EEF2F6',
  },
  videoTile: {
    flex: 1,
    backgroundColor: Colors.primaryColor,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoLabel: {
    marginTop: 2,
    color: '#FFFFFF',
    fontSize: 10,
    fontFamily: Fonts.PoppinsMedium,
  },
  removeBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(15,23,42,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addTile: {
    width: 72,
    height: 72,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#B7D8CE',
    backgroundColor: '#F0FAF7',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    marginBottom: 8,
  },
  addTileText: {
    marginTop: 2,
    fontSize: 10,
    color: Colors.primaryColor,
    fontFamily: Fonts.PoppinsSemiBold,
  },
  footer: {
    paddingTop: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E8EFEC',
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOpacity: 0.06,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: -2 },
      },
      android: {},
    }),
  },
  submitBtn: {
    backgroundColor: Colors.primaryColor,
    borderRadius: 14,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnDisabled: {
    opacity: 0.75,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: Fonts.PoppinsSemiBold,
  },
});
