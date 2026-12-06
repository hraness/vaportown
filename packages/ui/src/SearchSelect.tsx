import { useLayoutEffect, useRef, type SelectHTMLAttributes } from "react";
import { enhanceSelect } from "./search-select.js";
import "@vaportown/ui/search-select.css";

type SearchSelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "multiple" | "size">;

export function SearchSelect(props: SearchSelectProps) {
  const select = useRef<HTMLSelectElement>(null);
  const control = useRef<ReturnType<typeof enhanceSelect> | null>(null);

  useLayoutEffect(() => {
    if (!select.current) return;
    const enhanced = enhanceSelect(select.current);
    control.current = enhanced;
    return () => {
      enhanced.destroy();
      control.current = null;
    };
  }, []);

  // React writes the selected value as a DOM property, which does not notify mutation observers.
  useLayoutEffect(() => { control.current?.sync(); }, [props.value]);

  return <span className="ui-select-slot"><select {...props} ref={select} /></span>;
}
