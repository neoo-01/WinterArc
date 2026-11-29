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
