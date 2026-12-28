import MaterialDesignIcons from "@react-native-vector-icons/material-design-icons";
import { Pressable, Text, View, ViewStyle } from "react-native";

import { makeStyles, useTheme } from "@/src/theme";

type Props = {
  icon: string;
  size?: number;
  onPressIn?: () => void;
  onPressOut?: () => void;
  onPress?: () => void;
  active?: boolean;
  accent?: string;
  label?: string;
  style?: ViewStyle;
  testID: string;
};

export function HudButton({ icon, size = 56, onPressIn, onPressOut, onPress, active, accent, label, style, testID }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.btn,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: active ? colors.warning : accent ?? colors.borderStrong,
          backgroundColor: active ? "rgba(255,210,63,0.25)" : colors.hud,
          transform: [{ scale: pressed ? 0.9 : 1 }],
        },
        style,
      ]}
    >
      <MaterialDesignIcons name={icon as any} size={size * 0.48} color={colors.onHud} />
      {label ? (
        <View style={styles.labelWrap}>
          <Text style={styles.label}>{label}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const useStyles = makeStyles((c) => ({
  btn: { alignItems: "center", justifyContent: "center", borderWidth: 2 },
  labelWrap: { position: "absolute", bottom: -14, paddingHorizontal: 6, borderRadius: 6, backgroundColor: c.hudStrong },
  label: { color: c.onHud, fontSize: 9, fontWeight: "700" },
}));
