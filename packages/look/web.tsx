// The look: style sheets alone. Importing them is all there is to it, so turning the plugin off gives Pi's own back.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import "./tokens.module.css";
import "./type.module.css";
import "./shapes.module.css";
import "./places.module.css";

export default defineFacet(() => undefined);
