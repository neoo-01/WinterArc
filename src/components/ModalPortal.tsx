/**
 * @file src/components/ModalPortal.tsx
 * Tiny React portal helper mounting modals into document.body so transforms/overflow never clip overlays.
 *
 * Links:
 * - Imports: none
 * - Imported by: src/components/AmbientMotionOptInModal.tsx, src/components/FoodTab.tsx, src/components/NaamSelectionModal.tsx, src/components/PastePlanModal.tsx, src/components/PWAInstallButton.tsx, src/components/SettingsModal.tsx, src/components/ShareCardModal.tsx (+6 more)
 * - Note: High fan-in shared primitive (14 importers). Keep mounted cleanly without z-index regressions.
 */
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
