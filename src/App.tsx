/**
 * Root React component wiring the top-level shell hierarchy:
 * - `ErrorBoundary` catches runtime render crashes across the entire app (including permission errors).
 * - `GymDataProvider` manages Firebase Auth, Firestore real-time sync, offline cache, and mutations.
 * - `AuthGateAndShell` handles sign-in, onboarding, navigation, lazy tab loading, and theme chrome.
 *
 * Imported by: `src/main.tsx`.
 */
import { AuthGateAndShell } from './AuthGateAndShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GymDataProvider } from './context/GymDataContext';

export default function App() {
  return (
    <ErrorBoundary>
      <GymDataProvider>
        <AuthGateAndShell />
      </GymDataProvider>
    </ErrorBoundary>
  );
}
