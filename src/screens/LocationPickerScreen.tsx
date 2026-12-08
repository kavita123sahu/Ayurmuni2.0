import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  FlatList,
  ActivityIndicator,
  Platform,
  Keyboard,
  Alert,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CommonActions, useNavigation, useRoute } from '@react-navigation/native';
import AppHeader from '../components/AppHeader';
import InteractiveMapPicker, {
  MapCenter,
} from '../components/InteractiveMapPicker';
import { Colors } from '../common/Colors';
import { Fonts } from '../common/Fonts';
import TablerIcon from '../components/TablerIcon';
import {
  Coordinates,
  ParsedAddress,
  PlaceSuggestion,
  getCurrentPosition,
  getDefaultRegion,
  getPlaceDetails,
  geocodePincode,
  enrichAddressWithPincode,
  isAbortError,
  requestLocationPermission,
  reverseGeocode,
  searchPlaces,
  showLocationPermissionAlert,
} from '../services/locationService';
import { useDebounce } from '../hooks/useDebaunce';
import { isIndianPincodeShape } from '../utils/addressLines';
import { useLocation } from '../context/LocationContext';
import { safeGoBack } from '../navigation/navigationUtils';

type RouteParams = {
  returnScreen?: string;
  returnParams?: Record<string, unknown>;
  useGps?: boolean;
  returnTo?: string;
};

const LocationPickerScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const params = (route.params || {}) as RouteParams;
  const useGpsOnly = params.useGps === true;
  const { currentAddress, deliveryLocation, refreshCurrentLocation, setDeliveryLocation } = useLocation();

  const initialCoords =
    currentAddress ||
    (deliveryLocation?.latitude && deliveryLocation?.longitude
      ? deliveryLocation
      : null);

  const [marker, setMarker] = useState<MapCenter>(
    initialCoords
      ? { latitude: initialCoords.latitude, longitude: initialCoords.longitude }
      : getDefaultRegion(),
  );
  const [address, setAddress] = useState<ParsedAddress | null>(
    currentAddress || deliveryLocation,
  );
  const [loading, setLoading] = useState(!initialCoords);
  const [geocoding, setGeocoding] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [locationError, setLocationError] = useState('');

  const [pincodeInput, setPincodeInput] = useState('');
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [pincodeRejected, setPincodeRejected] = useState(false);
  const lastPincodeLookupRef = useRef('');
  /** True only after the user types a pincode. GPS must not jump to that centroid. */
  const pincodeEditedByUserRef = useRef(false);
  /** Ignore map echoes right after we place the GPS pin. */
  const gpsLockUntilRef = useRef(0);
  const lastAppliedRef = useRef<Coordinates>(
    initialCoords
      ? { latitude: initialCoords.latitude, longitude: initialCoords.longitude }
      : getDefaultRegion(),
  );

  const debouncedQuery = useDebounce(searchQuery, 400);
  const debouncedPincode = useDebounce(pincodeInput, 500);
  /** Once the user pans the map, ignore late GPS fixes that would yank the pin back. */
  const userPinnedRef = useRef(false);
  const geocodeControllerRef = useRef<AbortController | null>(null);
  const moveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const applyParsedAddress = useCallback((parsed: ParsedAddress, zoom?: number) => {
    setAddress(parsed);
    lastAppliedRef.current = {
      latitude: parsed.latitude,
      longitude: parsed.longitude,
    };
    setMarker({
      latitude: parsed.latitude,
      longitude: parsed.longitude,
      ...(typeof zoom === 'number' ? { zoom } : {}),
    });
    if (parsed.zipcode) {
      const zip = parsed.zipcode.replace(/[^0-9]/g, '').slice(0, 6);
      if (zip.length === 6) {
        lastPincodeLookupRef.current = zip;
      }
      pincodeEditedByUserRef.current = false;
      setPincodeInput(zip);
    }
  }, []);

  /**
   * Resolve address for coords. A newer call aborts the older request so
   * map-drag geocode cannot overwrite a fresh GPS fix.
   */
  const updateLocation = useCallback(async (coords: Coordinates) => {
    if (moveTimerRef.current) {
      clearTimeout(moveTimerRef.current);
      moveTimerRef.current = null;
    }
    geocodeControllerRef.current?.abort();
    const controller = new AbortController();
    geocodeControllerRef.current = controller;

    setGeocoding(true);
    setLocationError('');
    try {
      const parsed = await reverseGeocode(coords, { signal: controller.signal });
      if (controller.signal.aborted) return;
      const enriched = parsed.zipcode
        ? parsed
        : await enrichAddressWithPincode({
            ...parsed,
            latitude: coords.latitude,
            longitude: coords.longitude,
          });
      if (controller.signal.aborted) return;
      setAddress({
        ...enriched,
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
      if (enriched.zipcode) {
        const zip = enriched.zipcode.replace(/[^0-9]/g, '').slice(0, 6);
        if (zip.length === 6) {
          lastPincodeLookupRef.current = zip;
        }
        pincodeEditedByUserRef.current = false;
        setPincodeInput(zip);
      }
    } catch (error: any) {
      if (controller.signal.aborted || isAbortError(error)) return;
      setLocationError(
        error?.message ||
        'Could not fetch address. Try search or move the map.',
      );
    } finally {
      if (geocodeControllerRef.current === controller) {
        setGeocoding(false);
      }
    }
  }, []);

  /** Map moves are debounced so dragging doesn't hammer the geocoder. */
  const handleMapMove = useCallback(
    (coords: Coordinates) => {
      if (Date.now() < gpsLockUntilRef.current) return;
      const driftLat = Math.abs(coords.latitude - lastAppliedRef.current.latitude);
      const driftLng = Math.abs(coords.longitude - lastAppliedRef.current.longitude);
      // Opening the map reports its own center. That is not a user drag.
      if (driftLat < 0.00045 && driftLng < 0.00045) return;
      userPinnedRef.current = true;
      lastAppliedRef.current = coords;
      setMarker(coords);
      if (moveTimerRef.current) {
        clearTimeout(moveTimerRef.current);
      }
      moveTimerRef.current = setTimeout(() => {
        void updateLocation(coords);
      }, 600);
    },
    [updateLocation],
  );

  useEffect(
    () => () => {
      if (moveTimerRef.current) clearTimeout(moveTimerRef.current);
      geocodeControllerRef.current?.abort();
    },
    [],
  );

  const loadCurrentLocation = useCallback(async () => {
    setLoading(true);
    setLocationError('');
    userPinnedRef.current = false;
    // Cancel any pending map-drag geocode so it cannot overwrite GPS
    if (moveTimerRef.current) {
      clearTimeout(moveTimerRef.current);
      moveTimerRef.current = null;
    }
    geocodeControllerRef.current?.abort();

    try {
      const granted = await requestLocationPermission();
      if (!granted) {
        setLocationError('Enable location permission in settings.');
        showLocationPermissionAlert();
        return;
      }
      const coords = await getCurrentPosition({
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 20000,
      });
      // User already moved the pin while GPS was resolving — keep their choice
      if (userPinnedRef.current) return;

      // Zoom in so the GPS pin is clearly where you are (map enforces ≥17)
      gpsLockUntilRef.current = Date.now() + 2500;
      userPinnedRef.current = false;
      pincodeEditedByUserRef.current = false;
      lastAppliedRef.current = {
        latitude: coords.latitude,
        longitude: coords.longitude,
      };
      setMarker({
        latitude: coords.latitude,
        longitude: coords.longitude,
        zoom: 18,
      });
      setLoading(false);
      await updateLocation(coords);
    } catch (error: any) {
      if (userPinnedRef.current) return;
      const refreshed = await refreshCurrentLocation();
      if (refreshed) {
        setMarker({
          latitude: refreshed.latitude,
          longitude: refreshed.longitude,
          zoom: 18,
        });
        applyParsedAddress(await enrichAddressWithPincode(refreshed), 18);
      } else {
        const code = error?.code;
        if (code === 3) {
          setLocationError('GPS slow — move map or search your area.');
        } else if (code === 1) {
          setLocationError('Permission denied. Search or enable GPS.');
        } else {
          setLocationError('GPS unavailable. Search or drag map to select.');
        }
      }
    } finally {
      setLoading(false);
    }
  }, [refreshCurrentLocation, applyParsedAddress, updateLocation]);

  useEffect(() => {
    // Always prefer a fresh GPS fix when opening the picker so the map
    // does not stick on a previously saved delivery pin.
    if (initialCoords && !useGpsOnly) {
      setLoading(false);
      if (currentAddress?.zipcode) {
        setPincodeInput(currentAddress.zipcode.replace(/[^0-9]/g, '').slice(0, 6));
      } else if (deliveryLocation?.zipcode) {
        setPincodeInput(
          deliveryLocation.zipcode.replace(/[^0-9]/g, '').slice(0, 6),
        );
      }
    }
    void loadCurrentLocation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const runSearch = async () => {
      if (!debouncedQuery.trim()) {
        setSuggestions([]);
        return;
      }
      setSearching(true);
      try {
        const results = await searchPlaces(debouncedQuery);
        setSuggestions(results);
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    };
    runSearch();
  }, [debouncedQuery]);

  useEffect(() => {
    const lookupByPincode = async () => {
      const cleaned = debouncedPincode.replace(/[^0-9]/g, '');
      if (!pincodeEditedByUserRef.current) return;
      if (cleaned.length !== 6 || cleaned === lastPincodeLookupRef.current) {
        return;
      }

      setPincodeLoading(true);
      setLocationError('');
      try {
        const parsed = await geocodePincode(cleaned);
        if (!parsed) {
          lastPincodeLookupRef.current = cleaned;
          setPincodeRejected(true);
          setLocationError('Invalid pincode. This address cannot be saved.');
          return;
        }

        setPincodeRejected(false);
        lastPincodeLookupRef.current = cleaned;
        // A typed pincode replaces the GPS pin so both locations are not kept.
        userPinnedRef.current = false;
        setAddress({
          ...parsed,
          zipcode: cleaned,
          formatted_address:
            parsed.formatted_address ||
            [parsed.city, parsed.state, cleaned].filter(Boolean).join(', '),
        });
        setMarker({ latitude: parsed.latitude, longitude: parsed.longitude });
      } catch {
        lastPincodeLookupRef.current = cleaned;
        setPincodeRejected(true);
        setLocationError('Could not verify this pincode. Address cannot be saved.');
      } finally {
        setPincodeLoading(false);
      }
    };

    lookupByPincode();
  }, [debouncedPincode]);

  const handleSelectSuggestion = async (item: PlaceSuggestion) => {
    Keyboard.dismiss();
    setSearchQuery(item.main_text);
    setSuggestions([]);
    setGeocoding(true);
    userPinnedRef.current = false;
    try {
      const parsed = await getPlaceDetails(item.place_id);
      const enriched = await enrichAddressWithPincode(parsed);
      applyParsedAddress(enriched);
    } catch {
      Alert.alert('Error', 'Could not load this place. Please try again.');
    } finally {
      setGeocoding(false);
    }
  };

  const handleContinue = async () => {
    if (!address) {
      Alert.alert('Select location', 'Move the map or search to pick your address.');
      return;
    }

    const pin = String(pincodeInput || address.zipcode || '').replace(/\D/g, '');
    const typedPinPending =
      pincodeEditedByUserRef.current &&
      pin !== lastPincodeLookupRef.current;
    if (
      !isIndianPincodeShape(pin) ||
      pincodeRejected ||
      pincodeLoading ||
      typedPinPending
    ) {
      Alert.alert(
        'Invalid pincode',
        'Enter a valid 6-digit pincode before creating this address.',
      );
      return;
    }

    // Persist the pin the user actually placed (marker), not a geocode centroid
    const selectedLocation = {
      address_line_1: address.address_line_1,
      address_line_2: address.address_line_2,
      city: address.city,
      state: address.state,
      zipcode: address.zipcode,
      country: address.country,
      latitude: marker.latitude,
      longitude: marker.longitude,
      formatted_address: address.formatted_address,
    };

    await setDeliveryLocation({
      ...address,
      latitude: marker.latitude,
      longitude: marker.longitude,
    });

    if (params.returnScreen) {
      navigation.dispatch(
        CommonActions.navigate({
          name: params.returnScreen,
          params: { ...params.returnParams, selectedLocation },
          merge: true,
        }),
      );
      return;
    }

    navigation.navigate('AddEditAddress', {
      type: 'ADD',
      selectedLocation,
      returnTo: params.returnTo,
    });
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <AppHeader title="Pin Your Location" onLeftPress={() => safeGoBack(navigation)} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scroll}
      >

        <View
          style={[
            styles.pincodeWrap,
            pincodeRejected && styles.pincodeWrapError,
          ]}
        >
          <TablerIcon name="map-pin" size={18} color="#64748B" />
          <TextInput
            style={styles.pincodeInput}
            placeholder="Enter 6-digit pincode"
            placeholderTextColor="#94A3B8"
            value={pincodeInput}
            onChangeText={text => {
              pincodeEditedByUserRef.current = true;
              setPincodeRejected(false);
              const cleaned = text.replace(/[^0-9]/g, '').slice(0, 6);
              if (cleaned !== pincodeInput) {
                lastPincodeLookupRef.current = '';
              }
              setPincodeInput(cleaned);
            }}
            keyboardType="number-pad"
            maxLength={6}
          />
          {pincodeLoading && (
            <ActivityIndicator size="small" color={Colors.primaryColor} />
          )}
        </View>

        {suggestions.length > 0 && (
          <View style={styles.suggestionsBox}>
            {suggestions.map(item => (
              <TouchableOpacity
                key={item.place_id}
                style={styles.suggestionItem}
                onPress={() => handleSelectSuggestion(item)}
              >
                <TablerIcon name="map-pin" size={16} color={Colors.primaryColor} />
                <View style={styles.suggestionText}>
                  <Text style={styles.suggestionMain}>{item.main_text}</Text>
                  {!!item.secondary_text && (
                    <Text style={styles.suggestionSub}>{item.secondary_text}</Text>
                  )}
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <InteractiveMapPicker
          center={marker}
          onCenterChange={handleMapMove}
          loading={loading}
        />

        <TouchableOpacity
          style={styles.recenterBtn}
          onPress={loadCurrentLocation}
          disabled={loading}
        >
          <TablerIcon name="current-location" size={20} color={Colors.primaryColor} />
          <Text style={styles.recenterText}>Use my current location</Text>
        </TouchableOpacity>

        {!!locationError ? (
          <View style={styles.errorBanner}>
            <TablerIcon name="alert-circle" size={16} color="#B45309" />
            <Text style={styles.errorText}>{locationError}</Text>
          </View>
        ) : null}

        <Text style={styles.hint}>
          For exact building: zoom in and drop the pin on it (or search the name)
        </Text>

        <View style={styles.addressCard}>
          {geocoding ? (
            <ActivityIndicator color={Colors.primaryColor} />
          ) : (
            <>
              <TablerIcon name="map-pin" size={20} color={Colors.primaryColor} />
              <View style={{ flex: 1 }}>
                <Text style={styles.addressText}>
                  {address?.address_line_1 ||
                    address?.formatted_address ||
                    'Move map, search, or enter pincode'}
                </Text>
                {!!(address?.address_line_2 || address?.city) && (
                  <Text style={styles.addressMeta} numberOfLines={3}>
                    {[
                      address?.address_line_2,
                      address?.city,
                      address?.state,
                      address?.zipcode,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </Text>
                )}
              </View>
            </>
          )}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.continueBtn, (!address || geocoding) && styles.btnDisabled]}
          disabled={!address || geocoding}
          onPress={handleContinue}
        >
          <Text style={styles.continueText}>Continue</Text>
          <TablerIcon name="arrow-right" size={20} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default LocationPickerScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  scroll: { paddingHorizontal: 16, paddingBottom: 16 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 14,
    height: 48,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: Fonts.PoppinsRegular,
    color: '#0F172A',
    paddingVertical: 0,
  },
  pincodeWrapError: {
    borderColor: '#EF4444',
  },
  pincodeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 14,
    height: 48,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  pincodeInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    fontFamily: Fonts.PoppinsRegular,
    color: '#0F172A',
    paddingVertical: 0,
  },
  suggestionsBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
    overflow: 'hidden',
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  suggestionText: { flex: 1, minWidth: 0 },
  suggestionMain: {
    fontSize: 14,
    fontFamily: Fonts.PoppinsMedium,
    color: '#0F172A',
  },
  suggestionSub: {
    fontSize: 12,
    fontFamily: Fonts.PoppinsRegular,
    color: '#64748B',
    marginTop: 2,
  },
  recenterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.primaryColor,
  },
  recenterText: {
    fontSize: 13,
    fontFamily: Fonts.PoppinsSemiBold,
    color: Colors.primaryColor,
  },
  hint: {
    textAlign: 'center',
    fontSize: 12,
    fontFamily: Fonts.PoppinsRegular,
    color: '#94A3B8',
    marginTop: 6,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontFamily: Fonts.PoppinsMedium,
    color: '#B45309',
  },
  addressCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 14,
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    minHeight: 60,
  },
  addressText: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontFamily: Fonts.PoppinsMedium,
    color: '#334155',
    lineHeight: 20,
  },
  addressMeta: {
    fontSize: 12,
    fontFamily: Fonts.PoppinsRegular,
    color: '#64748B',
    marginTop: 4,
  },
  footer: {
    padding: 16,
    paddingBottom: Platform.OS === 'ios' ? 8 : 16,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  continueBtn: {
    height: 54,
    borderRadius: 16,
    backgroundColor: Colors.primaryColor,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  btnDisabled: { opacity: 0.5 },
  continueText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontFamily: Fonts.PoppinsSemiBold,
  },
});
