/** Keep the Product Details purchase bar pinned only while product info is on screen. */
export const isProductInfoStickyVisible = ({
  scrollY,
  viewportHeight,
  productInfoEndY,
  stickyBarHeight,
}: {
  scrollY: number;
  viewportHeight: number;
  productInfoEndY: number;
  stickyBarHeight: number;
}): boolean => {
  if (!(productInfoEndY > 0) || !(viewportHeight > 0)) {
    return true;
  }
  // Keep the overlay sticky only while product info is on screen.
  // Once the inline purchase bar above Trending reaches the viewport,
  // the overlay hides and the in-page bar scrolls away with the content.
  const barHeight = stickyBarHeight > 0 ? stickyBarHeight : 72;
  return scrollY + viewportHeight - barHeight < productInfoEndY;
};
