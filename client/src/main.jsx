import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/800.css";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/800.css";
import "@fontsource/montserrat/400.css";
import "@fontsource/montserrat/800.css";
import "@fontsource/playfair-display/400.css";
import "@fontsource/playfair-display/800.css";
import "@fontsource/bebas-neue/400.css";
import "@fontsource/anton/400.css";
import "./index.css";
import App from "./App.jsx";
import { preloadFonts } from "./lib/fonts.js";

preloadFonts();
ReactDOM.createRoot(document.getElementById("root")).render(<App />);
