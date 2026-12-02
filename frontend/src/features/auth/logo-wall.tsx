import { CompanyLogo, companyHue } from "@/components/company-logo";
import { DOMAINS } from "@/lib/domains";

const NAMES = Object.keys(DOMAINS);
const COLUMNS = [0, 1, 2, 3].map((column) => NAMES.filter((_, index) => index % 4 === column).slice(0, 8));

/** A slowly drifting, tilted wall of the companies being watched. Decorative only. */
export function LogoWall() {
  return (
    <div aria-hidden="true" className="relative hidden overflow-hidden bg-muted lg:block">
      <div className="absolute -inset-40 flex rotate-12 justify-center gap-4">
        {COLUMNS.map((names, column) => (
          <div key={column} className="w-40 shrink-0">
            <div className="animate-drift motion-reduce:animate-none" style={{ animationDirection: column % 2 ? "reverse" : "normal", animationDuration: `${50 + column * 9}s` }}>
              {[...names, ...names].map((name, index) => (
                <div key={index} className="pb-4">
                  <div style={companyHue(name)} className="bg-tint grid h-44 place-items-center content-center gap-3 rounded-3xl border">
                    <CompanyLogo name={name} className="size-14 rounded-2xl text-xl shadow-md" />
                    <span className="px-2 text-center text-xs font-bold">{name}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
