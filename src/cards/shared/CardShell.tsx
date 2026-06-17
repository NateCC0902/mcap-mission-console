import type { CSSProperties, ReactNode } from "react";
import type { CardKey } from "../../bag/types";
import { useUi } from "../../state/uiStore";
import { DragGrip } from "./icons";
import styles from "./shared.module.css";

// Every card's chrome (panel-spec §4 "Every card" + "Every card header").
// A draggable <section data-key> whose CSS order comes from uiStore; drag
// handlers port panel-spec §6e.
interface CardShellProps {
  cardKey: CardKey;
  title: string;
  subtitle: string;
  icon: ReactNode;
  /** card accent (icon tile + 0.08/0.18 alpha derivations) */
  accent: string;
  topicChip?: string;
  /** optional status badge (right of title) */
  badge?: ReactNode;
  /** optional inline control in the header (e.g. lidar mode toggle) */
  headerExtra?: ReactNode;
  /** flex shorthand + min-width per card (panel-spec §4.x) */
  flex: string;
  minWidth: number | string;
  bodyStyle?: CSSProperties;
  bodyClassName?: string;
  children: ReactNode;
}

export default function CardShell({
  cardKey,
  title,
  subtitle,
  icon,
  accent,
  topicChip,
  badge,
  headerExtra,
  flex,
  minWidth,
  bodyStyle,
  bodyClassName,
  children,
}: CardShellProps) {
  const order = useUi((s) => s.order.indexOf(cardKey));
  const dragStart = useUi((s) => s.dragStart);
  const dragEnd = useUi((s) => s.dragEnd);
  const reorder = useUi((s) => s.reorder);

  return (
    <section
      className={styles.card}
      data-key={cardKey}
      draggable
      style={{ order, flex, minWidth }}
      onDragStart={(e) => {
        dragStart(cardKey);
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", cardKey);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
      }}
      onDrop={(e) => {
        e.preventDefault();
        const src = (e.dataTransfer.getData("text/plain") || useUi.getState().dragKey) as CardKey;
        if (src) reorder(src, cardKey);
        dragEnd();
      }}
      onDragEnd={dragEnd}
    >
      <header className={styles.header}>
        <DragGrip style={{ cursor: "grab", flexShrink: 0 }} />
        <div
          className={styles.iconTile}
          style={{
            background: `${accent}14`,
            border: `1px solid ${accent}30`,
            color: accent,
          }}
        >
          {icon}
        </div>
        <div className={styles.titleBlock}>
          <div className={styles.title}>{title}</div>
          <div className={styles.subtitle}>{subtitle}</div>
        </div>
        {badge}
        {headerExtra}
        {topicChip && <span className={styles.topicChip}>{topicChip}</span>}
      </header>
      <div className={`${styles.body} ${bodyClassName ?? ""}`} style={bodyStyle}>
        {children}
      </div>
    </section>
  );
}
