// A phone's own bar over the page in the ground's colour, so that the window is one piece up to its edge. Pi names its
// canvas there, by the theme or the device; the browser takes the first `theme-color` that applies, so ours goes first.
import { useEffect } from "react";

export function BarColour() {
	useEffect(() => {
		const root = document.documentElement;
		const ours = document.createElement("meta");
		ours.name = "theme-color";
		const paint = () => {
			ours.content = getComputedStyle(root).backgroundColor;
			document.head.prepend(ours);
		};
		paint();
		// Pi says the chosen theme on the root and puts its own colour first meanwhile.
		const chosen = new MutationObserver(paint);
		chosen.observe(root, { attributeFilter: ["data-color-scheme"] });
		const device = matchMedia("(prefers-color-scheme: dark)");
		device.addEventListener("change", paint);
		return () => {
			chosen.disconnect();
			device.removeEventListener("change", paint);
			ours.remove();
		};
	}, []);
	return null;
}
