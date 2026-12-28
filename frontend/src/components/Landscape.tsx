import { createContext, useContext } from "react";
import { Platform, useWindowDimensions, View } from "react-native";

type LandscapeInfo = { width: number; height: number; rotated: boolean };

const Ctx = createContext<LandscapeInfo>({ width: 0, height: 0, rotated: false });

export const useLandscape = () => useContext(Ctx);

// Always presents the app in landscape. Native devices are locked to landscape;
// if the window is still portrait (web preview / lock unsupported) the whole UI
// is rotated 90° so the game is always played in landscape.
export function LandscapeRoot({ children }: { children: React.ReactNode }) {
  const { width, height } = useWindowDimensions();
  const rotated = height > width;
  const w = rotated ? height : width;
  const h = rotated ? width : height;
  return (
    <Ctx.Provider value={{ width: w, height: h, rotated }}>
      <View style={{ flex: 1, backgroundColor: "#000", overflow: "hidden" }}>
        <View
          testID="landscape-root"
          style={
            rotated
              ? {
                  position: "absolute",
                  width: w,
                  height: h,
                  left: (width - w) / 2,
                  top: (height - h) / 2,
                  transform: [{ rotate: "90deg" }],
                }
              : { flex: 1 }
          }
        >
          {children}
        </View>
      </View>
    </Ctx.Provider>
  );
}

// Maps gesture deltas from screen space back into the rotated UI space (web only;
// native gesture coordinates are already local to the transformed view).
export function mapDelta(rotated: boolean, dx: number, dy: number) {
  if (rotated && Platform.OS === "web") return { dx: dy, dy: -dx };
  return { dx, dy };
}

export function mapPoint(rotated: boolean, x: number, y: number, size: number) {
  if (rotated && Platform.OS === "web") return { x: y, y: size - x };
  return { x, y };
}
