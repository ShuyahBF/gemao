import { createRoot } from "react-dom/client";
import App from "./App.jsx";
// Police Montserrat (libre, licence OFL), servie par le site lui-même : aucun appel à un serveur externe
import "@fontsource-variable/montserrat";
import "./index.css";

createRoot(document.getElementById("root")).render(<App />);
