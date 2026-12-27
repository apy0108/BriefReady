import { useBackendHealth } from '@/hooks/useBackendHealth';
import { AppLayout } from '@/layouts/AppLayout';
import { HomePage } from '@/pages/HomePage';

export function App() {
  const { health, recheck } = useBackendHealth();

  return (
    <AppLayout health={health} onRetryHealth={recheck}>
      <HomePage health={health} />
    </AppLayout>
  );
}

export default App;
