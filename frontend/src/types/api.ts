/**
 * Shared API error shape (axios-like).
 * Tumika badala ya `any` kwenye catch blocks.
 */
export interface ApiError {
  response?: {
    data?: {
      detail?: string;
      message?: string;
    };
    status?: number;
  };
  message?: string;
}

/**
 * Type guard: check kama kitu ni ApiError.
 */
export function isApiError(e: unknown): e is ApiError {
  return (
    typeof e === "object" &&
    e !== null &&
    ("response" in e || "message" in e)
  );
}

/**
 * Toa ujumbe wa error kwa usalama.
 */
export function getErrorMessage(e: unknown, fallback: string): string {
  if (isApiError(e)) {
    return (
      e.response?.data?.detail ||
      e.response?.data?.message ||
      e.message ||
      fallback
    );
  }
  if (e instanceof Error) return e.message || fallback;
  return fallback;
}
