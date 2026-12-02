import { Building2, Check } from "lucide-react";
import { useState } from "react";
import { CompanyLogo } from "@/components/company-logo";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Empty } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import type { Companies } from "@/features/companies/use-companies";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onClose: () => void;
  companies: Companies;
  onlySelected: boolean;
  onOnlySelected: (value: boolean) => void;
  canFetch: boolean;
  onFetch: () => void;
}

const tile = "flex items-center gap-2.5 rounded-lg border p-2.5 text-left";

export function CompaniesDialog({ open, onClose, companies, onlySelected, onOnlySelected, canFetch, onFetch }: Props) {
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(false);
  const { all, visible, selected, removed } = companies;
  const needle = search.trim().toLowerCase();
  const shown = (editing ? all : visible).filter((company) => !needle || company.name.toLowerCase().includes(needle));
  const count = selected.size;

  function close() {
    setEditing(false);
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Companies"
      className="max-w-3xl"
      description={editing ? `${visible.length} of ${all.length} shown. Changes save in this browser.` : `${count} of ${visible.length} selected`}
      toolbar={
        <div className="grid gap-2.5 px-5 pb-4">
          <div className="flex flex-wrap gap-2">
            <Input type="search" aria-label="Search companies" placeholder="Search companies…" value={search} onChange={(e) => setSearch(e.target.value)} className="min-w-40 flex-1" />
            {!editing && (
              <>
                <Button variant="outline" onClick={() => companies.select(visible.map((company) => company.id))}>Select all</Button>
                <Button variant="outline" onClick={() => companies.select([])}>Clear</Button>
              </>
            )}
            <Button variant={editing ? "secondary" : "outline"} aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? "Done editing" : "Edit list"}</Button>
          </div>
          <label className="flex w-fit items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={onlySelected} onChange={(e) => onOnlySelected(e.target.checked)} className="accent-primary" />
            Show jobs only from selected companies
          </label>
        </div>
      }
      footer={
        <>
          <Button variant="outline" onClick={close}>Done</Button>
          <Button disabled={!canFetch || editing} onClick={onFetch}>
            Fetch {count && count === visible.length ? "all listed" : count} {count === 1 ? "company" : "companies"}
          </Button>
        </>
      }
    >
      {!shown.length ? (
        <Empty icon={<Building2 />} title="No companies match" description="Use Edit list to add companies back." />
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2">
          {shown.map((company) => {
            const body = (
              <>
                <CompanyLogo name={company.name} className="size-8 text-xs" />
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium" title={company.name}>{company.name}</span>
              </>
            );
            if (editing)
              return (
                <div key={company.id} className={tile}>
                  {body}
                  <Button variant="outline" size="xs" aria-label={`${removed.has(company.id) ? "Add" : "Remove"} ${company.name}`} onClick={() => companies.toggleRemoved(company.id)}>
                    {removed.has(company.id) ? "Add" : "Remove"}
                  </Button>
                </div>
              );
            const on = selected.has(company.id);
            return (
              <button key={company.id} type="button" aria-pressed={on} onClick={() => companies.toggle(company.id)} className={cn(tile, "transition-colors", on ? "border-primary/50 bg-soft" : "hover:bg-muted")}
                title={company.last_success_at ? `Last fetched ${new Date(company.last_success_at).toLocaleString()}` : "Not fetched yet"}>
                {body}
                <span className="text-xs tabular-nums text-muted-foreground">{company.jobs ? plural(company.jobs, "job") : ""}</span>
                <Check className={cn("size-4 text-primary", !on && "invisible")} />
              </button>
            );
          })}
        </div>
      )}
    </Dialog>
  );
}
