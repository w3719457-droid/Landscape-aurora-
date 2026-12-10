import MaterialDesignIcons from "@react-native-vector-icons/material-design-icons";
import { Pressable, Text, View } from "react-native";

import type { Game, HudSnapshot } from "@/src/game/engine";
import { WEAPONS } from "@/src/game/weapons";
import { makeStyles, useTheme } from "@/src/theme";

import { HudButton } from "./HudButton";

type Props = {
  game: React.RefObject<Game | null>;
  hud: HudSnapshot | null;
  onOpenWheel: () => void;
  onOpenJournal: () => void;
  onToggle: () => void;
};

function VehicleButton({ game, hud }: { game: React.RefObject<Game | null>; hud: HudSnapshot | null }) {
  const { colors } = useTheme();
  if (!hud?.driving && !hud?.canEnter && !hud?.interaction) return null;
  const label = hud.interaction ?? (hud.driving ? "EXIT VEHICLE" : `ENTER ${hud.canEnter?.toUpperCase() ?? "VEHICLE"}`);
  const icon = hud.driving ? "exit-run" : hud.interaction?.includes("TRUNK") ? "car-back" : hud.interaction?.includes("DOOR") ? "door-open" : hud.interaction?.includes("TALK") ? "account-voice" : hud.canEnter === "bike" ? "motorbike" : "car";
  return (
    <View style={{ position: "absolute", right: 176, bottom: 190 }}>
      <HudButton
        testID={hud.driving ? "exit-vehicle-button" : "enter-vehicle-button"}
        icon={icon}
        size={60}
        label={label.length > 13 ? label.slice(0, 12) : label}
        accent={colors.warning}
        onPress={() => {
          const g = game.current;
          if (g) g.input.action = true;
        }}
      />
    </View>
  );
}

export function ActionButtons({ game, hud, onOpenWheel, onOpenJournal, onToggle }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const w = WEAPONS[hud?.weaponIdx ?? 0];
  const inp = () => game.current?.input;
  const armed = !w.melee;

  if (hud?.driving) {
    return (
      <View style={styles.wrap} pointerEvents="box-none">
        <VehicleButton game={game} hud={hud} />
        <View style={[styles.abs, { right: 14, bottom: 92 }]}><HudButton testID="engine-toggle-button" icon="engine" size={48} label="ENGINE" onPress={() => game.current?.toggleVehicleControl("engine")} /></View>
        <View style={[styles.abs, { right: 72, bottom: 92 }]}><HudButton testID="headlights-toggle-button" icon="car-light-high" size={48} label="LIGHTS" onPress={() => game.current?.toggleVehicleControl("headlights")} /></View>
        <View style={[styles.abs, { right: 130, bottom: 92 }]}><HudButton testID="radio-toggle-button" icon="radio" size={48} label="RADIO" onPress={() => game.current?.toggleVehicleControl("radio")} /></View>
        <View style={[styles.abs, { right: 188, bottom: 92 }]}><HudButton testID="cockpit-view-button" icon="car-cog" size={48} label="VIEW" onPress={() => game.current?.toggleVehicleControl("view")} /></View>
        <View style={[styles.abs, { right: 246, bottom: 92 }]}><HudButton testID="vehicle-hazards-button" icon="alert" size={48} label="HAZARD" onPress={() => game.current?.toggleVehicleControl("hazards")} /></View>
        <View style={[styles.abs, { right: 72, bottom: 14 }]}><HudButton testID="vehicle-high-beams-button" icon="car-light-high" size={48} label="BEAM" onPress={() => game.current?.toggleVehicleControl("high-beams")} /></View>
        <View style={[styles.abs, { right: 130, bottom: 14 }]}><HudButton testID="vehicle-hood-button" icon="car-cog" size={48} label="HOOD" onPress={() => game.current?.toggleVehicleControl("hood")} /></View>
        <View style={[styles.abs, { right: 14, bottom: 14 }]}>
          <HudButton testID="journal-button" icon="chat-processing" size={58} accent={colors.brandPrimary} onPress={onOpenJournal} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <VehicleButton game={game} hud={hud} />
      {/* weapon selector */}
      <Pressable testID="weapon-select-button" onPress={onOpenWheel} style={({ pressed }) => [styles.weapon, pressed && { transform: [{ scale: 0.94 }] }]}>
        <MaterialDesignIcons name={w.icon as any} size={34} color={colors.onHud} />
        <Text style={styles.ammo} testID="weapon-ammo-text">
          {w.melee ? w.name.toUpperCase() : hud?.reloading ? "RELOAD" : w.id === "grenade" ? `${(hud?.clip ?? 0) + (hud?.reserve ?? 0)}` : `${hud?.clip ?? 0}/${hud?.reserve ?? 0}`}
        </Text>
      </Pressable>

      <View style={[styles.abs, { right: 92, bottom: 150 }]}>
        {armed ? (
          <HudButton
            testID="fire-button"
            icon="crosshairs"
            size={74}
            accent={colors.error}
            onPressIn={() => {
              const i = inp();
              if (i) {
                i.fire = true;
                i.fireTap = true;
              }
            }}
            onPressOut={() => {
              const i = inp();
              if (i) i.fire = false;
            }}
          />
        ) : (
          <HudButton
            testID="punch-button"
            icon={w.icon}
            size={74}
            onPressIn={() => {
              const i = inp();
              if (i) i.punch = true;
            }}
          />
        )}
      </View>
      {armed ? (
        <View style={[styles.abs, { right: 176, bottom: 96 }]}>
          <HudButton
            testID="melee-button"
            icon="hand-back-right"
            size={52}
            onPressIn={() => {
              const i = inp();
              if (i) i.punch = true;
            }}
          />
        </View>
      ) : null}
      <View style={[styles.abs, { right: 14, bottom: 150 }]}>
        <HudButton
          testID="sprint-button"
          icon="run-fast"
          active={hud?.sprint}
          onPress={() => {
            const i = inp();
            if (i) i.sprint = !i.sprint;
            onToggle();
          }}
        />
      </View>
      <View style={[styles.abs, { right: 14, bottom: 84 }]}>
        <HudButton
          testID="jump-button"
          icon="chevron-double-up"
          onPressIn={() => {
            const i = inp();
            if (i) i.jump = true;
          }}
        />
      </View>
      <View style={[styles.abs, { right: 92, bottom: 70 }]}>
        <HudButton
          testID="crouch-button"
          icon="chevron-double-down"
          size={52}
          active={hud?.crouch}
          onPress={() => {
            const i = inp();
            if (i) i.crouch = !i.crouch;
            onToggle();
          }}
        />
      </View>
      <View style={[styles.abs, { right: 14, bottom: 14 }]}>
        <HudButton testID="journal-button" icon="chat-processing" size={58} accent={colors.brandPrimary} onPress={onOpenJournal} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  wrap: { position: "absolute", right: 0, bottom: 0, width: 320, height: 330 },
  abs: { position: "absolute" },
  weapon: {
    position: "absolute",
    right: 14,
    bottom: 222,
    width: 96,
    height: 84,
    borderRadius: 42,
    backgroundColor: c.hud,
    borderWidth: 2,
    borderColor: c.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  ammo: { color: c.onHud, fontSize: 11, fontWeight: "800", marginTop: 2 },
}));
