import 'leaflet/dist/leaflet.css';
import './style.css';
import { initAirportPicker } from './airportPicker.js';
import { createAirportMap } from './map.js';
import { initMonthPicker } from './travelMonth.js';
import { createRouteSession } from './routeSession.js';
import { createOriginColors } from './routeGeometry.js';

const monthSelect = document.querySelector('#travel-month');
const getMonth = initMonthPicker(monthSelect);
const colorFor = createOriginColors();
const routeStatus = document.querySelector('#route-status');
const updateMap = createAirportMap(document.querySelector('#map'), {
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