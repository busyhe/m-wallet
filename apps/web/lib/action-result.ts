export type ActionErrorCode =
  | 'UNAUTHORIZED'
  | 'INVALID_INPUT'
  | 'NOT_FOUND'
  | 'CONFIGURATION_ERROR'
  | 'DATA_SOURCE_ERROR'

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: { code: ActionErrorCode; message: string } }

export function actionSuccess<T>(data: T): ActionResult<T> {
  return { ok: true, data }
}

export function actionFailure<T>(code: ActionErrorCode, message: string): ActionResult<T> {
  return { ok: false, error: { code, message } }
}
