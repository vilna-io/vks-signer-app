import { useTranslation } from 'react-i18next'
// A subsection heading inside a family's typed view. `first:mt-0` drops the
// top margin when it opens the view, so the surrounding card does not add a
// gap above its first heading.
export function ViewHeading({ children, id }: { children: string; id?: string }) {
  useTranslation('signing')
  return (
    <h3 className="mt-4 text-sm font-semibold first:mt-0" id={id}>
      {children}
    </h3>
  )
}
