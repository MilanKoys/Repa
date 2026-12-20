/** Standard envelope for every JSON response from the API. */
export interface ApiResponse<T> {
  data: T;
  error?: string;
}

export interface HealthStatus {
  status: 'ok';
  timestamp: string;
}
