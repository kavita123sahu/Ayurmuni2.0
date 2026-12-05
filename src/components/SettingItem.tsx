import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '../common/Vector';
import { Fonts } from '../common/Fonts';
import { Colors } from '../common/Colors';
import CustomToggle from './CustomToggle';
import TablerIcon, { TablerIconName } from './TablerIcon';

export type SettingItemData = {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  iconName?: TablerIconName;
  type: 'arrow' | 'toggle';
  value?: boolean;
  screen?: string;
  onPress?: () => void;
};

type Props = {
  item: SettingItemData;
  navigation?: any;
  enabled?: boolean;
  onToggle?: (value: boolean) => void;
};

const SettingItem = ({ item, navigation, enabled = false, onToggle }: Props) => {
  const handlePress = () => {
    if (item.type !== 'arrow') {
      return;
    }

    if (item.onPress) {
      item.onPress();
      return;
    }

    if (item.screen && navigation?.navigate) {
      navigation.navigate(item.screen);
    }
  };

  return (
    <TouchableOpacity
      style={styles.container}
      activeOpacity={item.type === 'arrow' ? 0.7 : 1}
      onPress={handlePress}
      disabled={item.type === 'toggle'}
    >
      <View style={styles.iconBox}>
        {item.icon ? (
          item.icon
        ) : item.iconName ? (
          <TablerIcon name={item.iconName} size={20} color={Colors.primaryColor} />
        ) : null}
      </View>

      <View style={styles.textContainer}>
        <Text style={styles.title} numberOfLines={1}>
          {item.title}
        </Text>
        {!!item.subtitle ? (
          <Text style={styles.subtitle} numberOfLines={2}>
            {item.subtitle}
          </Text>
        ) : null}
      </View>

      {item.type === 'arrow' ? (
        <View style={styles.trailing}>
          <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
        </View>
      ) : null}

      {item.type === 'toggle' ? (
        <View style={styles.trailing}>
          <CustomToggle
            value={enabled}
            onToggle={() => onToggle?.(!enabled)}
          />
        </View>
      ) : null}
    </TouchableOpacity>
  );
};

export default SettingItem;

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 10,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#E8F3F1',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  textContainer: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: Fonts.PoppinsSemiBold,
    color: '#111827',
    includeFontPadding: false,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 16,
    color: '#6B7280',
    fontFamily: Fonts.PoppinsRegular,
    marginTop: 2,
    includeFontPadding: false,
  },
  trailing: {
    flexShrink: 0,
    marginLeft: 4,
  },
});
