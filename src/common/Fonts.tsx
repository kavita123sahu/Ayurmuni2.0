/**
 * Font family names linked via react-native.config.js assets.
 * Missing TTFs fall back to closest bundled face so iOS never drops to system font.
 */
export const Fonts = {
    PoppinsMedium: 'Poppins-Medium',
    Poppinslight: 'Poppins-Regular', // Light TTF not bundled — Regular fallback
    PoppinsBold: 'Poppins-Bold',
    PoppinsSemiBold: 'Poppins-SemiBold',
    PoppinsThin: 'Poppins-Regular', // Thin TTF not bundled — Regular fallback
    PoppinsBlack: 'Poppins-Black',
    PoppinsExtraBold: 'Poppins-ExtraBold',
    PoppinsExtraLight: 'Poppins-Regular', // ExtraLight TTF not bundled — Regular fallback
    PoppinsRegular: 'Poppins-Regular',
}
