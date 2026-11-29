export function getFieldErrorMessage(errors: ReadonlyArray<unknown>): string | undefined {
  for (const err of errors) {
    if (typeof err === 'string' && err.trim().length > 0) {
      return err
    }
    if (
      err &&
      typeof err === 'object' &&
      'message' in err &&
      typeof (err as { message?: unknown }).message === 'string'
    ) {
      const msg = (err as { message: string }).message
      if (msg.trim().length > 0) {
        return msg
      }
    }
  }
  return undefined
}
