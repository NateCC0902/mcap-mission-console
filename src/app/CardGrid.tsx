import type { CardKey } from "../bag/types";
import { useUi, DEFAULT_ORDER } from "../state/uiStore";
import { ErrorBoundary } from "./ErrorBoundary";
import GnssCard from "../cards/GnssCard";
import CameraCard from "../cards/CameraCard";
import ImuCard from "../cards/ImuCard";
import LidarCard from "../cards/LidarCard";
import RadarCard from "../cards/RadarCard";
import SonarCard from "../cards/SonarCard";
import PropulsionCard from "../cards/PropulsionCard";
import PowerCard from "../cards/PowerCard";
import CommsCard from "../cards/CommsCard";
import ComputeCard from "../cards/ComputeCard";
import RawStreamCard from "../cards/RawStreamCard";
import styles from "./CardGrid.module.css";

const CARDS: Record<CardKey, React.ComponentType> = {
  gnss: GnssCard,
  camera: CameraCard,
  imu: ImuCard,
  lidar: LidarCard,
  radar: RadarCard,
  sonar: SonarCard,
  prop: PropulsionCard,
  power: PowerCard,
  comms: CommsCard,
  system: ComputeCard,
  log: RawStreamCard,
};

export default function CardGrid() {
  const show = useUi((s) => s.show);
  return (
    <div className={styles.grid}>
      {DEFAULT_ORDER.map((key) => {
        if (!show[key]) return null;
        const Card = CARDS[key];
        return (
          <ErrorBoundary key={key} label={key}>
            <Card />
          </ErrorBoundary>
        );
      })}
    </div>
  );
}
