import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';

import { t } from '@/i18n';

export type SheetPosition = 'compact' | 'expanded';

/** Distance (dp) or speed (dp/ms) that moves the panel to the next position. */
const DRAG_UP = 60;
const DRAG_DOWN = 100;
const FLICK = 0.5;

/**
 * Where the panel goes when released after a drag (spec 2, FR-037): up opens the full sheet,
 * down folds it and, already folded, closes it. Small drags stay where they were.
 */
export function settleSheet(move: {
  position: SheetPosition;
  dy: number;
  vy: number;
}): SheetPosition | 'dismiss' {
  const up = move.dy <= -DRAG_UP || move.vy <= -FLICK;
  const down = move.dy >= DRAG_DOWN || move.vy >= FLICK;
  if (move.position === 'compact') {
    if (up) return 'expanded';
    return down ? 'dismiss' : 'compact';
  }
  return down ? 'compact' : 'expanded';
}

interface Props {
  /** Shown folded: just enough for the basic information and its buttons. */
  header: ReactNode;
  /** Shown when slid up, under the header, scrollable. */
  children?: ReactNode;
  /** Slid down while folded, or Back while folded ("Volver a escanear", FR-038). */
  onDismiss: () => void;
  topInset?: number;
  bottomInset?: number;
}

/**
 * Panel that rises from the bottom over the camera with the height of its header, and slides up
 * to almost the whole screen (research R9). Built on React Native's Animated and PanResponder.
 */
export function BottomSheet({ header, children, onDismiss, topInset = 0, bottomInset = 0 }: Props) {
  const { height } = useWindowDimensions();
  const maxHeight = Math.max(0, height - topInset - 12);
  const [position, setPosition] = useState<SheetPosition>('compact');
  const [headerHeight, setHeaderHeight] = useState<number | null>(null);
  const [translateY] = useState(() => new Animated.Value(maxHeight));
  const hasBody = children !== null && children !== undefined && children !== false;

  const compactOffset =
    headerHeight === null ? maxHeight : Math.max(0, maxHeight - headerHeight - bottomInset);
  const target = position === 'expanded' ? 0 : compactOffset;

  // Kept in refs so the gesture handlers, created once, read the current values.
  const live = useRef({ position, target, maxHeight, onDismiss, hasBody });
  useLayoutEffect(() => {
    live.current = { position, target, maxHeight, onDismiss, hasBody };
  });

  useEffect(() => {
    Animated.spring(translateY, {
      toValue: target,
      useNativeDriver: true,
      bounciness: 0,
      speed: 18,
    }).start();
  }, [target, translateY]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (live.current.position === 'expanded') setPosition('compact');
      else live.current.onDismiss();
      return true;
    });
    return () => subscription.remove();
  }, []);

  // The ref is read only inside the gesture callbacks, never during render.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() =>
    PanResponder.create({
      // Taps go to the buttons; only a vertical drag moves the panel.
      onMoveShouldSetPanResponder: (_event, g) =>
        Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_event, g) => {
        const { target: base, maxHeight: max } = live.current;
        translateY.setValue(Math.min(max, Math.max(0, base + g.dy)));
      },
      onPanResponderRelease: (_event, g) => {
        const { position: from, hasBody: canExpand } = live.current;
        const next = settleSheet({ position: from, dy: g.dy, vy: g.vy });
        if (next === 'dismiss') {
          live.current.onDismiss();
          return;
        }
        const to = next === 'expanded' && !canExpand ? 'compact' : next;
        if (to === from) {
          Animated.spring(translateY, {
            toValue: live.current.target,
            useNativeDriver: true,
            bounciness: 0,
          }).start();
        }
        setPosition(to);
      },
    }),
  );

  const expanded = position === 'expanded';

  return (
    <Animated.View style={[styles.sheet, { height: maxHeight, transform: [{ translateY }] }]}>
      <View
        {...responder.panHandlers}
        onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}
      >
        {hasBody ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(expanded ? 'sheet.collapse' : 'sheet.expand')}
            accessibilityState={{ expanded }}
            onPress={() => setPosition(expanded ? 'compact' : 'expanded')}
            style={styles.bar}
          >
            <View style={styles.handle} />
          </Pressable>
        ) : (
          <View style={styles.bar}>
            <View style={styles.handle} />
          </View>
        )}
        <View style={styles.header}>{header}</View>
      </View>
      {hasBody && (
        <ScrollView
          scrollEnabled={expanded}
          accessibilityElementsHidden={!expanded}
          importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}
          contentContainerStyle={[styles.body, { paddingBottom: bottomInset + 24 }]}
        >
          {children}
        </ScrollView>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#F7F7FA',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    elevation: 12,
  },
  bar: { minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#888888' },
  header: { paddingHorizontal: 20, paddingBottom: 16, gap: 10 },
  body: { paddingHorizontal: 20, gap: 12 },
});
