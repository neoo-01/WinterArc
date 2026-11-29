import React from 'react';
import { createPortal } from 'react-dom';

interface ModalPortalProps {
  children: React.ReactNode;
}

/**
 * Renders modals directly into `document.body` so `position: fixed` overlays
 * are never trapped or clipped by animated `transform` ancestors (such as tab
 * slide transitions).
 */
export const ModalPortal: React.FC<ModalPortalProps> = ({ children }) => {
  if (typeof document === 'undefined') return null;
  return createPortal(children, document.body);
};
