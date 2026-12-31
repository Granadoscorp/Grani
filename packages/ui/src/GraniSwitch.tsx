import { motion } from 'framer-motion';
import { graniSnappy } from './motion';

interface GraniSwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
}

export function GraniSwitch({
  checked,
  onCheckedChange,
  ariaLabel,
  disabled = false,
}: GraniSwitchProps) {
  return (
    <motion.button
      type="button"
      className="grani-switch"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      whileTap={disabled ? undefined : { scale: 0.94 }}
      onClick={() => onCheckedChange(!checked)}
    >
      <motion.span
        className="grani-switch-thumb"
        layout
        transition={graniSnappy}
        aria-hidden="true"
      />
    </motion.button>
  );
}
