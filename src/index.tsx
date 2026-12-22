import {StrictMode} from "react";
import {createRoot} from "react-dom/client";
import {App} from "./App";
import "./index.css";
import {persistIfInstalled} from "./main/persistence";

const root = document.querySelector("#root");
if (!root) {
    throw new Error("`#root` is missing from `index.html`");
}
createRoot(root).render(
    <StrictMode>
        <App />
    </StrictMode>,
);
void persistIfInstalled();
