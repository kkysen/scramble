import type {FC} from "react";
import {Scramble} from "./main/scramble";
import {Update} from "./main/update";
import {Version} from "./main/version";

export const App: FC = () => {
    return (
        <>
            <Scramble />
            <Update />
            <Version />
        </>
    );
};
