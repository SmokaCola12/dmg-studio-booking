import clsx from 'clsx';
import { Drawer } from '@base-ui/react/drawer';
import { X } from 'lucide-react';

/**
 * Bottom sheet (phones and tablets) that becomes a centred panel on desktop (>= 1024px), with the same spring.
 * Built on Base UI Drawer: focus is trapped and restored, Escape closes, page scroll is locked, and on touch
 * it can be dragged down to dismiss. Styles live in styles/motion.css (.sheet*); the inner parts keep the
 * shared dialog class names (dialog-head, dialog-title, dialog-desc, dialog-close, dialog-actions).
 *
 * - `dismissible={false}`: no grabber, no close button, Escape / outside tap / drag do nothing
 *   (the caller's buttons are the only way out). Use with `alert` for a must-answer question.
 * - `alert`: role="alertdialog".
 * - `wide` / `narrow`: panel widths matching the old dialog-wide / dialog-narrow.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  wide = false,
  narrow = false,
  className,
  titleClassName,
  footerClassName,
  dismissible = true,
  alert = false,
  showClose = dismissible,
}) {
  const change = (next, details) => {
    if (!next && !dismissible) return;
    onOpenChange?.(next, details);
  };

  return (
    <Drawer.Root open={open} onOpenChange={change} disablePointerDismissal={!dismissible} swipeDirection="down">
      <Drawer.Portal>
        <Drawer.Backdrop className="sheet-backdrop" />
        <Drawer.Viewport className="sheet-viewport">
          <Drawer.Popup
            className={clsx('sheet', wide && 'sheet--wide', narrow && 'sheet--narrow', !dismissible && 'sheet--fixed', className)}
            role={alert ? 'alertdialog' : undefined}
          >
            {dismissible && <div className="sheet-grabber" aria-hidden="true" />}
            <Drawer.Content className="sheet-content" data-base-ui-swipe-ignore={dismissible ? undefined : ''}>
              {(title || showClose) && (
                <div className="dialog-head sheet-head">
                  <div>
                    {title && <Drawer.Title className={clsx('dialog-title', titleClassName)}>{title}</Drawer.Title>}
                    {description && <Drawer.Description className="dialog-desc">{description}</Drawer.Description>}
                  </div>
                  {showClose && (
                    <Drawer.Close className="dialog-close" aria-label="Close">
                      <X size={20} />
                    </Drawer.Close>
                  )}
                </div>
              )}
              {children}
              {footer && <div className={clsx('dialog-actions', footerClassName)}>{footer}</div>}
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
