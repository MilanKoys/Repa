import type { ApiErrorCode } from '../enums/api-error-code.enum.js';
import type { HealthState } from '../enums/health-state.enum.js';

/** Envelope for every successful JSON response from the API. */
export interface ApiResponse<T> {
  data: T;
}

/** A single field-level validation problem. */
export interface ValidationIssue {
  /** Dot-separated path to the offending field, e.g. "roles.0". Empty for the whole body. */
  path: string;
  message: string;
}

/** Envelope for every error JSON response from the API. */
export interface ApiErrorResponse {
  error: {
    code: ApiErrorCode;
    message: string;
    details?: ValidationIssue[];
  };
}

export interface HealthStatus {
  status: HealthState;
  timestamp: string;
}
