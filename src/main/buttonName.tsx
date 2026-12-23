import type {FC, ReactNode} from "react";

/** The name of a button, looking like the button, for text about it. It can't be pressed. */
export const ButtonName: FC<{children: ReactNode}> = ({children}) => <span className="button-name">{children}</span>;
