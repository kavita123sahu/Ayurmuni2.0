// import React, { useMemo, useState } from 'react';
// import {
//   View,
//   Image,
//   StyleSheet,
//   StyleProp,
//   ViewStyle,
//   ImageStyle,
//   ImageResizeMode,
// } from 'react-native';
// import { Images } from '../common/Images';
// import { resolveDoctorProfileImageUri } from '../utils/doctorUtils';
// import { sanitizeImageUri } from '../utils/imageUtils';

// type Props = {
//   uri?: string | null;
//   doctor?: any;
//   name?: string;
//   size?: number;
//   /** Stretch to parent (list/grid photo slots) */
//   fill?: boolean;
//   /** circle = WhatsApp DP; rounded = rectangular card slot */
//   shape?: 'circle' | 'rounded';
//   borderRadius?: number;
//   style?: StyleProp<ViewStyle>;
//   imageStyle?: StyleProp<ImageStyle>;
//   /** Classic WhatsApp empty icon, or colored initials */
//   emptyMode?: 'icon' | 'initials';
//   /** cover crops to fill; contain shows the full photo */
//   resizeMode?: ImageResizeMode;
// };

// /**
//  * Doctor photo slot. Missing or broken images use the shared default portrait.
//  */
// const DoctorAvatar = ({
//   uri,
//   doctor,
//   size = 56,
//   fill = false,
//   shape = 'circle',
//   borderRadius,
//   style,
//   imageStyle,
//   resizeMode = 'cover',
// }: Props) => {
//   const resolvedUri = useMemo(() => {
//     const direct = sanitizeImageUri(String(uri || '').trim());
//     if (direct) return direct;
//     return sanitizeImageUri(resolveDoctorProfileImageUri(doctor));
//   }, [uri, doctor]);

//   const [failedUri, setFailedUri] = useState<string | null>(null);
//   const showPhoto = Boolean(resolvedUri) && failedUri !== resolvedUri;

//   const radius =
//     borderRadius != null
//       ? borderRadius
//       : shape === 'circle'
//         ? size / 2
//         : Math.max(10, Math.round(size * 0.18));

//   const boxStyle = fill
//     ? [styles.wrap, styles.fill, { borderRadius: radius }, style]
//     : [
//       styles.wrap,
//       {
//         width: size,
//         height: size,
//         borderRadius: radius,
//       },
//       style,
//     ];

//   const mediaStyle = fill
//     ? [styles.image, styles.fill, { borderRadius: radius }, imageStyle]
//     : [
//       styles.image,
//       {
//         width: size,
//         height: size,
//         borderRadius: radius,
//       },
//       imageStyle,
//     ];

//   return (
//     <View style={boxStyle}>
//       <Image
//         source={showPhoto ? { uri: resolvedUri } : Images.doctorDefaultAvatar}
//         style={mediaStyle}
//         resizeMode={'cover'}
//         onError={() => {
//           if (resolvedUri) setFailedUri(resolvedUri);
//         }}
//       />
//     </View>
//   );
// };

// export default React.memo(DoctorAvatar);

// const styles = StyleSheet.create({
//   wrap: {
//     overflow: 'hidden',
//     backgroundColor: '#EEF1F2',
//     alignItems: 'center',
//     justifyContent: 'center',
//     flexShrink: 0,
//   },
//   fill: {
//     ...StyleSheet.absoluteFillObject,
//     width: '100%',
//     height: '100%',
//   },
//   image: {
//     ...StyleSheet.absoluteFillObject,
//     width: '100%',
//     height: '100%',
//     backgroundColor: '#F4F7F6',
//   },
// });

import React, { useMemo, useState } from 'react';
import {
  View,
  Image,
  StyleSheet,
  StyleProp,
  ViewStyle,
  ImageStyle,
  ImageResizeMode,
} from 'react-native';

import { Images } from '../common/Images';
import { resolveDoctorProfileImageUri } from '../utils/doctorUtils';
import { sanitizeImageUri } from '../utils/imageUtils';

type Props = {
  uri?: string | null;
  doctor?: any;
  name?: string;
  size?: number;
  fill?: boolean;
  shape?: 'circle' | 'rounded';
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
  emptyMode?: 'icon' | 'initials';
  resizeMode?: ImageResizeMode;
};

const DoctorAvatar = ({
  uri,
  doctor,
  size = 56,
  fill = false,
  shape = 'circle',
  borderRadius,
  style,
  imageStyle,
  resizeMode = 'cover',
}: Props) => {
  const resolvedUri = useMemo(() => {
    const direct = sanitizeImageUri(String(uri || '').trim());

    if (direct) return direct;

    return sanitizeImageUri(resolveDoctorProfileImageUri(doctor));
  }, [uri, doctor]);

  const [failedUri, setFailedUri] = useState<string | null>(null);

  const showPhoto = Boolean(resolvedUri) && failedUri !== resolvedUri;

  const radius =
    borderRadius != null
      ? borderRadius
      : shape === 'circle'
        ? size / 2
        : Math.max(10, Math.round(size * 0.18));

  const boxStyle: StyleProp<ViewStyle> = [
    styles.wrap,
    fill
      ? styles.fill
      : {
          width: size,
          height: size,
        },
    { borderRadius: radius },
    style,
  ];

  const mediaStyle: StyleProp<ImageStyle> = [
    StyleSheet.absoluteFillObject,
    { borderRadius: radius },
    imageStyle,
  ];

  return (
    <View style={boxStyle}>
      <Image
        source={
          showPhoto
            ? { uri: resolvedUri as string }
            : Images.doctorDefaultAvatar
        }
        style={mediaStyle}
        resizeMode={resizeMode}
        onError={() => {
          if (resolvedUri) {
            setFailedUri(resolvedUri);
          }
        }}
      />
    </View>
  );
};

export default React.memo(DoctorAvatar);

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#EEF1F2',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },

  fill: {
    width: '100%',
    height: '100%',
    alignSelf: 'stretch',
  },
});
