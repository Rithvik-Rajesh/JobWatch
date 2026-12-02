import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Props<T> {
  items: T[];
  onChange: (items: T[]) => void;
  /** Renders one item's fields; call `update` with the changed fields. */
  render: (item: T, update: (patch: Partial<T>) => void, index: number) => React.ReactNode;
  create: () => T;
  addLabel: string;
  /** Optional heading content shown left of the move and remove buttons. */
  head?: (item: T, update: (patch: Partial<T>) => void) => React.ReactNode;
  itemClassName?: string;
}

/** An editable, reorderable list: the building block for every repeated resume section. */
export function ItemList<T>({ items, onChange, render, create, addLabel, head, itemClassName }: Props<T>) {
  const update = (index: number) => (patch: Partial<T>) => onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const move = (index: number, by: number) => {
    const next = [...items];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    onChange(next);
  };
  return (
    <div className="grid gap-2.5">
      {items.map((item, index) => (
        <div key={index} className={cn("grid gap-2.5 rounded-2xl bg-muted/60 p-3", itemClassName)}>
          <div className="flex items-center gap-1">
            <div className="min-w-0 flex-1">{head?.(item, update(index))}</div>
            <Button variant="ghost" size="icon-xs" aria-label="Move up" disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp /></Button>
            <Button variant="ghost" size="icon-xs" aria-label="Move down" disabled={index === items.length - 1} onClick={() => move(index, 1)}><ArrowDown /></Button>
            <Button variant="ghost" size="icon-xs" aria-label="Remove" onClick={() => onChange(items.filter((_, i) => i !== index))}><Trash2 /></Button>
          </div>
          {render(item, update(index), index)}
        </div>
      ))}
      <Button variant="outline" size="sm" className="justify-self-start" onClick={() => onChange([...items, create()])}>
        <Plus />
        {addLabel}
      </Button>
    </div>
  );
}
