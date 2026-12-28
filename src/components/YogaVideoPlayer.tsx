import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  Pressable,
  Modal,
  StatusBar,
  Platform,
  LayoutChangeEvent,
} from 'react-native';
import Video, { SelectedTrackType, VideoRef } from 'react-native-video';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import TablerIcon from './TablerIcon';
import { Fonts } from '../common/Fonts';
import { formatYogaTime } from '../utils/yogaUtils';

type Props = {
  videoUri: string | null;
  posterUri?: string;
  seekTo?: number | null;
  onSeekHandled?: () => void;
};

const VOLUME_STEP = 0.2;

const YogaVideoPlayer = ({
  videoUri,
  posterUri,
  seekTo,
  onSeekHandled,
}: Props) => {
  const insets = useSafeAreaInsets();
  const inlineRef = useRef<VideoRef>(null);
  const fullRef = useRef<VideoRef>(null);
  const [paused, setPaused] = useState(true);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [failed, setFailed] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [barWidth, setBarWidth] = useState(1);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [aspectRatio, setAspectRatio] = useState(16 / 9);
  const currentRef = useRef(0);
  const wasFullscreenRef = useRef(false);
  currentRef.current = current;

  const activeRef = fullscreen ? fullRef : inlineRef;

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    if (wasFullscreenRef.current && !fullscreen) {
      inlineRef.current?.seek(Math.max(0, currentRef.current));
    }
    wasFullscreenRef.current = fullscreen;
  }, [fullscreen]);

  useEffect(() => {
    if (seekTo == null || !Number.isFinite(seekTo)) return;
    activeRef.current?.seek(Math.max(0, seekTo));
    setPaused(false);
    setCurrent(seekTo);
    onSeekHandled?.();
  }, [seekTo, fullscreen, onSeekHandled, activeRef]);

  useEffect(() => {
    if (!controlsVisible) return;
    const t = setTimeout(() => setControlsVisible(false), 2500);
    return () => clearTimeout(t);
  }, [controlsVisible]);

  const bumpVolume = useCallback((delta: number) => {
    setMuted(false);
    setVolume(v => Math.min(1, Math.max(0, Number((v + delta).toFixed(2)))));
  }, []);

  const onBarLayout = (e: LayoutChangeEvent) => {
    setBarWidth(Math.max(1, e.nativeEvent.layout.width));
  };

  const seekFromX = (x: number) => {
    if (!duration) return;
    const ratio = Math.min(1, Math.max(0, x / barWidth));
    const next = ratio * duration;
    activeRef.current?.seek(next);
    setCurrent(next);
  };

  const progress = duration > 0 ? Math.min(1, current / duration) : 0;
  const showControls = controlsVisible;
  const showPoster = Boolean(posterUri) && paused && current <= 0.05;

  const toggleControls = () => {
    setControlsVisible(visible => !visible);
  };

  const renderVideo = (isFull: boolean) => {
    const silenceInline =
      Platform.OS === 'ios' && fullscreen && !isFull;
    return (
    <Video
      ref={isFull ? fullRef : inlineRef}
      source={{ uri: videoUri as string }}
      style={styles.video}
      resizeMode="contain"
      paused={paused || silenceInline}
      muted={muted || silenceInline}
      volume={silenceInline ? 0 : volume}
      controls={false}
      selectedTextTrack={{ type: SelectedTrackType.DISABLED }}
      subtitleStyle={{ fontSize: 0, opacity: 0, paddingTop: 0, paddingBottom: 0 }}
      repeat={false}
      poster={posterUri || undefined}
      playInBackground={false}
      playWhenInactive={false}
      ignoreSilentSwitch="ignore"
      onError={() => setFailed(true)}
      onLoad={meta => {
        const width = Number(meta?.naturalSize?.width) || 0;
        const height = Number(meta?.naturalSize?.height) || 0;
        if (width > 0 && height > 0) {
          setAspectRatio(width / height);
        }
        setDuration(Number(meta?.duration) || 0);
        if (current > 0) {
          (isFull ? fullRef : inlineRef).current?.seek(current);
        }
      }}
      onProgress={p => {
        if (silenceInline) return;
        setCurrent(Number(p?.currentTime) || 0);
      }}
      onEnd={() => {
        if (silenceInline) return;
        setPaused(true);
        setCurrent(duration);
        setControlsVisible(true);
      }}
    />
    );
  };

  const renderStage = (isFull: boolean) => (
    <View style={isFull ? styles.fullScreen : [styles.frame, { aspectRatio }]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {renderVideo(isFull)}
      </View>
      {showPoster ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Image
            source={{ uri: posterUri }}
            style={styles.video}
            resizeMode="cover"
          />
        </View>
      ) : null}
      <Pressable
        style={[StyleSheet.absoluteFill, styles.tapLayer]}
        onPress={toggleControls}
      />
      {showPoster ? (
        <Pressable
          style={styles.posterPlay}
          onPress={() => {
            setPaused(false);
            setControlsVisible(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Play yoga session"
        >
          <TablerIcon name="play" size={22} color="#FFFFFF" />
        </Pressable>
      ) : null}
      {showControls && !showPoster ? renderControls(isFull) : null}
    </View>
  );

  const renderControls = (isFull: boolean) => {
    return (
      <View
        style={[
          styles.overlay,
          isFull && styles.overlayFull,
          isFull && { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 },
        ]}
        pointerEvents="box-none"
      >
        {isFull ? (
          <Pressable
            style={styles.topBtn}
            onPress={() => setFullscreen(false)}
            hitSlop={10}
          >
            <TablerIcon name="minimize" size={18} color="#FFFFFF" />
            <Text style={styles.topBtnText}>Minimize</Text>
          </Pressable>
        ) : null}

        <View style={styles.bottomBar}>
          <Pressable
            onPress={() => {
              setPaused(p => !p);
              setControlsVisible(true);
            }}
            hitSlop={8}
          >
            <TablerIcon
              name={paused ? 'play' : 'pause'}
              size={18}
              color="#FFFFFF"
            />
          </Pressable>

          <Text style={styles.time}>{formatYogaTime(current)}</Text>

          <Pressable
            style={styles.progressHit}
            onLayout={onBarLayout}
            onPress={e => seekFromX(e.nativeEvent.locationX)}
          >
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
            </View>
          </Pressable>

          <Text style={styles.time}>{formatYogaTime(duration)}</Text>

          <Pressable onPress={() => bumpVolume(-VOLUME_STEP)} hitSlop={8}>
            <TablerIcon name="minus" size={16} color="#FFFFFF" />
          </Pressable>
          <Pressable onPress={() => setMuted(m => !m)} hitSlop={8}>
            <TablerIcon
              name={muted || volume <= 0.01 ? 'volume-off' : 'volume'}
              size={18}
              color="#FFFFFF"
            />
          </Pressable>
          <Pressable onPress={() => bumpVolume(VOLUME_STEP)} hitSlop={8}>
            <TablerIcon name="plus" size={16} color="#FFFFFF" />
          </Pressable>

          <Pressable
            onPress={() => setFullscreen(v => !v)}
            hitSlop={8}
          >
            <TablerIcon
              name={isFull ? 'minimize' : 'maximize'}
              size={18}
              color="#FFFFFF"
            />
          </Pressable>
        </View>
      </View>
    );
  };

  if (!videoUri || failed) {
    return (
      <View style={[styles.frame, { aspectRatio }]}>
        {posterUri ? (
          <Image source={{ uri: posterUri }} style={styles.video} resizeMode="contain" />
        ) : (
          <View style={[styles.video, styles.emptyPoster]} />
        )}
        <View style={styles.fallback}>
          <TablerIcon name="video" size={28} color="#FFFFFF" />
          <Text style={styles.fallbackText}>Video unavailable</Text>
        </View>
      </View>
    );
  }

  return (
    <>
      {renderStage(false)}

      <Modal
        visible={fullscreen}
        animationType="fade"
        supportedOrientations={['portrait', 'landscape']}
        onRequestClose={() => setFullscreen(false)}
      >
        <StatusBar hidden />
        {renderStage(true)}
      </Modal>
    </>
  );
};

export default React.memo(YogaVideoPlayer);

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
  },
  fullScreen: {
    flex: 1,
    backgroundColor: '#000000',
  },
  video: {
    width: '100%',
    height: '100%',
  },
  emptyPoster: {
    backgroundColor: '#0F172A',
  },
  tapLayer: {
    zIndex: 1,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2,
    justifyContent: 'flex-end',
    backgroundColor: 'transparent',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  overlayFull: {
    justifyContent: 'space-between',
  },
  topBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15,23,42,0.55)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  topBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: Fonts.PoppinsMedium,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(15,23,42,0.55)',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  time: {
    color: '#E2E8F0',
    fontSize: 10,
    fontFamily: Fonts.PoppinsMedium,
    minWidth: 34,
  },
  progressHit: {
    flex: 1,
    height: 22,
    justifyContent: 'center',
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.28)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#34D399',
  },
  posterPlay: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginTop: -26,
    marginLeft: -26,
    zIndex: 3,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(13,97,78,0.88)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallback: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.28)',
    gap: 8,
  },
  fallbackText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: Fonts.PoppinsMedium,
  },
});
