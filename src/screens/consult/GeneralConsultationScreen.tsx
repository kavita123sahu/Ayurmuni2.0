import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  StatusBar,
  RefreshControl,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors } from '../../common/Colors';
import AppHeader from '../../components/AppHeader';
import AllDoctorCard from '../../components/AllDoctorCard';
import { ExpandableSearch } from '../../components/SearchBar';
import EmptyState from '../../components/EmptyState';
import { useAllDoctors } from '../../hooks/useConsultData';
import { useDebounce } from '../../hooks/useDebaunce';
import { doctorListKey } from '../../utils/listKeys';
import { isGeneralConsultationDoctor } from '../../utils/doctorUtils';
import { FLUID_HALF } from '../../constants/layout';
import { DOCTOR_GRID } from '../../constants/doctorGridLayout';
import { TopDoctorsCardSkeleton } from '../../simmerScreen/ShimmerHook';

const NUM_COLUMNS = 2;

const hasGeneralConsultFlag = (item: any) =>
  item?.is_general_consultation !== undefined ||
  item?.doctor?.is_general_consultation !== undefined ||
  item?.doctor_details?.is_general_consultation !== undefined;

const GeneralConsultationScreen = (props: any) => {
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const [searchExpanded, setSearchExpanded] = useState(false);
  const debouncedSearch = useDebounce(search, 400);

  const apiFilters = useMemo(
    () => ({
      is_general_consultation: true,
      page: 1,
      page_size: 50,
      search: debouncedSearch.trim() || undefined,
    }),
    [debouncedSearch],
  );

  const { loading, doctorData, refresh, refreshing } = useAllDoctors(apiFilters);

  const generalDoctors = useMemo(() => {
    const list = doctorData || [];
    const anyFlagged = list.some(hasGeneralConsultFlag);
    if (!anyFlagged) return list;
    return list.filter(isGeneralConsultationDoctor);
  }, [doctorData]);

  const handleDoctorPress = useCallback(
    (item: any) => {
      props.navigation.navigate('DoctorProfile', { doctorData: item });
    },
    [props.navigation],
  );

  const renderDoctorItem = useCallback(
    ({ item }: any) => (
      <View style={styles.cardWrap}>
        <AllDoctorCard
          item={item}
          variant="grid"
          onPress={() => handleDoctorPress(item)}
        />
      </View>
    ),
    [handleDoctorPress],
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.white} />

      <AppHeader
        title="General Consultation"
        onLeftPress={() => props.navigation.goBack()}
        onSearchPress={() => setSearchExpanded(true)}
        onRefreshPress={refresh}
      />

      <View style={styles.body}>
        <ExpandableSearch
          placeholder="Search doctors..."
          value={search}
          onChangeText={setSearch}
          showTrigger={false}
          expanded={searchExpanded}
          onExpandedChange={setSearchExpanded}
        />

        {loading ? (
          <TopDoctorsCardSkeleton count={6} />
        ) : (
          <FlatList
            data={generalDoctors}
            keyExtractor={(item, index) => doctorListKey(item, index)}
            numColumns={NUM_COLUMNS}
            columnWrapperStyle={styles.columnWrap}
            renderItem={renderDoctorItem}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentInsetAdjustmentBehavior="never"
            contentContainerStyle={[
              styles.listContent,
              { paddingBottom: insets.bottom + 24 },
            ]}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={refresh}
                colors={[Colors.primaryColor]}
                tintColor={Colors.primaryColor}
              />
            }
            ListEmptyComponent={
              <EmptyState
                title="No general consultation doctors found"
                subtitle="Try a different search."
                imageSize={48}
              />
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
};

export default GeneralConsultationScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  body: {
    flex: 1,
    marginTop: 6,
    paddingHorizontal: 16,
    gap: 8,
  },
  listContent: {
    paddingBottom: 24,
    paddingTop: 4,
    flexGrow: 1,
  },
  columnWrap: {
    justifyContent: 'space-between',
    alignItems: 'stretch',
    marginBottom: DOCTOR_GRID.gap,
  },
  cardWrap: {
    ...FLUID_HALF,
    flexShrink: 1,
    alignSelf: 'stretch',
  },
});
