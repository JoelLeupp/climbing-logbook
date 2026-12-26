import type { ErrorCode } from '@logbook/shared'

export class ApiError extends Error {
  readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 429
  readonly code: ErrorCode

  constructor(status: ApiError['status'], code: ErrorCode) {
    super(code)
    this.status = status
    this.code = code
  }
}
