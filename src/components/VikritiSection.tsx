import React, { useMemo, useState } from 'react';
import {
  LayoutAnimation,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  UIManager,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { Fonts } from '../common/Fonts';
import TablerIcon, { TablerIconName } from './TablerIcon';
import type { VikritiOutcome, VikritiResult } from '../content/vikriti';

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type Props = {
  vikriti: VikritiResult;
  justCompleted?: boolean;
};

type CategoryBlock = {
  key: string;
  title: string;
  hint: string;
  icon: TablerIconName;
  selected: VikritiOutcome;
  others: VikritiOutcome[];
};

const OtherTypeRow = ({ item }: { item: VikritiOutcome }) => (
  <View style={styles.otherRow}>
    <Text style={styles.otherName}>{item.name}</Text>
    <Text style={styles.otherTrait}>{item.trait}</Text>
    <Text style={styles.otherGuidance}>{item.guidance}</Text>
  </View>
);

const CategoryCard = ({
  block,
  expanded,
  onToggle,
}: {
  block: CategoryBlock;
  expanded: boolean;
  onToggle: () => void;
}) => {
  const otherCount = block.others.length;

  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.iconWell}>
          <TablerIcon name={block.icon} size={16} color="#0D614E" />
        </View>
        <View style={styles.cardTopCopy}>
          <Text style={styles.cardLabel}>{block.title}</Text>
          <Text style={styles.cardHint}>{block.hint}</Text>
        </View>
      </View>

      <Text style={styles.resultName}>{block.selected.name}</Text>
      <Text style={styles.resultTrait}>{block.selected.trait}</Text>
      <Text style={styles.guidance}>{block.selected.guidance}</Text>

      {otherCount > 0 ? (
        <View style={styles.compareWrap}>
          <Pressable
            onPress={onToggle}
            style={({ pressed }) => [
              styles.compareBtn,
              pressed && styles.compareBtnPressed,
            ]}
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            accessibilityLabel={`${expanded ? 'Hide' : 'Show'} other ${block.title} types`}
          >
            <Text style={styles.compareText}>
              {expanded
                ? 'Hide other types'
                : `See ${otherCount} other type${otherCount === 1 ? '' : 's'}`}
            </Text>
            <TablerIcon
              name={expanded ? 'chevron-up' : 'chevron-down'}
              size={16}
              color="#8A6A45"
            />
          </Pressable>

          {expanded ? (
            <View style={styles.othersList}>
              {block.others.map(item => (
                <OtherTypeRow key={item.id} item={item} />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const VikritiSection = ({ vikriti, justCompleted = false }: Props) => {
  const gutOutcomes = vikriti.gut?.outcomes || [];
  const agniOutcomes = vikriti.agni?.outcomes || [];

  const categories = useMemo(() => {
    const blocks: CategoryBlock[] = [];

    const gutSelected = gutOutcomes.find(item => item.selected);
    if (gutSelected) {
      blocks.push({
        key: 'gut',
        title: 'Gut',
        hint: 'How the bowel tends to move',
        icon: 'leaf',
        selected: gutSelected,
        others: gutOutcomes.filter(item => !item.selected),
      });
    }

    const agniSelected = agniOutcomes.find(item => item.selected);
    if (agniSelected) {
      blocks.push({
        key: 'agni',
        title: 'Digestive fire',
        hint: 'How steadily Agni burns',
        icon: 'flame',
        selected: agniSelected,
        others: agniOutcomes.filter(item => !item.selected),
      });
    }

    return blocks;
  }, [agniOutcomes, gutOutcomes]);

  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

  if (!categories.length) return null;

  const toggle = (key: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedKeys(prev => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <View style={styles.section} accessibilityLabel="Vikriti">
      {/* View sizes hero — absolute gradient avoids iOS text clipping */}
      <View style={styles.hero}>
        <LinearGradient
          colors={['#0A4F40', '#0D614E', '#117A64']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFillObject}
          pointerEvents="none"
        />
        <Text style={styles.heroKicker}>
          {justCompleted ? 'Just completed' : 'Current state'}
        </Text>
        <Text style={styles.heroTitle}>Your Vikriti</Text>
        <Text style={styles.heroLead}>
          Gut and digestive fire, as they are today. Each card is one reading.
        </Text>
      </View>

      <View style={styles.stack}>
        {categories.map(block => (
          <CategoryCard
            key={block.key}
            block={block}
            expanded={Boolean(expandedKeys[block.key])}
            onToggle={() => toggle(block.key)}
          />
        ))}
      </View>
    </View>
  );
};

export default VikritiSection;

const styles = StyleSheet.create({
  section: {
    marginHorizontal: Platform.OS === 'ios' ? 18 : 16,
    marginTop: 12,
  },
  hero: {
    alignSelf: 'stretch',
    overflow: 'hidden',
    borderRadius: 22,
    paddingHorizontal: Platform.OS === 'ios' ? 18 : 20,
    paddingVertical: 20,
    backgroundColor: '#0A4F40',
    marginBottom: 14,
  },
  heroKicker: {
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: '#E7D7C3',
    fontFamily: Fonts.PoppinsSemiBold,
    zIndex: 1,
  },
  heroTitle: {
    marginTop: 6,
    fontSize: 26,
    lineHeight: 32,
    color: '#FFFFFF',
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
    alignSelf: 'stretch',
    zIndex: 1,
  },
  heroLead: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(247, 244, 236, 0.88)',
    fontFamily: Fonts.PoppinsRegular,
    alignSelf: 'stretch',
    zIndex: 1,
  },
  stack: {
    // spacing via card marginBottom
  },
  card: {
    backgroundColor: '#FBF8F3',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E7D7C3',
    paddingHorizontal: Platform.OS === 'ios' ? 14 : 16,
    paddingTop: 16,
    paddingBottom: 8,
    marginBottom: 12,
    alignSelf: 'stretch',
    minWidth: 0,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
  },
  iconWell: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#E7F3EF',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginRight: 10,
  },
  cardTopCopy: {
    flex: 1,
    minWidth: 0,
  },
  cardLabel: {
    fontSize: 13,
    color: '#1C1917',
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
  },
  cardHint: {
    marginTop: 1,
    fontSize: 12,
    color: '#8A6A45',
    fontFamily: Fonts.PoppinsRegular,
    alignSelf: 'stretch',
  },
  resultName: {
    marginTop: 16,
    fontSize: 24,
    lineHeight: 30,
    color: '#1C1917',
    fontFamily: Fonts.PoppinsSemiBold,
    includeFontPadding: false,
    alignSelf: 'stretch',
  },
  resultTrait: {
    marginTop: 4,
    fontSize: 14,
    color: '#0D614E',
    fontFamily: Fonts.PoppinsMedium,
    alignSelf: 'stretch',
  },
  guidance: {
    marginTop: 12,
    fontSize: 14,
    lineHeight: 21,
    color: '#57534E',
    fontFamily: Fonts.PoppinsRegular,
    alignSelf: 'stretch',
  },
  compareWrap: {
    marginTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E7D7C3',
  },
  compareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    minWidth: 0,
  },
  compareBtnPressed: {
    opacity: 0.7,
  },
  compareText: {
    flexShrink: 1,
    marginRight: 8,
    fontSize: 13,
    color: '#8A6A45',
    fontFamily: Fonts.PoppinsSemiBold,
  },
  othersList: {
    paddingBottom: 10,
  },
  otherRow: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EFE6DA',
    marginBottom: 8,
    minWidth: 0,
  },
  otherName: {
    fontSize: 14,
    color: '#1C1917',
    fontFamily: Fonts.PoppinsSemiBold,
  },
  otherTrait: {
    marginTop: 2,
    fontSize: 12,
    color: '#0D614E',
    fontFamily: Fonts.PoppinsMedium,
  },
  otherGuidance: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 18,
    color: '#78716C',
    fontFamily: Fonts.PoppinsRegular,
    alignSelf: 'stretch',
  },
});
