/** Turns a failed admin request into a message in the admin's language. A 409 gets the caller's own wording. */
export function useAdminErrors() {
  const { t } = useI18n()
  return function describeError(e: unknown, conflict?: string): string {
    const status = (e as { statusCode?: number }).statusCode
    if (status === 409 && conflict) return conflict
    if (status === 400) return t('admin.errors.invalid')
    if (status === 401) return t('admin.errors.signedOut')
    if (status === 404) return t('admin.errors.notFound')
    return t('admin.errors.generic')
  }
}
