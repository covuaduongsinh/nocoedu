import type { ReactElement } from 'react';
import { NativeSelect } from '#components/ui/native-select';

/**
 * A compact dropdown for a list filter (branch, class, status): a native select, which the phone's own picker opens,
 * with its label for assistive technology and the choice that means "no filter" first.
 */
export function FilterSelect(props: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly options: readonly { value: string; label: string }[];
  /** The text of the first choice, the one that applies no filter (its value is `allValue`). */
  readonly allLabel: string;
  readonly allValue?: string;
}): ReactElement {
  return (
    <NativeSelect
      aria-label={props.label}
      value={props.value}
      onChange={(event) => props.onChange(event.target.value)}
    >
      <option value={props.allValue ?? ''}>{props.allLabel}</option>
      {props.options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </NativeSelect>
  );
}
