export type ConnectionStatus = 'checking' | 'connected' | 'disconnected';

export interface HealthCheckResult {
  ok: boolean;
  status: ConnectionStatus;
  message: string;
  service?: string;
}
