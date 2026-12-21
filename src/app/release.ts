const releasePattern = /^\d+\.\d+\.\d+$/u

/**
 * The release version this bundle was built as, as MAJOR.MINOR.PATCH without a
 * leading `v` or pre-release suffix. The release image build sets it from the
 * workflow's version input; development and other builds report 0.0.0.
 */
export function appRelease(): string {
  const value = import.meta.env.VITE_RELEASE_VERSION
  return value !== undefined && releasePattern.test(value) ? value : '0.0.0'
}
