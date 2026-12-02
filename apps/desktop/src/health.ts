export type Health = {
  status: string;
  deployment_mode: string;
  database: string;
};

export const localBackendUrl = "http://127.0.0.1:8765/api/v1/health";

export function isHealthy(health: Health): boolean {
  return health.status === "ok" && health.database === "connected";
}
