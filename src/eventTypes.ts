import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRightLeft,
  ScanLine,
  MoveDown,
  MoveUp,
  TriangleAlert,
  Check,
} from "lucide-react";
export const eventTypes = {
  entry: { label: "Entry", icon: ArrowDownLeft },
  exit: { label: "Exit", icon: ArrowUpRight },
  transfer: { label: "Transfer", icon: ArrowRightLeft },
  lost: { label: "Track lost", icon: ScanLine },
  cross_in: { label: "Crossed in", icon: MoveDown },
  cross_out: { label: "Crossed out", icon: MoveUp },
  capacity: { label: "Over capacity", icon: TriangleAlert },
  cleared: { label: "Back in range", icon: Check },
};
