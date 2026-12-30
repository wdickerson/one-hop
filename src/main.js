import 'leaflet/dist/leaflet.css';
import './style.css';
import { faGithub, faLinkedin } from '@fortawesome/free-brands-svg-icons';
import { initAirportPicker } from './airportPicker.js';
import { createAirportMap } from './map.js';
import { initMonthPicker } from './travelMonth.js';
import { createRouteSession } from './routeSession.js';
import { createOriginColors } from './routeGeometry.js';

const creditIcons = { github: faGithub, linkedin: faLinkedin };
for (const link of document.querySelectorAll('[data-credit-icon]')) {
	const { icon: [width, height, , , pathData] } = creditIcons[link.dataset.creditIcon];
	const ns = 'http://www.w3.org/2000/svg';
	const svg = document.createElementNS(ns, 'svg');
	svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
	svg.setAttribute('aria-hidden', 'true');
	const path = document.createElementNS(ns, 'path');
	path.setAttribute('fill', 'currentColor');
	path.setAttribute('d', pathData);
	svg.append(path);
	link.append(svg);
}

const monthSelect = document.querySelector('#travel-month');
const getMonth = initMonthPicker(monthSelect);
const colorFor = createOriginColors();
const routeStatus = document.querySelector('#route-status');
const mapContainer = document.querySelector('#map');
const controls = document.querySelector('.controls');
// The selected-airport row can appear, disappear, or wrap status text.
const updateControlsHeight = () => {
	mapContainer.style.setProperty('--controls-height', `${controls.getBoundingClientRect().height}px`);
};
new ResizeObserver(updateControlsHeight).observe(controls);
updateControlsHeight();

const updateMap = createAirportMap(mapContainer, {
	colorFor, onOriginClick: (code) => session.activate(code),
});
const session = createRouteSession({
	month: getMonth(),
	onUpdate(state) {
		updateMap(state);
		routeStatus.textContent = state.message;
		routeStatus.hidden = !state.message;
		routeStatus.classList.toggle('is-loading', state.busy);
		for (const button of document.querySelectorAll('.airport-activate')) {
			button.setAttribute('aria-busy', String(state.states[button.dataset.code] === 'loading'));
		}
	},
});
initAirportPicker({
	colorFor,
	onSelectionChange: session.setAirports,
	onAirportActivate: ({ code }) => session.activate(code),
});
monthSelect.addEventListener('change', () => session.changeMonth(getMonth()));