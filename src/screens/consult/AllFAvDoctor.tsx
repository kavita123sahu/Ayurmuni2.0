import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors } from '../../common/Colors';
import AppHeader from '../../components/AppHeader';
import AllDoctorCard from '../../components/AllDoctorCard';
import { ExpandableSearch } from '../../components/SearchBar';
import EmptyState from '../../components/EmptyState';
import { useConsultData } from '../../hooks/useConsultData';
import { useDebounce } from '../../hooks/useDebaunce';
import { doctorListKey } from '../../utils/listKeys';
import { FLUID_HALF, SCREEN_PADDING_H } from '../../constants/layout';

const COL_GAP = 10;
const NUM_COLUMNS = 2;

const AllFavDoctors = (props: any) => {
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const [searchExpanded, setSearchExpanded] = useState(false);
  const debouncedSearch = useDebounce(search, 400);

  const { favDoctor, onRefresh, loading, refreshing } = useConsultData({
    fetchCategories: false,
    fetchDoctors: true,
  });

  const filteredDoctors = useMemo(() => {
    let list = (favDoctor || []).filter(
      item => item?.is_favorite || item?.is_favourite,
    );

    const keyword = debouncedSearch.trim().toLowerCase();
    if (!keyword) return list;

    return list.filter(doctor => {
      const name = String(doctor?.full_name || doctor?.name || '').toLowerCase();
      const qualification = String(doctor?.qualification || '').toLowerCase();
      return name.includes(keyword) || qualification.includes(keyword);
    });
  }, [favDoctor, debouncedSearch]);

  const renderDoctorItem = useCallback(
    ({ item }: any) => (
      <View style={styles.cardWrap}>
        <AllDoctorCard
          item={item}
          variant="grid"
          onPress={() =>
            props.navigation.navigate('DoctorProfile', { doctorData: item })
          }
        />
      </View>
    ),
    [props.navigation],
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.white} />

      <AppHeader
        title="Favourite Doctors"
        onLeftPress={() => props.navigation.goBack()}
        onSearchPress={() => setSearchExpanded(true)}
        onRefreshPress={onRefresh}
      />

      {loading ? (
        <View style={styles.loaderContainer}>
          <ActivityIndicator size="large" color={Colors.primaryColor} />
        </View>
      ) : (
        <FlatList
          data={filteredDoctors}
          keyExtractor={(item, index) => doctorListKey(item, index)}
          numColumns={NUM_COLUMNS}
          columnWrapperStyle={styles.row}
          renderItem={renderDoctorItem}
          showsVerticalScrollIndicator={false}
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: insets.bottom + 24 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[Colors.primaryColor]}
              tintColor={Colors.primaryColor}
            />
          }
          ListHeaderComponent={
            <ExpandableSearch
              placeholder="Search doctors..."
              value={search}
              onChangeText={setSearch}
              showTrigger={false}
              expanded={searchExpanded}
              onExpandedChange={setSearchExpanded}
            />
          }
          ListEmptyComponent={<EmptyState title="No favourite doctor found" />}
        />
      )}
    </SafeAreaView>
  );
};

export default AllFavDoctors;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F7F6',
  },
  listContent: {
    paddingHorizontal: SCREEN_PADDING_H,
    paddingTop: 8,
    flexGrow: 1,
  },
  row: {
    justifyContent: 'space-between',
    alignItems: 'stretch',
    marginBottom: COL_GAP,
  },
  cardWrap: {
    ...FLUID_HALF,
    flexShrink: 1,
    alignSelf: 'stretch',
  },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
