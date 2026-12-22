import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import type { WheelValues } from '../telemetry/packets';
import { colors, severityColor } from '../theme/colors';

interface CarDiagramProps {
  frontLeftWingDamage: number;
  frontRightWingDamage: number;
  rearWingDamage: number;
  floorDamage: number;
  diffuserDamage: number;
  sidepodDamage: number;
  gearBoxDamage: number;
  engineDamage: number;
  /** [RL, RR, FL, FR], the game's own wheel order. */
  tyresWear: WheelValues;
  tyresDamage: WheelValues;
}

const TIRE_FILL = '#15171c';

/** A tire: a dark capsule with a colored window inset, instead of a solid block. */
function Wheel({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <>
      <Rect x={x} y={y} width={28} height={54} rx={13} fill={TIRE_FILL} stroke={colors.textMuted} strokeWidth={1} />
      <Rect x={x + 5} y={y + 7} width={18} height={40} rx={8} fill={color} />
    </>
  );
}

/**
 * A schematic top-down car (nose at the top, rear wing at the bottom): not to
 * scale or anatomically exact, just enough shape — halo, wing endplates,
 * tires — for each colored zone to read as the part of the car it stands
 * for, at a glance while driving.
 */
export function CarDiagram({
  frontLeftWingDamage,
  frontRightWingDamage,
  rearWingDamage,
  floorDamage,
  diffuserDamage,
  sidepodDamage,
  gearBoxDamage,
  engineDamage,
  tyresWear,
  tyresDamage,
}: CarDiagramProps) {
  const wheelColor = (i: number) => severityColor(Math.max(tyresWear[i], tyresDamage[i]));
  const zoneStroke = { stroke: colors.background, strokeWidth: 1.5 };

  return (
    <View style={styles.container}>
      <Svg viewBox="0 0 220 340" style={styles.svg}>
        {/* Body outline */}
        <Path
          d="M110,30
             C124,30 130,48 128,64
             C127,79 147,100 160,123
             C169,133 172,139 172,149
             L172,211
             C172,221 168,227 158,235
             C147,245 139,255 135,267
             C132,277 129,285 129,299
             L91,299
             C91,285 88,277 85,267
             C81,255 73,245 62,235
             C52,227 48,221 48,211
             L48,149
             C48,139 51,133 60,123
             C73,100 93,79 92,64
             C90,48 96,30 110,30 Z"
          fill={colors.card}
          stroke={colors.textMuted}
          strokeWidth={1.5}
        />
        {/* Halo, over the cockpit */}
        <Circle cx={110} cy={112} r={15} fill="none" stroke={colors.textMuted} strokeWidth={3} />
        {/* Floor (peeks out from under the engine/gearbox) */}
        <Rect x={97} y={76} width={26} height={216} rx={5} fill={severityColor(floorDamage)} {...zoneStroke} />
        {/* Sidepods */}
        <Rect x={50} y={149} width={30} height={62} rx={6} fill={severityColor(sidepodDamage)} {...zoneStroke} />
        <Rect x={140} y={149} width={30} height={62} rx={6} fill={severityColor(sidepodDamage)} {...zoneStroke} />
        {/* Engine, behind the cockpit */}
        <Rect x={92} y={162} width={36} height={46} rx={4} fill={severityColor(engineDamage)} {...zoneStroke} />
        {/* Gearbox, ahead of the diffuser */}
        <Rect x={94} y={238} width={32} height={32} rx={4} fill={severityColor(gearBoxDamage)} {...zoneStroke} />
        {/* Diffuser */}
        <Path d="M64,271 L156,271 L136,299 L84,299 Z" fill={severityColor(diffuserDamage)} {...zoneStroke} />
        {/* Front wing (split left/right), with endplates at the tips */}
        <Rect x={22} y={16} width={84} height={12} rx={4} fill={severityColor(frontLeftWingDamage)} />
        <Rect x={114} y={16} width={84} height={12} rx={4} fill={severityColor(frontRightWingDamage)} />
        <Rect x={16} y={10} width={7} height={24} rx={2} fill={colors.textMuted} />
        <Rect x={197} y={10} width={7} height={24} rx={2} fill={colors.textMuted} />
        {/* Rear wing, with endplates */}
        <Rect x={22} y={306} width={176} height={13} rx={4} fill={severityColor(rearWingDamage)} />
        <Rect x={16} y={298} width={7} height={29} rx={2} fill={colors.textMuted} />
        <Rect x={197} y={298} width={7} height={29} rx={2} fill={colors.textMuted} />
        {/* Wheels: FL, FR, RL, RR */}
        <Wheel x={2} y={52} color={wheelColor(2)} />
        <Wheel x={190} y={52} color={wheelColor(3)} />
        <Wheel x={2} y={198} color={wheelColor(0)} />
        <Wheel x={190} y={198} color={wheelColor(1)} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 8,
  },
  svg: {
    width: 220,
    height: 340,
  },
});
