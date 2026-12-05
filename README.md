# NEXUSFLOW

NEXUSFLOW is a real-time urban traffic-routing simulation built with React, TypeScript, and Three.js. Plan a trip by choosing a source and destination, then watch the vehicle travel through a procedural 3D city with curved roads, traffic, buildings, and trees.

## Run locally

```sh
npm install
npm run dev
```

## Simulation

- Choose distinct source and destination intersections before entering the map.
- Switch between fastest-time and shortest-distance routing.
- Use the traffic scenario selector or select a road to change its traffic state.
- Toggle emergency mode to prioritize emergency routing.
- The main vehicle runs at 60 km/h (1.5× the original 40 km/h simulation speed).

Run `npm run build` for a production build and `npm run lint` for lint checks.
