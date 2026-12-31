import {
  AnimatePresence,
  MotionConfig,
  motion,
  type Transition,
  type Variants,
} from 'framer-motion';

export { AnimatePresence, MotionConfig, motion };

export const graniSpring: Transition = {
  type: 'spring',
  stiffness: 360,
  damping: 30,
  mass: 0.8,
};

export const graniSnappy: Transition = {
  type: 'spring',
  stiffness: 520,
  damping: 34,
  mass: 0.65,
};

export const graniSoft: Transition = {
  type: 'spring',
  stiffness: 190,
  damping: 25,
  mass: 0.9,
};

export const fadeInUp: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: { opacity: 1, y: 0, transition: graniSoft },
  exit: { opacity: 0, y: -8, transition: { duration: 0.14 } },
};

export const cardPress: Variants = {
  rest: { scale: 1 },
  press: { scale: 0.96, transition: graniSnappy },
};

export const pulseRing: Variants = {
  idle: { boxShadow: '0 0 0 0 rgba(15, 107, 62, 0)' },
  pulse: {
    boxShadow: [
      '0 0 0 0 rgba(15, 107, 62, 0.32)',
      '0 0 0 10px rgba(15, 107, 62, 0)',
    ],
    transition: { duration: 1.2, repeat: Infinity, ease: 'easeOut' },
  },
};

export const modalTransition: Variants = {
  hidden: { opacity: 0, scale: 0.96, y: 8 },
  visible: { opacity: 1, scale: 1, y: 0, transition: graniSpring },
  exit: { opacity: 0, scale: 0.98, y: 4, transition: { duration: 0.14 } },
};