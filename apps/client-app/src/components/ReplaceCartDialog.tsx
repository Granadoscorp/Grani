import { useEffect } from 'react';
import { modalTransition, motion } from '@grani/ui';

interface ReplaceCartDialogProps {
  currentMerchantName: string;
  nextMerchantName: string;
  productName: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ReplaceCartDialog({
  currentMerchantName,
  nextMerchantName,
  productName,
  onConfirm,
  onCancel,
}: ReplaceCartDialogProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onCancel();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onCancel]);

  return (
    <motion.div
      className="dialog-backdrop"
      role="presentation"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
    >
      <motion.div
        className="dialog-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="replace-cart-title"
        aria-describedby="replace-cart-description"
        variants={modalTransition}
        initial="hidden"
        animate="visible"
        exit="exit"
      >
        <h2 id="replace-cart-title" className="dialog-title">
          ¿Vaciar tu carrito actual?
        </h2>
        <p id="replace-cart-description" className="dialog-text">
          Tu carrito ya tiene productos de <strong>{currentMerchantName}</strong>. Solo puedes pedir
          de un comercio a la vez. ¿Deseas vaciarlo para agregar <strong>{productName}</strong> de{' '}
          <strong>{nextMerchantName}</strong>?
        </p>

        <div className="dialog-actions">
          <button type="button" className="btn btn--secondary btn--full" onClick={onCancel}>
            Conservar carrito
          </button>
          <button type="button" className="btn btn--primary btn--full" onClick={onConfirm}>
            Vaciar y agregar
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
