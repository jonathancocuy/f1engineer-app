import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AskEngineerButton } from '../../components/AskEngineerButton';
import { CarPanel } from '../../components/panels/CarPanel';
import { MapDeltaPanel } from '../../components/panels/MapDeltaPanel';
import { PositionsPanel } from '../../components/panels/PositionsPanel';
import { TelemetryPanel } from '../../components/panels/TelemetryPanel';
import { TyresPanel } from '../../components/panels/TyresPanel';
import { useEngineerAvailability } from '../../state/telemetryStore';
import { colors } from '../../theme/colors';

// Content below this point (safe-area top + this strip) is reserved so the
// per-page content never sits under the page-dots indicator.
const DOTS_CLEARANCE = 36;
const PAGE_COUNT = 5;

export default function LiveScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const router = useRouter();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [activePage, setActivePage] = useState(0);
  const { carStopped, sessionUid } = useEngineerAvailability();

  // Keep the pager aligned to the active page across rotation (width changes).
  // +1: the extended pager has a cloned last page before index 0 (see below).
  useEffect(() => {
    scrollRef.current?.scrollTo({ x: (activePage + 1) * width, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width]);

  // Reading contentOffset continuously (rather than waiting for an "end"
  // event, which doesn't reliably fire for every drag/fling combination)
  // keeps the dots right whatever the page lands on. The clone pages map
  // onto the same real page their original does, so the dots never flicker
  // while one of them is on screen.
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const extendedPage = Math.round(e.nativeEvent.contentOffset.x / width);
    const page = (extendedPage - 1 + PAGE_COUNT) % PAGE_COUNT;
    setActivePage((prev) => (prev === page ? prev : page));
  };

  // Swiping past the real last/first page lands on its clone; once the swipe
  // settles there, silently (no animation) jump to the real page it's a copy
  // of, so the next swipe keeps going in the same direction forever.
  const onMomentumScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const extendedPage = Math.round(e.nativeEvent.contentOffset.x / width);
    if (extendedPage === 0) {
      scrollRef.current?.scrollTo({ x: PAGE_COUNT * width, animated: false });
    } else if (extendedPage === PAGE_COUNT + 1) {
      scrollRef.current?.scrollTo({ x: 1 * width, animated: false });
    }
  };

  const goToPage = (index: number) => {
    scrollRef.current?.scrollTo({ x: (index + 1) * width, animated: true });
    setActivePage(index);
  };

  const topClearance = insets.top + DOTS_CLEARANCE;
  // No floating tab bar to clear on this screen (FloatingTabBar hides itself
  // here), just the safe area plus a small margin.
  const bottomClearance = insets.bottom + 12;

  return (
    <View style={styles.container}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        onMomentumScrollEnd={onMomentumScrollEnd}
        scrollEventThrottle={16}
        contentOffset={{ x: width, y: 0 }}
        style={styles.pager}
      >
        {/* Clone of the last page, so swiping back from page 0 doesn't hit the pager's edge.
            Clones are never "active": they're only ever on screen for an instant mid-swipe,
            so they don't need live data — and, same as every off-screen real page below,
            re-rendering their full subtree (two separate SVG track maps, in MapDeltaPanel's
            case) on every ~18 Hz publish tick regardless of visibility was pegging the CPU
            on the real game's full telemetry load. */}
        <View style={{ width }}>
          <TelemetryPanel extraTopPadding={topClearance} extraBottomPadding={bottomClearance} active={false} />
        </View>
        <View style={{ width }}>
          <MapDeltaPanel active={activePage === 0} />
        </View>
        <View style={{ width }}>
          <TyresPanel extraTopPadding={topClearance} extraBottomPadding={bottomClearance} active={activePage === 1} />
        </View>
        <View style={{ width }}>
          <CarPanel extraTopPadding={topClearance} extraBottomPadding={bottomClearance} active={activePage === 2} />
        </View>
        <View style={{ width }}>
          <PositionsPanel extraTopPadding={topClearance} extraBottomPadding={bottomClearance} active={activePage === 3} />
        </View>
        <View style={{ width }}>
          <TelemetryPanel extraTopPadding={topClearance} extraBottomPadding={bottomClearance} active={activePage === 4} />
        </View>
        {/* Clone of the first page, so swiping past the last page doesn't hit the pager's edge. */}
        <View style={{ width }}>
          <MapDeltaPanel active={false} />
        </View>
      </ScrollView>

      <View style={[styles.dotsRow, { top: insets.top + 8 }]} pointerEvents="box-none">
        {Array.from({ length: PAGE_COUNT }).map((_, i) => (
          <Pressable key={i} hitSlop={8} onPress={() => goToPage(i)}>
            <View style={[styles.dot, i === activePage && styles.dotActive]} />
          </Pressable>
        ))}
      </View>

      {carStopped && sessionUid ? (
        <View
          style={[styles.engineerButtonWrap, { bottom: insets.bottom + 16, right: insets.right + 16 }]}
          pointerEvents="box-none"
        >
          <AskEngineerButton onPress={() => router.push({ pathname: '/engineer', params: { sessionUid } })} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  pager: {
    flex: 1,
  },
  dotsRow: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(238, 241, 246, 0.3)',
  },
  dotActive: {
    backgroundColor: colors.text,
  },
  engineerButtonWrap: {
    position: 'absolute',
  },
});
