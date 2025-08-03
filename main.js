async function init() {
  const mymap = L.map("mapid", {
    center: [27.7017, 85.3206],
    zoom: 13,
    minZoom: 12,
    maxZoom: 16,
    maxBounds: [
      [27.6325, 85.25],
      [27.765, 85.465],
    ],
    maxBoundsViscosity: 1.0,
    layers: [
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }),
    ],
  });

  const customIcon = L.icon({
    iconUrl: "location.png",
    iconSize: [32, 32],
    iconAnchor: [16, 32],
  });

  // 1) Predefined points A, B, C
  const pointA = { lat: 27.700769, lng: 85.30014 };
  const pointB = { lat: 27.717245, lng: 85.32396 };
  const pointC = { lat: 27.717245, lng: 85.42396 };

  // 2) Static markers
  L.marker([pointA.lat, pointA.lng], { icon: customIcon })
    .addTo(mymap)
    .bindPopup("Point A")
    .openPopup();
  L.marker([pointB.lat, pointB.lng], { icon: customIcon })
    .addTo(mymap)
    .bindPopup("Point B");
  L.marker([pointC.lat, pointC.lng], { icon: customIcon })
    .addTo(mymap)
    .bindPopup("Point C");

  // 3) Static routes A→B and A→C
  getRouteFromOSRM(pointA, pointB, mymap);
  getRouteFromOSRM(pointA, pointC, mymap);

  // 4) Click-to-add marker (static)
  mymap.on("click", (e) => {
    const lat = e.latlng.lat,
      lng = e.latlng.lng;
    L.marker([lat, lng], { icon: customIcon })
      .addTo(mymap)
      .bindPopup(`<b>Latitude:</b> ${lat}<br><b>Longitude:</b> ${lng}`)
      .openPopup();
  });

  // 5) Dynamic route from current location → pointB
  const destination = pointB;
  let userMarker = null;
  let dynamicRouteLayer = null;
  let dynamicPopup = null;

  if ("geolocation" in navigator) {
    navigator.geolocation.watchPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;

        // a) update user marker
        if (!userMarker) {
          userMarker = L.marker([lat, lng], {
            icon: L.icon({
              iconUrl: "https://cdn-icons-png.flaticon.com/512/64/64113.png",
              iconSize: [30, 30],
              iconAnchor: [15, 30],
            }),
            title: "Your Location",
          })
            .addTo(mymap)
            .bindPopup("You are here")
            .openPopup();
          mymap.setView([lat, lng], 15);
        } else {
          userMarker.setLatLng([lat, lng]);
        }

        // b) remove previous dynamic route & popup
        if (dynamicRouteLayer) {
          mymap.removeLayer(dynamicRouteLayer);
          dynamicRouteLayer = null;
        }
        if (dynamicPopup) {
          mymap.closePopup(dynamicPopup);
          dynamicPopup = null;
        }

        // c) fetch & draw new dynamic route
        try {
          const url = `https://router.project-osrm.org/route/v1/driving/\
${lng},${lat};${destination.lng},${destination.lat}\
?overview=full&geometries=geojson&steps=true`;
          const res = await fetch(url);
          const data = await res.json();
          if (data.routes && data.routes.length > 0) {
            const route = data.routes[0];
            dynamicRouteLayer = L.geoJSON(route.geometry, {
              style: { color: "#00A14B", weight: 6, opacity: 0.8 },
            }).addTo(mymap);

            // optional: small dots at each maneuver
            route.legs[0].steps.forEach((step) => {
              const [stepLng, stepLat] = step.maneuver.location;
              L.circleMarker([stepLat, stepLng], {
                radius: 3,
                color: "white",
                fillColor: "white",
                fillOpacity: 1,
              }).addTo(mymap);
            });

            // d) distance popup at midpoint
            const midLat = (lat + destination.lat) / 2;
            const midLng = (lng + destination.lng) / 2;
            const distanceKm = (route.distance / 1000).toFixed(2);
            dynamicPopup = L.popup()
              .setLatLng([midLat, midLng])
              .setContent(`<b>Current → B:</b> ${distanceKm} km`)
              .openOn(mymap);
          }
        } catch (err) {
          console.error("Dynamic route fetch failed:", err);
        }
      },
      (err) => console.error("Geolocation error:", err),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 5000 }
    );
  } else {
    alert("Geolocation not supported by your browser");
  }
}

window.onload = init;

// unchanged helper for static routes
async function getRouteFromOSRM(start, end, map) {
  const url = `https://router.project-osrm.org/route/v1/driving/\
${start.lng},${start.lat};${end.lng},${end.lat}\
?overview=full&geometries=geojson&steps=true`;
  try {
    const response = await fetch(url);
    const data = await response.json();
    if (data.routes && data.routes.length > 0) {
      const route = data.routes[0];
      L.geoJSON(route.geometry, {
        style: { color: "#1153FF", weight: 10, opacity: 0.9 },
      }).addTo(map);
      route.legs[0].steps.forEach((step) => {
        const [lng, lat] = step.maneuver.location;
        L.circleMarker([lat, lng], {
          radius: 2,
          color: "white",
          fillColor: "white",
          fillOpacity: 1,
        }).addTo(map);
      });
      const distanceInKm = (route.distance / 1000).toFixed(2);
      L.popup()
        .setLatLng([(start.lat + end.lat) / 2, (start.lng + end.lng) / 2])
        .setContent(`<b>Distance:</b> ${distanceInKm} km`)
        .openOn(map);
    } else {
      alert("No route found");
    }
  } catch (err) {
    console.error(err);
    alert("Failed to fetch route");
  }
}
