import type { EdgeInsets } from 'react-native-safe-area-context';
import { Dimensions, Platform } from 'react-native';

const readWindow = () => {
  const win = Dimensions.get('window');
  return {
    width: win.width > 0 ? win.width : 375,
    height: win.height > 0 ? win.height : 812,
  };
};

/** Live window size. Read `.width` / `.height` at render time, not once at import. */
export const SCREEN = {
  get width() {
    return readWindow().width;
  },
  get height() {
    return readWindow().height;
  },
};

/**
 * Two equal columns inside a row. Percentage of the parent, so the pair
 * stays on screen on phones and tablets.
 */
export const FLUID_HALF = {
  width: '48%' as const,
  maxWidth: '48%' as const,
  minWidth: 0,
};

/** Three equal columns. Use when the row also has a small gap. */
export const FLUID_THIRD = {
  width: '31%' as const,
  maxWidth: '31%' as const,
  minWidth: 0,
  flexGrow: 1,
};

export const SCREEN_PADDING_H = 20;
export const SECTION_GAP = 18;
export const HOME_SECTION_GAP = 16;
/** Equal vertical spacing around every SectionHeader (top + bottom) */
export const HOME_SECTION_HEADER_MT = 0;
export const HOME_SECTION_HEADER_MB = 10;
export const FILTER_CHIP_RADIUS = 10;
export const FILTER_CHIP_PADDING_H = 15;
export const FILTER_CHIP_PADDING_V = 8;

export const CARD_PADDING = 14;
export const CARD_RADIUS = 16;

/** Profile row: paddingTop 8 + avatar ring 42 + paddingBottom 6 */
export const HOME_HEADER_CONTENT_HEIGHT = 56;
export const HOME_SEARCH_BAR_HEIGHT = 44;
/** Gap below status bar when search sticks on scroll */
export const HOME_STICKY_TOP_GAP = 8;
/** Gap between search bar and category row */
export const HOME_HEADER_SEARCH_GAP = 8;
/** Equal gap under header row / above categories */
export const HOME_CATEGORY_GAP = 8;
/** Label line box. Poppins 11 needs 16 so descenders stay inside the row. */
export const HOME_CATEGORY_LABEL_LINE_HEIGHT = 16;
/** Two wrapped label lines under each service tile. */
export const HOME_CATEGORY_LABEL_HEIGHT = HOME_CATEGORY_LABEL_LINE_HEIGHT * 2;
/** Space under the label so the sticky row is not clipped while scrolling. */
export const HOME_CATEGORY_LABEL_BOTTOM_GAP = 8;
/**
 * Service row floor: 48 tile + 2 gap + one label line + bottom pad.
 * Wrapped labels grow the row; they are not clipped.
 */
export const HOME_CATEGORY_ROW_HEIGHT =
  48 + 2 + HOME_CATEGORY_LABEL_LINE_HEIGHT + HOME_CATEGORY_LABEL_BOTTOM_GAP;
/** Space under the service row before the home banner. */
export const HOME_HEADER_BOTTOM_GAP = 0;

const homeStickyChromeHeight =
  HOME_STICKY_TOP_GAP +
  HOME_SEARCH_BAR_HEIGHT +
  HOME_HEADER_SEARCH_GAP +
  HOME_CATEGORY_ROW_HEIGHT +
  HOME_HEADER_BOTTOM_GAP;

export const getHomeHeaderTotalHeight = (
  insets: EdgeInsets,
  hasCategories = true,
) =>
  (insets.top || 0) +
  HOME_HEADER_CONTENT_HEIGHT +
  HOME_CATEGORY_GAP +
  HOME_SEARCH_BAR_HEIGHT +
  HOME_HEADER_SEARCH_GAP +
  (hasCategories ? HOME_CATEGORY_ROW_HEIGHT + HOME_HEADER_BOTTOM_GAP : HOME_HEADER_BOTTOM_GAP);

/** Collapsed: search + categories pinned */
export const getHomeHeaderCollapsedHeight = (insets: EdgeInsets) =>
  homeStickyChromeHeight + (insets.top || 0);

export const TAB_BAR_HEIGHT = 62;
export const TAB_CART_FAB_SIZE = 58;
export const TAB_CONSULT_FAB_SIZE = 56;
/** How far the center cart FAB sticks above the pill bar */
export const TAB_FAB_OVERHANG = 14;
export const TAB_BAR_SIDE_GAP = 12;
export const TAB_BAR_BOTTOM_OFFSET = 8;

/**
 * Exact clearance for tab chrome (bar + small FAB overhang + safe inset).
 * Use as contentContainerStyle.paddingBottom only — not list marginBottom
 * (margin creates a visible empty "patti" strip).
 */
export const getTabBarTotalHeight = (insets: EdgeInsets) => {
  const bottomPad = Math.max(insets.bottom || 0, 8) + TAB_BAR_BOTTOM_OFFSET;
  return TAB_BAR_HEIGHT + TAB_FAB_OVERHANG + bottomPad;
};

export const getScreenBottomPadding = (insets: EdgeInsets) =>
  getTabBarTotalHeight(insets);

export const getDetailBottomPadding = (insets: EdgeInsets) =>
  (insets.bottom || 0) + 24;

export const getScreenPaddingH = () => {
  const w = SCREEN.width;
  const base = w < 360 ? 16 : w >= 768 ? 28 : SCREEN_PADDING_H;
  // iOS clips the last glyphs at the rounded edge. Keep Android padding as-is.
  return Platform.OS === 'ios' ? base + 6 : base;
};

/**
 * Android can pull a banner out to the screen edge.
 * On iPhone that negative margin widens the scroll view and cuts the right side,
 * so iOS stays inside the page padding.
 */
export const getHorizontalScrollBleedStyle = (
  paddingH: number = getScreenPaddingH(),
) =>
  Platform.OS === 'ios'
    ? { alignSelf: 'stretch' as const }
    : {
        marginHorizontal: -paddingH,
        alignSelf: 'stretch' as const,
      };

/** Standard horizontal list insets — flush left, breathing room on the right. */
export const HORIZONTAL_SCROLL_CONTENT = {
  paddingLeft: 0,
  paddingRight: SCREEN_PADDING_H,
} as const;
