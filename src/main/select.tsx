import type {FC} from "react";

export interface SelectOption {
    readonly value: string;
    readonly label: string;
}

export const Select: FC<{
    label: string;
    options: readonly SelectOption[];
    value: string | undefined;
    onChange: (value: string) => void;
}> = ({label, options, value, onChange}) => {
    return (
        <label>
            {label}
            <select value={value ?? ""} onChange={e => onChange(e.target.value)}>
                {value === undefined && (
                    <option value="" disabled>
                        Select...
                    </option>
                )}
                {options.map(e => (
                    <option key={e.value} value={e.value}>
                        {e.label}
                    </option>
                ))}
            </select>
        </label>
    );
};
