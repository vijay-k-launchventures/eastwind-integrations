// @shopify/app-bridge-types augments the global JSX namespace, but React 19
// uses React.JSX. Re-expose the App Bridge elements we use there.
import "react";

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "ui-nav-menu": globalThis.JSX.IntrinsicElements["ui-nav-menu"];
    }
  }
}
