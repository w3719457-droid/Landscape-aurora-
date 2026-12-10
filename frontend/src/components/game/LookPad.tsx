import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";

import { mapDelta, useLandscape } from "@/src/components/Landscape";
import type { Game } from "@/src/game/engine";

export function LookPad({ game }: { game: React.RefObject<Game | null> }) {
  const { rotated } = useLandscape();
  const pan = Gesture.Pan()
    .runOnJS(true)
    .minDistance(0)
    .onChange((e) => {
      const g = game.current;
      if (!g) return;
      const d = mapDelta(rotated, e.changeX, e.changeY);
      g.input.lookDX += d.dx;
      g.input.lookDY += d.dy;
    });
  return (
    <GestureDetector gesture={pan}>
      <View style={StyleSheet.absoluteFill} testID="camera-look-pad" />
    </GestureDetector>
  );
}
