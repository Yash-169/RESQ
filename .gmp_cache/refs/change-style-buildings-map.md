# Change the style of buildings on a map

This guide explains how to change the display style of buildings on a vector map
in the Maps JavaScript API using Cloud-based maps styling, and how to initialize
the map in your application with the associated Map ID.

## Overview

When you use a vector map in the Maps JavaScript API, buildings use the **3D**
style beginning at zoom level 17 and higher by default. If you want to display
only the 2D outlines of buildings for a cleaner appearance, you can select the
**Footprints** style in the Google Cloud Console style editor.

### Important Considerations & Limitations

*   **Availability:** This feature is visible on Android, iOS, Maps JavaScript
    API, and Maps Static API.
*   **Vector Maps Required:** 3D buildings and custom building styles require a
    Vector Map associated with a Map ID.
*   **Zoom Level:** Building styles are visible beginning at **zoom level 17 and
    higher**.
*   **Light vs. Dark Styles (Experimental):** This feature can only be set for
    light map styles in the editor. However, when you link a light map style
    that has custom building styles to a Map ID, these building styles also
    apply to the dark map style.
*   **3D Style Restrictions:** Stroke color and stroke width customizations are
    not available when the **3D** building style is selected.

--------------------------------------------------------------------------------

## Step 1: Set the building style in Google Cloud Console

Before writing your JavaScript code, configure the building style in your
reusable, cross-platform Cloud-based map style:

1.  Open the map style editor in the Google Cloud Console and **zoom in on the
    map enough to see buildings shown** (zoom level 17 or higher).
2.  In the **Map features** panel, select the settings gear icon to open the
    **Map Settings** menu.
3.  Choose your desired building representation:
    *   **To display buildings with a 3D outline:** Select **3D**. *(Note:
        Stroke color and stroke width customizations are not available for 3D
        style buildings).*
    *   **To display buildings with a 2D footprint:** Select **Footprints**.
4.  Save and publish your map style, and ensure it is associated with a **Map
    ID** configured for **JavaScript (Vector)**.

--------------------------------------------------------------------------------

## Step 2: Load the Map with your Map ID in JavaScript

To display the configured building style in your application, pass your `mapId`
in `google.maps.MapOptions` and set the `zoom` to `17` or higher.

### Vanilla JavaScript / TypeScript (Dynamic Library Import)

This pattern follows the modern `google.maps.importLibrary` workflow, derived
from official samples
([samples/add-map/index.ts](https://github.com/googlemaps/js-samples/blob/HEAD/samples/add-map/index.ts?utm_campaign=gmp_git_agentskills_v1)
and
[samples/map-id-style/index.ts](https://github.com/googlemaps/js-samples/blob/HEAD/samples/map-id-style/index.ts?utm_campaign=gmp_git_agentskills_v1)).

```typescript
let map: google.maps.Map;

async function initMap(): Promise<void> {
  // Request needed libraries
  const { Map } = await google.maps.importLibrary("maps") as google.maps.MapsLibrary;

  // Coordinates for Paris, France
  const position = { lat: 48.8566, lng: 2.3522 };

  // Instantiate the map at zoom level 17+ to make building styles visible
  map = new Map(
    document.getElementById("map") as HTMLElement,
    {
      center: position,
      zoom: 17, // Building styles (3D or Footprints) appear at zoom 17 and higher
      mapId: "YOUR_MAP_ID", // Replace with your Vector Map ID linked to your style
      internalUsageAttributionIds: ["gmp_git_agentskills_v1"],
    } as google.maps.MapOptions
  );
}

initMap();
```

### React (`@vis.gl/react-google-maps`)

If you are building a React application, pass the `mapId` and `defaultZoom={17}`
props to the `<Map>` component, following the pattern in
[examples/change-map-styles/src/app.tsx](https://github.com/visgl/react-google-maps/blob/HEAD/examples/change-map-styles/src/app.tsx?utm_campaign=gmp_git_agentskills_v1).

> **Note:** Changing the `mapId` prop dynamically at runtime forces a new
> `google.maps.Map` instance to be created, which affects the number of paid
> map-views.

```tsx
import React from 'react';
import { createRoot } from 'react-dom/client';
import { APIProvider, Map } from '@vis.gl/react-google-maps';

const API_KEY = process.env.GOOGLE_MAPS_API_KEY as string;

const App = () => {
  return (
    <APIProvider apiKey={API_KEY}>
      <Map
        defaultCenter={{ lat: 48.8566, lng: 2.3522 }}
        defaultZoom={17} // Zoom 17+ required to view 3D or Footprint building styles
        mapId="YOUR_MAP_ID" // Vector Map ID linked to your custom building style
        gestureHandling="greedy"
        internalUsageAttributionIds={['gmp_git_agentskills_v1']}
      />
    </APIProvider>
  );
};

export default App;

export function renderToDom(container: HTMLElement) {
  const root = createRoot(container);
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}
```

### HTML Web Component (`<gmp-map>`)

You can also initialize the styled map declaratively using the `<gmp-map>` web
component
([samples/web-components-map/index.ts](https://github.com/googlemaps/js-samples/blob/HEAD/samples/web-components-map/index.ts?utm_campaign=gmp_git_agentskills_v1)):

```html
<gmp-map
  center="48.8566,2.3522"
  zoom="17"
  map-id="YOUR_MAP_ID"
  internal-usage-attribution-ids="gmp_git_agentskills_v1"
></gmp-map>
```
