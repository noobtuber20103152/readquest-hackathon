/** An error whose message is safe to show to the person using the app. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export const notFound = (what: string) => new ApiError(404, "not_found", `${what} was not found.`);

/** A processing failure. `retryable` false means trying the same file again cannot help. */
export class ProcessingError extends Error {
  constructor(
    public code: string,
    message: string,
    public retryable = true,
  ) {
    super(message);
  }
}
