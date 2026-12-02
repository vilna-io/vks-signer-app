// A card's own section heading: bold, compact, spaced from what follows.
export function SectionTitle({ children }: { children: string }) {
  return <h2 className="mb-2 text-base font-bold">{children}</h2>
}
