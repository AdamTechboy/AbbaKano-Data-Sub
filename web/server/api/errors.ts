export type ApiErrorShape = {
  code: string;
  message: string;
  details?: unknown;
};

export type ApiEnvelope<T> =
  | { success: true; data: T }
  | { success: false; error: ApiErrorShape };

/** Known error codes shared between the API and the clients. */
export const ErrorCodes = {
  SETUP_REQUIRED: 'SETUP_REQUIRED',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  INVALID_PIN: 'INVALID_PIN',
  PIN_LOCKED: 'PIN_LOCKED',
  INSUFFICIENT_FUNDS: 'INSUFFICIENT_FUNDS',
  RATE_LIMITED: 'RATE_LIMITED',
  CONFLICT: 'CONFLICT',
  TRANSACTION_FAILED: 'TRANSACTION_FAILED',
  PENDING: 'TRANSACTION_PENDING',
  PROVIDER_ERROR: 'PROVIDER_ERROR',
  PAYMENT_ERROR: 'PAYMENT_ERROR',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];
