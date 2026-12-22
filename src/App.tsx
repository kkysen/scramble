import type {FC} from "react";
import {Scramble} from "./main/scramble";
import {Version} from "./main/version";

export const App: FC = () => {
    return (
        <>
            <Scramble />
            <Version />
        </>
    );
};
