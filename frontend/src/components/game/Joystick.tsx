import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";

import { mapPoint, useLandscape } from "@/src/components/Landscape";
import type { Game } from "@/src/game/engine";
import { makeStyles } from "@/src/theme";

const ZONE = 200;
const BASE = 130;
const KNOB = 58;
const R = (BASE - KNOB) / 2 + 8;

export function Joystick({ game }: { game: React.RefObject<Game | null> }) {
  const styles = useStyles();
  const { rotated } = useLandscape();
  const kx = useSharedValue(0);
  const ky = useSharedValue(0);

  const set = (sx: number, sy: number) => {
    const { x, y } = mapPoint(rotated, sx, sy, ZONE);
    let dx = x - ZONE / 2;
    let dy = y - ZONE / 2;
    const d = Math.hypot(dx, dy);
    if (d > R) {
      dx = (dx / d) * R;
      dy = (dy / d) * R;
    }
    kx.value = dx;
    ky.value = dy;
    const g = game.current;
    if (g) {
      g.input.moveX = dx / R;
      g.input.moveY = -dy / R;
    }
  };
  const reset = () => {
    kx.value = 0;
    ky.value = 0;
    const g = game.current;
    if (g) {
      g.input.moveX = 0;
      g.input.moveY = 0;
    }
  };

  const pan = Gesture.Pan()
    .runOnJS(true)
    .minDistance(0)
    .shouldCancelWhenOutside(false)
    .onBegin((e) => set(e.x, e.y))
    .onUpdate((e) => set(e.x, e.y))
    .onFinalize(reset);

  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: kx.value }, { translateY: ky.value }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <View style={styles.zone} testID="joystick-zone">
        <View style={styles.base}>
          <View style={styles.ring} />
          <Animated.View style={[styles.knob, knobStyle]} testID="joystick-knob" />
        </View>
      </View>
    </GestureDetector>
  );
}

const useStyles = makeStyles((c) => ({
  zone: { width: ZONE, height: ZONE, alignItems: "center", justifyContent: "center" },
  base: {
    width: BASE,
    height: BASE,
    borderRadius: BASE / 2,
    backgroundColor: c.hud,
    borderWidth: 2,
    borderColor: c.border,
    alignItems: "center",
    justifyContent: "center",
  },
  ring: {
    position: "absolute",
    width: BASE - 30,
    height: BASE - 30,
    borderRadius: (BASE - 30) / 2,
    borderWidth: 1,
    borderColor: c.border,
  },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: "rgba(255,255,255,0.35)",
    borderWidth: 2,
    borderColor: c.borderStrong,
  },
}));
