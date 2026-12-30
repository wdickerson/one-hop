import L from 'leaflet';
import { displayCoordinates, routeArc } from './routeGeometry.js';

function selectedIcon(code, isDestination) {
  const label = document.createElement('span');
  label.className = 'airport-label';
  label.textContent = code;
  if (isDestination) {
    const check = document.createElement('span');
    check.className = 'airport-check';
    check.setAttribute('aria-hidden', 'true');
    check.textContent = ' ✓';
    label.append(check);
  }
  return L.divIcon({
    className: `airport-marker is-selected${isDestination ? ' is-destination' : ''}`,
    html: label, iconSize: [16, 16],
  });
}

function destinationPopup(airport, colorFor) {
  const content = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = `${airport.code} · ${airport.name}`;
  content.append(title);
  const operators = document.createElement('dl');
  const arrivalCodes = new Set();
  for (const { origin, arrival, isLocal, operators: airlines } of airport.connections) {
    const code = document.createElement('dt');
    code.textContent = origin;
    code.style.color = colorFor(origin);
    const names = document.createElement('dd');
    const summary = isLocal ? 'No flight needed' : airlines.map(({ name }) => name).join(', ') || 'Not listed';
    if (arrival) {
      arrivalCodes.add(arrival.code);
      const airportName = document.createElement('strong');
      airportName.textContent = arrival.name === arrival.code ? arrival.code : `${arrival.code} · ${arrival.name}`;
      names.append(airportName, document.createElement('br'), summary);
    } else names.textContent = summary;
    operators.append(code, names);
  }
  if (arrivalCodes.size > 1) {
    const notice = document.createElement('div');
    notice.className = 'route-popup-notice';
    const icon = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '⚠︎';
    notice.append(icon, ' Multiple airports shown');
    content.append(notice);
  }
  content.append(operators);
  return content;
}

const popupOptions = { className: 'route-popup', minWidth: 135, maxWidth: 215, autoPanPaddingTopLeft: [12, 100] };
const destinationIcon = L.divIcon({ className: 'destination-marker', iconSize: [14, 14] });
const destinationKey = (destination) => destination.kind === 'city' ? `city:${destination.code}` : destination.code;

const overviewZoom = 3;
const paddingTopLeft = L.point(28, 118);
const paddingBottomRight = L.point(28, 38);

export function createAirportMap(container, { colorFor = () => '#2563eb', onOriginClick = () => {} } = {}) {
  const map = L.map(container, { minZoom: 0, zoomControl: false });
  L.control.zoom({ position: 'topright' }).addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);

  const markers = new Map();
  const routes = L.layerGroup().addTo(map);
  const destinationMarkers = L.layerGroup().addTo(map);
  let lastBounds = '';
  const reset = () => map.setView([25, -25], overviewZoom, { animate: false });
  const fit = (bounds, originBounds) => {
    const fitZoom = map.getBoundsZoom(bounds, false, paddingTopLeft.add(paddingBottomRight));
    if (fitZoom >= overviewZoom) {
      map.fitBounds(bounds, { paddingTopLeft, paddingBottomRight, maxZoom: 7, animate: false });
      return;
    }

    // Don't let distant destinations pull the initial view away from the origins.
    // Cap only automatic zoom-out; manual zoom still works over the full range.
    const focus = originBounds.isValid() ? originBounds : bounds;
    const center = map.project(focus.getNorthEast(), overviewZoom)
      .add(map.project(focus.getSouthWest(), overviewZoom)).divideBy(2)
      .add(paddingBottomRight.subtract(paddingTopLeft).divideBy(2));
    map.setView(map.unproject(center, overviewZoom), overviewZoom, { animate: false });
  };
  reset();

  return ({ origins, destinations }) => {
    routes.clearLayers();
    destinationMarkers.clearLayers();
    const selectedCodes = new Set(origins.map(({ code }) => code));
    const destinationsByCode = new Map(destinations.map((airport) => [destinationKey(airport), airport]));
    // Include metro markers and actual arrival airports in the same world copy,
    // but never let a metro code replace an airport with the same code.
    const points = new Map(origins.map((airport) => [airport.code, airport]));
    for (const destination of destinations) {
      const key = destinationKey(destination);
      if (!points.has(key)) points.set(key, { code: key, coordinates: destination.coordinates });
      for (const { arrival } of destination.connections) {
        if (arrival && !points.has(arrival.code)) points.set(arrival.code, arrival);
      }
    }
    const positions = displayCoordinates([...points.values()]);
    for (const [code, marker] of markers) {
      if (!selectedCodes.has(code)) {
        marker.remove();
        markers.delete(code);
      }
    }
    const bounds = L.latLngBounds([]);
    const originBounds = L.latLngBounds([]);
    for (const { code, city, location } of origins) {
      const coordinates = positions.get(code);
      const destination = destinationsByCode.get(code);
      const isDestination = Boolean(destination);
      const label = isDestination ? `Show operators to ${code}` : `Load routes from ${code}`;
      let marker = markers.get(code);
      if (!marker) {
        marker = L.marker(coordinates, {
          icon: selectedIcon(code, isDestination), keyboard: true, zIndexOffset: 1000,
        }).addTo(map);
        marker.on('click', () => { if (!marker.getPopup()) onOriginClick(code); });
        markers.set(code, marker);
      } else if (marker.getElement().classList.contains('is-destination') !== isDestination) {
        marker.setIcon(selectedIcon(code, isDestination));
      }
      const element = marker.getElement();
      element.style.setProperty('--origin-color', colorFor(code));
      element.setAttribute('aria-label', label);
      marker.setLatLng(coordinates);
      if (destination) {
        marker.unbindTooltip();
        const content = destinationPopup(destination, colorFor);
        if (marker.getPopup()) marker.setPopupContent(content);
        else marker.bindPopup(content, popupOptions);
      } else {
        if (marker.getPopup()) marker.closePopup().unbindPopup();
        if (!marker.getTooltip()) {
          const tooltip = document.createElement('span');
          tooltip.textContent = [code, location || city].filter(Boolean).join(' · ');
          marker.bindTooltip(tooltip, { direction: 'bottom', offset: [0, 7] });
        }
      }
      bounds.extend(coordinates);
      originBounds.extend(coordinates);
    }
    for (const airport of destinations) {
      const key = destinationKey(airport);
      const coordinates = positions.get(key);
      if (!selectedCodes.has(key)) {
        const isMetro = airport.kind === 'city';
        const marker = L.marker(coordinates, { icon: destinationIcon })
          .bindPopup(destinationPopup(airport, colorFor), popupOptions).addTo(destinationMarkers);
        marker.getElement().setAttribute('aria-label', `Show operators to ${airport.code}${isMetro ? ` · ${airport.name}` : ''}`);
      }
      bounds.extend(coordinates);
      for (const { origin, arrival, isLocal } of airport.connections) {
        if (isLocal) continue;
        const arrivalCode = arrival?.code ?? airport.code;
        const arc = routeArc(positions.get(origin), positions.get(arrivalCode));
        L.polyline(arc, {
          color: colorFor(origin), weight: 1, opacity: 0.75, interactive: false,
          className: `route-arc route-from-${origin} route-to-${arrivalCode}`,
        }).addTo(routes);
        for (const point of arc) bounds.extend(point);
      }
    }
    const signature = JSON.stringify([...positions]);
    if (signature !== lastBounds) {
      if (bounds.isValid()) fit(bounds, originBounds);
      else reset();
      lastBounds = signature;
    }
  };
}