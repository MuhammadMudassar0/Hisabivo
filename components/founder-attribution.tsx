import { brand } from "@/lib/brand";

export default function FounderAttribution({ expanded = false }: { expanded?: boolean }) {
  if (!expanded) return <span className="founder-credit">Founded by <strong>{brand.founder.name}</strong></span>;
  return <section id="founder" className="founder-profile" aria-labelledby="founder-heading">
    <span className="founder-monogram" aria-hidden="true">{brand.founder.name.split(" ").map(part => part[0]).join("")}</span>
    <div><h2 id="founder-heading">Meet the founder</h2><p className="founder-name">{brand.founder.name}</p><p className="founder-role">Founder of {brand.name}</p></div>
  </section>;
}
