// File: /components/canvas/menus/ContextMenu.tsx

import React, { useRef, useEffect, useState, forwardRef, useImperativeHandle, useCallback } from 'react';
import { createPortal } from 'react-dom';

// Z-index constants for layer management
export const CONTEXT_MENU_Z_INDEX = {
  DEFAULT: 50,
  HIGH: 100,
  OVERLAY: 999,
} as const;

// Type definitions
export interface ContextMenuProps {
  /** Whether the menu is open */
  isOpen: boolean;
  /** Position to render the menu at */
  anchorPoint: { x: number; y: number } | null;
  /** Callback when menu should close */
  onClose: () => void;
  /** Menu content */
  children: React.ReactNode;
  /** Optional container element for portal (defaults to document.body) */
  container?: HTMLElement;
  /** Optional z-index (defaults to CONTEXT_MENU_Z_INDEX.DEFAULT) */
  zIndex?: number;
  /** Optional class name for styling */
  className?: string;
  /** Boundary padding in pixels (defaults to 8) */
  boundaryPadding?: number;
  /** Optional callback when position is adjusted */
  onPositionAdjust?: (adjustedPos: { x: number; y: number }) => void;
}

export interface ContextMenuRef {
  /** Re-calculate and adjust menu position */
  adjustPosition: () => void;
  /** Get current menu element */
  getMenuElement: () => HTMLDivElement | null;
}

export interface MenuItemProps {
  /** Click handler */
  onClick?: () => void;
  /** Whether the item is disabled */
  disabled?: boolean;
  /** Optional icon */
  icon?: React.ReactNode;
  /** Item content */
  children: React.ReactNode;
  /** Optional class name */
  className?: string;
  /** Keyboard shortcut hint */
  shortcut?: string;
}

/**
 * A menu item component for use within ContextMenu.
 * Implements proper ARIA attributes and keyboard navigation.
 * 
 * @example
 * ```tsx
 * <ContextMenu.Item 
 *   icon={<EditIcon />} 
 *   onClick={handleEdit}
 *   shortcut="⌘E"
 * >
 *   Edit Node
 * </ContextMenu.Item>
 * ```
 */
export const MenuItem = React.memo<MenuItemProps>(({
  onClick,
  disabled = false,
  icon,
  children,
  className = '',
  shortcut,
}) => {
  const itemClassName = [
    'w-full',
    'px-4 py-2',
    'text-left text-sm',
    'flex items-center justify-between',
    'transition-colors',
    'focus:outline-none',
    disabled 
      ? 'opacity-50 cursor-not-allowed text-gray-400' 
      : 'hover:bg-gray-100 dark:hover:bg-gray-700 focus:bg-gray-100 dark:focus:bg-gray-700 cursor-pointer',
    className,
  ].filter(Boolean).join(' ');

  return (
    <button
      className={itemClassName}
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      role="menuitem"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
    >
      <span className="flex items-center gap-2">
        {icon && <span className="w-4 h-4 flex-shrink-0">{icon}</span>}
        <span>{children}</span>
      </span>
      {shortcut && (
        <span className="ml-3 text-xs text-gray-400">{shortcut}</span>
      )}
    </button>
  );
});

MenuItem.displayName = 'MenuItem';

/**
 * Menu separator component
 */
export const MenuSeparator = React.memo<{ className?: string }>(({ className = '' }) => (
  <hr 
    className={`my-1 border-gray-200 dark:border-gray-700 ${className}`.trim()} 
    role="separator"
    aria-orientation="horizontal"
  />
));

MenuSeparator.displayName = 'MenuSeparator';

/**
 * A reusable context menu component that renders at a specific position.
 * Uses React Portal to render outside the normal DOM hierarchy.
 * Automatically adjusts position to stay within viewport bounds.
 * 
 * @param {ContextMenuProps} props - Component props
 * @param {React.Ref<ContextMenuRef>} ref - Forwarded ref for imperative actions
 * @returns {React.ReactElement | null} The context menu or null if not open
 * 
 * @example
 * ```tsx
 * const menuRef = useRef<ContextMenuRef>(null);
 * 
 * <ContextMenu
 *   ref={menuRef}
 *   isOpen={isOpen}
 *   anchorPoint={anchorPoint}
 *   onClose={handleClose}
 * >
 *   <ContextMenu.Item onClick={handleEdit}>Edit</ContextMenu.Item>
 *   <ContextMenu.Separator />
 *   <ContextMenu.Item onClick={handleDelete}>Delete</ContextMenu.Item>
 * </ContextMenu>
 * ```
 * 
 * @note Menu items should be focusable elements (button, a, or elements with tabindex="0")
 * for proper keyboard navigation support.
 * 
 * @note When menu content changes dynamically after opening, call menuRef.current?.adjustPosition()
 * to recalculate position and prevent overflow.
 */
const ContextMenuBase = forwardRef<ContextMenuRef, ContextMenuProps>(({
  isOpen,
  anchorPoint,
  onClose,
  children,
  container,
  zIndex = CONTEXT_MENU_Z_INDEX.DEFAULT,
  className = '',
  boundaryPadding = 8,
  onPositionAdjust,
}, ref) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [adjustedPosition, setAdjustedPosition] = useState(anchorPoint);
  const mutationObserverRef = useRef<MutationObserver | null>(null);

  /**
   * Calculate adjusted position to keep menu within viewport
   */
  const calculateAdjustedPosition = useCallback(() => {
    if (!anchorPoint || !menuRef.current) return;

    const menu = menuRef.current;
    const { width: menuWidth, height: menuHeight } = menu.getBoundingClientRect();
    const { innerWidth: windowWidth, innerHeight: windowHeight } = window;

    let x = anchorPoint.x;
    let y = anchorPoint.y;

    // Adjust horizontal position if menu would overflow
    if (x + menuWidth + boundaryPadding > windowWidth) {
      x = Math.max(boundaryPadding, windowWidth - menuWidth - boundaryPadding);
    }

    // Adjust vertical position if menu would overflow
    if (y + menuHeight + boundaryPadding > windowHeight) {
      y = Math.max(boundaryPadding, windowHeight - menuHeight - boundaryPadding);
    }

    const newPosition = { x, y };
    setAdjustedPosition(newPosition);
    if (onPositionAdjust) {
      onPositionAdjust(newPosition);
    }
  }, [anchorPoint, boundaryPadding, onPositionAdjust]);

  /**
   * Set up position adjustment and mutation observer
   */
  useEffect(() => {
    if (!isOpen || !menuRef.current) return;

    // Initial position calculation
    calculateAdjustedPosition();

    // Watch for content changes that might affect size
    mutationObserverRef.current = new MutationObserver(() => {
      calculateAdjustedPosition();
    });

    mutationObserverRef.current.observe(menuRef.current, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class'],
    });

    return () => {
      mutationObserverRef.current?.disconnect();
    };
  }, [isOpen, calculateAdjustedPosition]);

  /**
   * Focus management
   */
  useEffect(() => {
    if (isOpen && menuRef.current) {
      menuRef.current.focus();
      
      // Focus first focusable element if exists
      const firstFocusable = menuRef.current.querySelector<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]'
      );
      if (firstFocusable) {
        firstFocusable.focus();
      }
    }
  }, [isOpen]);

  /**
   * Expose imperative methods
   */
  useImperativeHandle(ref, () => ({
    adjustPosition: calculateAdjustedPosition,
    getMenuElement: () => menuRef.current,
  }), [calculateAdjustedPosition]);

  /**
   * Handle keyboard events on the menu
   */
  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
    
    // Handle Tab navigation with focus trap
    if (event.key === 'Tab') {
      const focusableElements = menuRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]'
      );
      
      if (focusableElements && focusableElements.length > 0) {
        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];
        
        // Trap focus within menu
        if (event.shiftKey && document.activeElement === firstElement) {
          event.preventDefault();
          lastElement.focus();
        } else if (!event.shiftKey && document.activeElement === lastElement) {
          event.preventDefault();
          firstElement.focus();
        }
      }
    }
  };

  /**
   * Handle blur event to close menu when focus leaves
   */
  const handleBlur = (event: React.FocusEvent) => {
    const currentTarget = event.currentTarget;
    const relatedTarget = event.relatedTarget as Node | null;
    
    // Use setTimeout to allow checking after the focus has fully shifted
    setTimeout(() => {
      if (relatedTarget && !currentTarget.contains(relatedTarget)) {
        onClose();
      }
    }, 0);
  };

  // Don't render if not open
  if (!isOpen || !anchorPoint) {
    return null;
  }

  // Use clsx-like utility for className concatenation
  const menuClassName = [
    'fixed',
    'bg-white dark:bg-gray-800',
    'shadow-lg',
    'rounded-md',
    'border border-gray-200 dark:border-gray-700',
    'min-w-[160px]',
    'py-1',
    'focus:outline-none',
    className,
  ].filter(Boolean).join(' ');

  // Menu content
  const menuContent = (
    <div
      ref={menuRef}
      className={menuClassName}
      style={{
        top: adjustedPosition?.y ?? anchorPoint.y,
        left: adjustedPosition?.x ?? anchorPoint.x,
        zIndex: zIndex,
      }}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
      role="menu"
      aria-label="Context menu"
    >
      {children}
    </div>
  );

  // Use portal to render outside of parent DOM hierarchy
  if (typeof window !== 'undefined') {
    return createPortal(menuContent, container || document.body);
  }

  return null;
});

ContextMenuBase.displayName = 'ContextMenu';

// Create compound component with proper TypeScript support
export const ContextMenu = Object.assign(ContextMenuBase, {
  Item: MenuItem,
  Separator: MenuSeparator,
});