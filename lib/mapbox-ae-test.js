// ---- Year range: derived automatically, never needs editing each January ----
// First year on the slider. Latest year = this year, or the latest year found
// in any gallery's "Years" field, whichever is later.
const AE_FIRST_YEAR = 1999;
function aeLatestGalleryYear() {
    let latest = new Date().getFullYear();
    document.querySelectorAll('#location-list [id="years"]').forEach(function (el) {
        (el.value || "").split(",").forEach(function (y) {
            const n = parseInt(y, 10);
            if (!isNaN(n) && n > latest) latest = n;
        });
    });
    return latest;
}
let rangeYearFrom = String(AE_FIRST_YEAR);
let rangeYearTo = String(aeLatestGalleryYear());
// Push the bounds onto the Finsweet range slider before it initialises
// (rangeslider.js is loaded with defer, so it runs after this script).
(function aeSyncSliderBounds() {
    const wrapper = document.querySelector('[fs-rangeslider-element="wrapper"]');
    if (!wrapper) return;
    wrapper.setAttribute("fs-rangeslider-min", rangeYearFrom);
    wrapper.setAttribute("fs-rangeslider-max", rangeYearTo);
})();

// Apply the year filter to the map pins. Replaces the old pattern of adding a
// new map.on("idle") listener on every slider movement (which piled up).
function aeApplyYearFilter(selectedYears) {
    const apply = function () {
        if (!map.getLayer("marker-points")) return;
        map.setFilter("marker-points", [
            "any",
            ...selectedYears.map((year) => ["in", year, ["get", "years"]])
        ]);
    };
    if (map.getLayer("marker-points")) apply(); else map.once("idle", apply);
}
// ================== HOVER POLISH (Dec 2026) ==================
let aeLastContinentKey = "";
let aeHoverFilterKey = null;
let aeHoverFadeTimer = null;
const AE_HOVER_FILL = 0.16;
const AE_HOVER_LINE = 0.85;
const AE_FADE_IN = 220;
const AE_FADE_OUT = 180;

// Fade the hovered-country highlight in/out. Mapbox can't animate filter
// changes, so drop opacity to 0, swap the filter, then fade back up.
function aeHoverCountry(filter) {
    if (!map.getLayer("cfh") || !map.getLayer("cfh-line")) {
        if (map.getLayer("cfh")) map.setFilter("cfh", filter);
        return;
    }
    const empty = Array.isArray(filter) && filter[0] === "==" && filter[2] === "";
    const key = JSON.stringify(filter);
    if (key === aeHoverFilterKey) return;
    aeHoverFilterKey = key;
    clearTimeout(aeHoverFadeTimer);

    if (empty) {
        map.setPaintProperty("cfh", "fill-opacity-transition", { duration: AE_FADE_OUT, delay: 0 });
        map.setPaintProperty("cfh-line", "line-opacity-transition", { duration: AE_FADE_OUT, delay: 0 });
        map.setPaintProperty("cfh", "fill-opacity", 0);
        map.setPaintProperty("cfh-line", "line-opacity", 0);
        aeHoverFadeTimer = setTimeout(function () {
            map.setFilter("cfh", filter);
            map.setFilter("cfh-line", filter);
        }, AE_FADE_OUT + 20);
        return;
    }
    map.setPaintProperty("cfh", "fill-opacity-transition", { duration: 0, delay: 0 });
    map.setPaintProperty("cfh-line", "line-opacity-transition", { duration: 0, delay: 0 });
    map.setPaintProperty("cfh", "fill-opacity", 0);
    map.setPaintProperty("cfh-line", "line-opacity", 0);
    map.setFilter("cfh", filter);
    map.setFilter("cfh-line", filter);
    requestAnimationFrame(function () {
        map.setPaintProperty("cfh", "fill-opacity-transition", { duration: AE_FADE_IN, delay: 0 });
        map.setPaintProperty("cfh-line", "line-opacity-transition", { duration: AE_FADE_IN, delay: 0 });
        map.setPaintProperty("cfh", "fill-opacity", AE_HOVER_FILL);
        map.setPaintProperty("cfh-line", "line-opacity", AE_HOVER_LINE);
    });
}

// Map boundary names that differ from the CMS country names.
const AE_COUNTRY_ALIASES = {
    "Lao PDR": "Laos",
    "Bosnia and Herz.": "Bosnia",
    "N. Cyprus": "Cyprus",
    "Myanmar": "Myanmar (Burma)",
    "Czech Rep.": "Czechia"
};

function aeGalleriesFor(boundaryName) {
    const names = [boundaryName, AE_COUNTRY_ALIASES[boundaryName]].filter(Boolean)
        .map(function (n) { return n.toLowerCase(); });
    const from = parseInt(rangeYearFrom, 10), to = parseInt(rangeYearTo, 10);
    const seen = {};
    const out = [];
    mapLocations.features.forEach(function (f) {
        const c = (f.properties.country || "").toLowerCase();
        if (names.indexOf(c) === -1 || seen[f.properties.id]) return;
        let years = f.properties.years;
        if (typeof years === "string") { try { years = JSON.parse(years); } catch (e) { years = years.split(","); } }
        years = (years || []).map(function (y) { return String(y).trim(); }).filter(Boolean);
        const inRange = years.filter(function (y) { const n = parseInt(y, 10); return n >= from && n <= to; });
        if (!inRange.length) return;
        seen[f.properties.id] = true;
        const tmp = document.createElement("div");
        tmp.innerHTML = f.properties.description || "";
        const nameEl = tmp.querySelector(".locations-map_name");
        out.push({ name: nameEl ? nameEl.textContent.trim() : "", years: years });
    });
    return out;
}

function aeYearsLabel(years) {
    const nums = years.map(function (y) { return parseInt(y, 10); })
        .filter(function (n) { return !isNaN(n); }).sort(function (a, b) { return a - b; });
    if (!nums.length) return "";
    if (nums[0] === nums[nums.length - 1]) return String(nums[0]);
    return nums[0] + "–" + nums[nums.length - 1];
}

function aeEscape(t) {
    return String(t).replace(/[&<>"]/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
}

function aeInitHoverExtras() {
    // Hover label styles (kept here so the live CSS file stays untouched).
    const css = document.createElement("style");
    css.textContent =
        ".ae-hover-tip{pointer-events:none;}" +
        ".ae-hover-tip .mapboxgl-popup-content{background:rgba(0,0,0,.88);padding:8px 12px;border-radius:3px;" +
        "font-size:11px;line-height:16px;letter-spacing:1.5px;text-transform:uppercase;color:#fff;" +
        "animation:aeTipIn .18s ease;}" +
        "@keyframes aeTipIn{from{opacity:0;transform:translateY(2px)}to{opacity:1;transform:none}}" +
        ".ae-hover-tip .mapboxgl-popup-tip{display:none;}" +
        ".ae-hover-tip .ae-tip-country{font-weight:700;}" +
        ".ae-hover-tip .ae-tip-gallery{opacity:.75;letter-spacing:.5px;text-transform:none;font-size:12px;}" +
        ".ae-hover-tip .ae-tip-cta{margin-top:4px;opacity:.55;font-size:10px;letter-spacing:1.5px;}";
    document.head.appendChild(css);

    // Pins grow slightly on hover via a second layer drawn on top.
    function addPinHoverLayer() {
        if (map.getLayer("marker-points-hover")) return true;
        if (!map.getSource("points") || !map.hasImage("inactive-marker")) return false;
        map.addLayer({
            id: "marker-points-hover",
            type: "symbol",
            source: "points",
            layout: { "icon-image": "inactive-marker", "icon-allow-overlap": true, "icon-size": 1.35 },
            filter: ["==", ["get", "id"], "__none__"]
        });
        return true;
    }
    if (!addPinHoverLayer()) {
        map.on("idle", function tryAdd() { if (addPinHoverLayer()) map.off("idle", tryAdd); });
    }
    map.on("mousemove", "marker-points", function (e) {
        if (!map.getLayer("marker-points-hover") || !e.features.length) return;
        map.setFilter("marker-points-hover", ["==", ["get", "id"], e.features[0].properties.id]);
    });
    map.on("mouseleave", "marker-points", function () {
        if (map.getLayer("marker-points-hover")) map.setFilter("marker-points-hover", ["==", ["get", "id"], "__none__"]);
    });

    // Recentre only once the map has been zoomed all the way back out.
    map.on("zoomend", function () {
        if (map.getZoom() <= initialZoomLevel + 0.02) {
            aeLastFlyZoom = null;
            map.easeTo({ center: [10, 3], duration: 900 });
        }
    });

    // Touch screens have no hover, so skip the cursor label there.
    if (!(window.matchMedia && window.matchMedia("(hover: hover)").matches)) return;

    const tip = new mapboxgl.Popup({
        closeButton: false, closeOnClick: false, offset: 16,
        className: "ae-hover-tip", maxWidth: "280px"
    });
    let tipKey = "";
    map.on("mousemove", function (e) {
        const feats = map.queryRenderedFeatures(e.point, { layers: ["cf"] });
        const name = feats.length ? feats[0].properties.name : "";
        const galleries = name ? aeGalleriesFor(name) : [];
        if (!galleries.length) {
            if (tip.isOpen()) tip.remove();
            tipKey = "";
            return;
        }
        const display = (AE_COUNTRY_ALIASES[name] && name !== "Myanmar") ? AE_COUNTRY_ALIASES[name] : name;
        const canEnter = aeCanEnter();
        const key = name + "|" + rangeYearFrom + "|" + rangeYearTo + "|" + canEnter;
        if (key !== tipKey) {
            tipKey = key;
            let html = '<div class="ae-tip-country">' + aeEscape(display) + "</div>";
            galleries.slice(0, 4).forEach(function (g) {
                const title = (g.name && g.name.toLowerCase() !== display.toLowerCase() && g.name.toLowerCase() !== name.toLowerCase()) ? g.name : "";
                const label = [title, aeYearsLabel(g.years)].filter(Boolean).join(" · ");
                if (label) html += '<div class="ae-tip-gallery">' + aeEscape(label) + "</div>";
            });
            if (galleries.length > 4) html += '<div class="ae-tip-gallery">+' + (galleries.length - 4) + " more</div>";
            html += canEnter ? '<div class="ae-tip-cta">View gallery \u2192</div>' : '<div class="ae-tip-cta">Click to zoom in</div>';
            tip.setHTML(html);
        }
        tip.setLngLat(e.lngLat);
        if (!tip.isOpen()) tip.addTo(map);
    });
    map.getCanvas().addEventListener("mouseleave", function () {
        if (tip.isOpen()) tip.remove();
        tipKey = "";
        aeHoverCountry(["==", "name", ""]);
    });
}
// ================ END HOVER POLISH ================

// ================== CLICK: FLY TO COUNTRY, THEN OPEN GALLERY ==================
const AE_FLY_SPEED = 0.7;        // map default is 1.2; lower = slower
const AE_COUNTRY_FLY_MS = 1800;  // time to frame the clicked country
const AE_COUNTRY_MAX_ZOOM = 3.6;  // same as the map's normal zoom limit
let aeNavigating = false;
let aeCountryShapes = null;

// Full country outlines (the same file the map uses), so zooming isn't thrown
// off by the map's internal tiling.
fetch("https://d2ad6b4ur7yvpq.cloudfront.net/naturalearth-3.3.0/ne_50m_admin_0_countries.geojson")
    .then(function (r) { return r.json(); })
    .then(function (gj) {
        aeCountryShapes = {};
        (gj.features || []).forEach(function (f) {
            if (f.properties && f.properties.name) aeCountryShapes[f.properties.name] = f.geometry;
        });
    })
    .catch(function () { aeCountryShapes = {}; });

function aeRingBounds(ring) {
    let w = 180, s = 90, e = -180, n = -90;
    ring.forEach(function (c) {
        if (c[0] < w) w = c[0]; if (c[0] > e) e = c[0];
        if (c[1] < s) s = c[1]; if (c[1] > n) n = c[1];
    });
    return [[w, s], [e, n]];
}

function aePointInRing(pt, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
        if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
}

// Bounds of the part of the country that was clicked (so France frames
// mainland France, not its overseas territories).
function aeCountryBounds(name, lngLat) {
    const geom = aeCountryShapes && aeCountryShapes[name];
    if (!geom) return null;
    const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.type === "MultiPolygon" ? geom.coordinates : [];
    if (!polys.length) return null;
    const pt = [lngLat.lng, lngLat.lat];
    let pick = polys.find(function (p) { return aePointInRing(pt, p[0]); });
    if (!pick) {
        // e.g. clicked a pin just off the coast: use the largest part
        pick = polys.slice().sort(function (a, b) {
            const ba = aeRingBounds(a[0]), bb = aeRingBounds(b[0]);
            return (bb[1][0] - bb[0][0]) * (bb[1][1] - bb[0][1]) - (ba[1][0] - ba[0][0]) * (ba[1][1] - ba[0][1]);
        })[0];
    }
    return aeRingBounds(pick[0]);
}

function aeClickIsGallery(e) {
    if (map.queryRenderedFeatures(e.point, { layers: ["marker-points"] }).length) return true;
    const feats = map.queryRenderedFeatures(e.point, { layers: ["cf"] });
    if (!feats.length) return false;
    const name = feats[0].properties.name;
    const alias = AE_COUNTRY_ALIASES[name];
    return allCountryNames.indexOf(name) !== -1 || (alias && allCountryNames.indexOf(alias) !== -1) ||
        name === "Myanmar" || name === "N. Cyprus";
}

let aeLastClickAt = 0;
let aeLastFlyZoom = null;
const AE_ENTER_ZOOM = 2.5;   // at or beyond this zoom, a click opens the gallery

// Zoom level at which a click on a gallery country opens it instead of zooming.
function aeEnterThreshold() {
    return aeLastFlyZoom ? Math.min(AE_ENTER_ZOOM, aeLastFlyZoom - 0.05) : AE_ENTER_ZOOM;
}
function aeCanEnter() {
    return map.getZoom() >= aeEnterThreshold();
}

// First click on a gallery country zooms to it; once zoomed in, a click opens
// the gallery. (Name kept from the earlier version; the old handlers call it.)
function aeFlyThenGo(e, path) {
    if (aeNavigating) return;
    if (Date.now() - aeLastClickAt < 400) return;   // pin + country fire for one click
    aeLastClickAt = Date.now();

    if (aeCanEnter()) {
        aeNavigating = true;
        window.location.href = window.location.protocol + "//" + window.location.host + path;
        return;
    }

    const feats = map.queryRenderedFeatures(e.point, { layers: ["cf"] });
    const name = feats.length ? feats[0].properties.name : "";
    const bounds = name ? aeCountryBounds(name, e.lngLat) : null;
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let center, zoom;
    if (bounds) {
        // fitBounds misplaces the camera with the naturalEarth projection, so
        // centre on the country and pick a zoom from its size instead.
        const lonSpan = Math.max(bounds[1][0] - bounds[0][0], 2);
        const latSpan = Math.max(bounds[1][1] - bounds[0][1], 2);
        const c = map.getCanvas();
        const w = c.clientWidth || 1000, h = c.clientHeight || 600;
        const zW = Math.log2((0.3 * w * 360) / (512 * lonSpan));
        const zH = Math.log2((0.4 * h * 180) / (512 * latSpan * 0.55));
        zoom = Math.max(initialZoomLevel + 0.3, Math.min(AE_COUNTRY_MAX_ZOOM, zW, zH));
        center = [(bounds[0][0] + bounds[1][0]) / 2, (bounds[0][1] + bounds[1][1]) / 2];
    } else {
        center = (e.features && e.features[0] && e.features[0].geometry.type === "Point")
            ? e.features[0].geometry.coordinates : [e.lngLat.lng, e.lngLat.lat];
        zoom = 3;
    }
    aeLastFlyZoom = zoom;
    if (reduce) map.jumpTo({ center: center, zoom: zoom });
    else map.flyTo({ center: center, zoom: zoom, duration: AE_COUNTRY_FLY_MS, essential: true });
}

// Country slugs where the map name differs from the gallery URL.
const AE_GALLERY_SLUGS = {
    "United Kingdom": "uk", "United States": "usa", "Costa Rica": "costarica",
    "Saint Lucia": "saintlucia", "Czech Rep.": "czech", "Czechia": "czech",
    "Myanmar": "myanmar", "Myanmar (Burma)": "myanmar", "Bosnia and Herz.": "bosnia",
    "N. Cyprus": "cyprus", "Lao PDR": "laos"
};

// Taps on touch screens (no hover first) and fast clicks reach here; the
// pin/country handlers registered later get the first chance to navigate.
function aeGalleryClickFallback(e) {
    setTimeout(function () {
        if (aeNavigating || Date.now() - aeLastClickAt < 400) return;
        const feats = map.queryRenderedFeatures(e.point, { layers: ["cf"] });
        if (!feats.length) return;
        const name = feats[0].properties.name;
        const slug = AE_GALLERY_SLUGS[name] || name.toLowerCase();
        aeFlyThenGo(e, "/galleries/" + slug);
    }, 0);
}
// Coming back with the browser Back button restores the page as it was left
// (zoomed in, mid-navigation), so reset it to the world view.
window.addEventListener("pageshow", function (ev) {
    if (!ev.persisted) return;
    aeNavigating = false;
    aeLastFlyZoom = null;
    aeHoverFilterKey = null;
    aeLastContinentKey = "";
    if (typeof map !== "undefined" && map.getZoom) {
        map.jumpTo({ center: [10, 3], zoom: initialZoomLevel });
        aeHoverCountry(["==", "name", ""]);
        aeHideContinentOverlay(true);
        if (map.getLayer("marker-points-hover")) map.setFilter("marker-points-hover", ["==", ["get", "id"], "__none__"]);
        document.querySelectorAll(".ae-hover-tip").forEach(function (el) { el.remove(); });
    }
});
// ================ END CLICK ================

// ================== CONTINENT DIMMING FADE ==================
// The style's overlay dims every continent except the hovered one. To change
// continent without a bright flash, a twin layer fades in with the new filter
// on top of the old one, and only then does the old one fade out, so regions
// dimmed in both stay dimmed throughout.
const AE_OVERLAY = "Dynamic - Inactive Country Overlay";
const AE_OVERLAY_TWIN = "ae-continent-overlay-twin";
const AE_OVERLAY_DELAY = 500;    // wait before dimming, so brushing across the map doesn't trigger it
const AE_OVERLAY_FADE_IN = 450;
const AE_OVERLAY_FADE_OUT = 350;
let aeContinentFilter = null;
let aeOverlayTarget = null;      // the opacity set in the Mapbox style
let aeOverlayTimer = null;
let aeOverlayTimers = [];
let aeOverlayActive = null;      // layer id currently showing, or null

function aeOverlayReady() {
    if (!map.getLayer(AE_OVERLAY)) return false;
    if (aeOverlayTarget === null) {
        const v = map.getPaintProperty(AE_OVERLAY, "fill-opacity");
        aeOverlayTarget = (v === undefined || v === null) ? 1 : v;
    }
    if (!map.getLayer(AE_OVERLAY_TWIN)) {
        const layers = map.getStyle().layers;
        const i = layers.findIndex(function (l) { return l.id === AE_OVERLAY; });
        const src = layers[i];
        const twin = { id: AE_OVERLAY_TWIN, type: src.type, source: src.source, paint: Object.assign({}, src.paint || {}),
            layout: Object.assign({}, src.layout || {}, { visibility: "none" }) };
        if (src["source-layer"]) twin["source-layer"] = src["source-layer"];
        twin.paint["fill-opacity"] = 0;
        const before = layers[i + 1] ? layers[i + 1].id : undefined;
        map.addLayer(twin, before);   // same depth as the original
        if (map.getLayoutProperty(AE_OVERLAY, "visibility") !== "none") aeOverlayActive = AE_OVERLAY;
    }
    return true;
}

function aeClearOverlayTimers() {
    clearTimeout(aeOverlayTimer);
    aeOverlayTimers.forEach(clearTimeout);
    aeOverlayTimers = [];
}

function aeFadeLayer(id, to, ms) {
    map.setPaintProperty(id, "fill-opacity-transition", { duration: ms, delay: 0 });
    map.setPaintProperty(id, "fill-opacity", to);
}

function aeShowContinentOverlay() {
    if (!aeOverlayReady()) return;
    aeClearOverlayTimers();
    const filter = aeContinentFilter;
    aeOverlayTimer = setTimeout(function () {
        const outgoing = aeOverlayActive;
        const incoming = outgoing === AE_OVERLAY ? AE_OVERLAY_TWIN : AE_OVERLAY;
        // Bring the incoming layer in from 0 with the new filter.
        map.setPaintProperty(incoming, "fill-opacity-transition", { duration: 0, delay: 0 });
        map.setPaintProperty(incoming, "fill-opacity", 0);
        if (filter) map.setFilter(incoming, filter);
        map.setLayoutProperty(incoming, "visibility", "visible");
        requestAnimationFrame(function () { aeFadeLayer(incoming, aeOverlayTarget, AE_OVERLAY_FADE_IN); });
        aeOverlayActive = incoming;
        // Once it's fully in, fade the old one out underneath.
        if (outgoing) {
            aeOverlayTimers.push(setTimeout(function () {
                aeFadeLayer(outgoing, 0, AE_OVERLAY_FADE_OUT);
                aeOverlayTimers.push(setTimeout(function () {
                    if (aeOverlayActive !== outgoing) map.setLayoutProperty(outgoing, "visibility", "none");
                }, AE_OVERLAY_FADE_OUT + 30));
            }, AE_OVERLAY_FADE_IN));
        }
    }, AE_OVERLAY_DELAY);
}

function aeHideContinentOverlay(instant) {
    if (!aeOverlayReady()) return;
    aeClearOverlayTimers();
    [AE_OVERLAY, AE_OVERLAY_TWIN].forEach(function (id) {
        if (instant) { map.setLayoutProperty(id, "visibility", "none"); return; }
        aeFadeLayer(id, 0, AE_OVERLAY_FADE_OUT);
    });
    if (!instant) {
        aeOverlayTimers.push(setTimeout(function () {
            map.setLayoutProperty(AE_OVERLAY, "visibility", "none");
            map.setLayoutProperty(AE_OVERLAY_TWIN, "visibility", "none");
        }, AE_OVERLAY_FADE_OUT + 30));
    }
    aeOverlayActive = null;
}
// ================ END CONTINENT DIMMING FADE ================

let initialZoomLevel = 1.7;
let europe = [15, 47];
let northamerica = [-102.616035, 38.797905];
let southamerica = [-63.057782, -12.444145];
let oceania = [139.455936, -21.249738];
let africa = [17.733646, 1.549280];
let asia = [110.735519, 15.694655];

//for each element with class of 'locations-map_population' add commas to number
let population = document.querySelectorAll(".locations-map_population");
population.forEach(function(pop) {
    let popNum = pop.innerHTML;
    let popNumCommas = popNum.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    pop.innerHTML = popNumCommas;
});
//-----------MAPBOX SETUP CODE BELOW-----------
// !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
// !!! REPLACE ACCESS TOKEN WITH YOURS HERE !!!
mapboxgl.accessToken = "pk.eyJ1IjoiYXJuaWllIiwiYSI6ImNsbTRwM3kzcDJoaTkza3M2bnFldGlnNzAifQ.gZv56vuRDzzdnJRCLMqHPQ";
// !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
const mapboxClient = mapboxSdk({
    accessToken: mapboxgl.accessToken
});
// create empty locations geojson object
let mapLocations = {
    type: "FeatureCollection",
    features: [],
};
let selectedMapLocations = [];
// Initialize map and load in #map wrapper
let map = new mapboxgl.Map({
    container: "map",
    style: "mapbox://styles/arniie/clozvpxgx016l01qyd7yb5cq8",
    center: [10, 3],
    zoom: initialZoomLevel,
    zoomOffset: 0,
    minZoom: 1.7,
    maxZoom: 3.6,
    projection: "naturalEarth",
    attributionControl: false
});
// disable map rotation using right click + drag
map.dragRotate.disable();
// disable map rotation using touch rotation gesture
map.touchZoomRotate.disableRotation();
map.scrollZoom.disable();
map.getCanvas().style.cursor = 'all-scroll';
/* Adjust zoom of map for mobile and desktop
let mq = window.matchMedia("(min-width: 480px)");
if (mq.matches) {
  map.setZoom(initialZoomLevel); //set map zoom level for desktop size
} else {
  map.setZoom(initialZoomLevel); //set map zoom level for mobile size
}*/

const userAgent = navigator.userAgent.toLowerCase();
const isTablet = /(ipad|tablet|(android(?!.*mobile))|(windows(?!.*phone)(.*touch))|kindle|playbook|silk|(puffin(?!.*(IP|AP|WP))))/.test(userAgent);
//console.log("isTablet", isTablet);
console.log("v", "60.8");

if (!isTablet) {
    map.touchZoomRotate.disable();
}
    // Add zoom and rotation controls to the map.
    map.addControl(new mapboxgl.NavigationControl());

// Get cms items
let listLocations = document.getElementById("location-list").childNodes;

var allGalleries = [];
var allCountryNames = [];
//TODO: SORT galleries by year
listLocations.forEach(function(location) {
    let galleryYears = location.querySelector("#years").value;
    let country = location.querySelector("#country").value;
    allCountryNames.push(country);
    let galleryLocationID = location.querySelector("#locationID").value;
    let galleryImageURL = location.querySelector("#locationImageCover").value;
    let separatedYearsArray = galleryYears.split(',');
    separatedYearsArray.sort();
    allGalleries.push({
        year: separatedYearsArray[0],
        country: country,
        id: galleryLocationID,
        imageURL: galleryImageURL
    });
});
allGalleries.sort(function(a, b) {
    var keyA = a.year,
        keyB = b.year;
    // Compare the 2 years
    if (keyA < keyB) return -1;
    if (keyA > keyB) return 1;
    return 0;
});
//Set initial galleries
//console.log("ALL GALLERIES", allGalleries.length);
//console.log("GALLERIES:", allGalleries.length);
//console.log("allCountryNames",allCountryNames);

// For each colleciton item, grab hidden fields and convert to geojson proerty
function getGeoData() {
    //console.log("getting locations", document.getElementById("location-list").childNodes);

    listLocations.forEach(function(location) {
        //console.log("Looping List Locations, on:", location.querySelector("#country").value);
        let years = location.querySelector("#years").value;
        let fromYear = rangeYearFrom;
        let toYear = rangeYearTo;
        let mapPinLocation = location.querySelector("#mapPinLocation").value;
        let mapPinLocationOverride = location.querySelector("#mapPinLocationOverride").value;
        let locationInfo = location.querySelector(".locations-map_card").innerHTML;
        let locationID = location.querySelector("#locationID").value;
        let country = location.querySelector("#country").value;
        let imageURL = location.querySelector("#locationImageCover").value;
        let separatedArray = years.split(',');
        separatedArray.sort();
        //get earliest year and latest year
        let amountofYears = Object.keys(separatedArray);

        //console.log("Country", country);
        //console.log("amountofYears", amountofYears);
        //console.log("separatedArray", separatedArray);

        fromYear = separatedArray[0];
        if (amountofYears <= 1) {
            toYear = separatedArray[0];
        } else {
            let correctKey = amountofYears.length - 1;
            toYear = separatedArray[correctKey];
        }

        //console.log("amountofYears", amountofYears);

        //console.log("fromYear", fromYear);
        //console.log("toYear", toYear);

        let i = 0;
        let found = 0;

        while ((i < separatedArray.length) && (found == 0)) {
            /*console.log("Country", country);
            console.log("Album years", separatedArray[i]);
            console.log("rangeYearFrom", rangeYearFrom);
            console.log("rangeYearTo", rangeYearTo);*/


            var eachYearRange = [];
            for (var eyRi = rangeYearFrom; eyRi <= rangeYearTo; eyRi++) {
                eachYearRange.push(eyRi);
            }

            //console.log("eachYearRange.length", eachYearRange.length);

            eachYearRange.forEach(checkGalleryYear);

            function checkGalleryYear(eachYearItem) {
                if(eachYearItem == separatedArray[i]){
                    //console.log("found!!!!!!");
                    found++;

                    if (found == 1) {
                        if (mapPinLocationOverride != "") {
                            addMapPinLocation(mapPinLocationOverride, locationID, locationInfo, years, country);
                            if (map.getSource("points")) {
                              map.getSource('points').setData(mapLocations);
                            }
                        } else {
                            addMapPinLocation(mapPinLocation, locationID, locationInfo, years, country);
                            //console.log("test", map.getSource("points"));

                            if (map.getSource("points")) {
                              map.getSource('points').setData(mapLocations);
                            }
                        }
                      }
                }
            }

            /*
            if ((rangeYearFrom <= separatedArray[i]) && (rangeYearTo >= separatedArray[i])) {
                //console.log("FOUND YEAR", location);
                found++;

                if (found == 1) {
                  if (mapPinLocationOverride != "") {
                      addMapPinLocation(mapPinLocationOverride, locationID, locationInfo, years, country);
                      if (map.getSource("points")) {
                        map.getSource('points').setData(mapLocations);
                      }
                  } else {
                      addMapPinLocation(mapPinLocation, locationID, locationInfo, years, country);
                      //console.log("test", map.getSource("points"));

                      if (map.getSource("points")) {
                        map.getSource('points').setData(mapLocations);
                      }
                  }
                }
            }*/
            i++;
        }
    });
}

function removeGalleriesFromSlider(rangeYearFrom, rangeYearTo) {
    //console.log("Attempt to remove");
    var removeGalleryCount = 0;
    let keep = 0;
    mapLocations.features.forEach((location) => {

        //console.log("keep", keep);

        let separatedgalleryYearsArray = location.properties.years;
        separatedgalleryYearsArray.sort();
        let amountofGalleryYears = Object.keys(separatedgalleryYearsArray);

        //console.log("location", location.properties.id);
        //console.log("separatedgalleryYearsArray", separatedgalleryYearsArray);
        //console.log("amountofGalleryYears", amountofGalleryYears);
       //console.log("rangeYearFrom", rangeYearFrom);
        //console.log("rangeYearTo", rangeYearTo);

        var eachYearRangeRemove = [];
        for (var eyRRi = rangeYearFrom; eyRRi <= rangeYearTo; eyRRi++) {
            eachYearRangeRemove.push(eyRRi);
        }

        eachYearRangeRemove.forEach(checkGalleryYearRemoval);
        //console.log(separatedgalleryYearsArray);

        function checkGalleryYearRemoval(eachYearItemRemoval) {
            //console.log("new logic check XX4");
            //console.log("does" + String(eachYearItemRemoval) + " exist in " + separatedgalleryYearsArray)
            if(separatedgalleryYearsArray.includes(String(eachYearItemRemoval), 0)){
                //console.log("keep");
                const child = document.getElementById(location.properties.country);
                if (child) {
                    child.parentElement.style.display = "block";
                }
                keep++;
            } else {
                //console.log("not included");
            }
        }

        //console.log("keeps", keep);
        if (keep <= 0) {
            //console.log("remove location", location.properties.id);
            const child = document.getElementById(location.properties.country);
            if (child) {
                child.parentElement.style.display = "none";
            }
        } else {
            //console.log("re-add location", location.properties.id);
            //console.log("re-add location name check", location.properties.country);
            const child = document.getElementById(location.properties.country);
            //console.log(child.parentElement);
            if (child) {
                child.parentElement.style.display = "block";
            }
        }
        //console.log("reset keeps");
        keep = 0;
/*
        if (amountofGalleryYears <= 1) {
            toGalleryYear = separatedgalleryYearsArray[0];
        } else {
            let correctGalleryKey = amountofGalleryYears.length - 1;
            toGalleryYear = separatedgalleryYearsArray[correctGalleryKey];
        }
        let maxYearItem = separatedgalleryYearsArray.length;
        let actualMaxYearItem = maxYearItem-1;

        //console.log("--------");
        //console.log("Album", location.properties.id);

        function isBetween(x, min, max) {
            return x >= min && x <= max;
        }
        //console.log("check earliest", isBetween(separatedgalleryYearsArray[0], rangeYearFrom, rangeYearTo));
        //console.log("check oldest", isBetween(separatedgalleryYearsArray[actualMaxYearItem], rangeYearFrom, rangeYearTo));

        if ((isBetween(separatedgalleryYearsArray[0], rangeYearFrom, rangeYearTo)) || (isBetween(separatedgalleryYearsArray[actualMaxYearItem], rangeYearFrom, rangeYearTo))) {
            //console.log("We need to re-add", location.properties.country);
            const child = document.getElementById(location.properties.country);
            if (child) {
                child.parentElement.style.display = "block";
            }
        } else {
            removeGalleryCount++;
            //console.log("We need to remove", location.properties.country);
            const child = document.getElementById(location.properties.country);
            if (child) {
                child.parentElement.style.display = "none";
            }
        }
*/
        //console.log("--------");
    });
}
// Invoke function
getGeoData();

function addMapPinLocation(location, lid, lif, locationyears, locationcountry) {
    //console.log("looking up", typeof(locationyears));
    mapboxClient.geocoding.forwardGeocode({
            query: location,
            autocomplete: false,
            limit: 1
        })
        .send()
        .then((response) => {
            if (
                !response ||
                !response.body ||
                !response.body.features ||
                !response.body.features.length
            ) {
                console.error('Invalid response:');
                console.error(response);
                return;
            }
            const feature = response.body.features[0];
            const locationyearsarray = locationyears.split(',').map(y => y.trim());

            let geoData = {
                type: "Feature",
                geometry: {
                    type: "Point",
                    coordinates: feature.center,
                },
                properties: {
                    id: lid,
                    description: lif,
                    years: locationyearsarray,
                    country: locationcountry
                },
            };

            if (mapLocations.features.includes(geoData) === false) {
                mapLocations.features.push(geoData);
            }
        });
}

// Define mapping function to be invoked later
function addMapPoints(initial = false) {

    if (!initial) {
      map.removeImage('inactive-marker');
    }

    console.log("Map locations are", mapLocations);

    // Add an image to use as a custom marker
    map.loadImage(
        'https://uploads-ssl.webflow.com/64f5a60c9d914de177e256f6/6554d44a6209d11d97df6b5b_AEpin.png',
        (error, image) => {
            if (error) throw error;
            map.addImage('inactive-marker', image);
            map.addSource('points', {
                'type': 'geojson',
                'data': mapLocations
            });
            // Add a symbol layer
            map.addLayer({
                'id': 'marker-points',
                'type': 'symbol',
                'source': 'points',
                'layout': {
                    'icon-image': 'inactive-marker',
                    'icon-allow-overlap': true,
                }
            });
        }
    );

    map.on("mouseenter", "points", (e) => {
        let points = map.queryRenderedFeatures(e.point, {
            layers: ['marker-points']
        })
    });
    //console.log("map.getStyle().layers", map.getStyle().layers);
    // When a click event occurs on a feature in the places layer, open a popup at the
    // location of the feature, with description HTML from its properties.
    map.on("click", "marker-points", (e) => {
        // Copy coordinates array.
        const coordinates = e.features[0].geometry.coordinates.slice();
        const description = e.features[0].properties.description;
        // Ensure that if the map is zoomed out such that multiple
        // copies of the feature are visible, the popup appears
        // over the copy being pointed to.
        while (Math.abs(e.lngLat.lng - coordinates[0]) > 180) {
            coordinates[0] += e.lngLat.lng > coordinates[0] ? 360 : -360;
        }
        /*
        new mapboxgl.Popup({
            className: "activePopUp"
        }).setLngLat(coordinates).setHTML(description).addTo(map);
        const poppedupLatLong = document.getElementsByClassName("activePopUp");*/

        let urlCountry = e.features[0].properties.name;
        if (urlCountry == undefined) {
            urlCountry = e.features[0].properties.country;
        }

        if(urlCountry == "United Kingdom") {
            urlCountry = "uk";
        }
        if(urlCountry == "United States") {
            urlCountry = "usa";
        }
        if(urlCountry == "Costa Rica") {
            urlCountry = "costarica";
        }
        if(urlCountry == "Saint Lucia") {
            urlCountry = "saintlucia";
        }
        if(urlCountry == "Czech Rep.") {
            urlCountry = "czech";
        }
        if(urlCountry == "Czechia.") {
            urlCountry = "czech";
        }
        if(urlCountry == "Myanmar (Burma)") {
            urlCountry = "myanmar";
        }
        if(urlCountry == "Bosnia and Herz.") {
            urlCountry = "bosnia";
        }
        if((urlCountry == "Lao PDR") || (urlCountry == "lao pdr")){
            urlCountry = "laos";
        }


       //console.log("urlCountry", urlCountry);

        if (urlCountry != undefined) {
            aeFlyThenGo(e, '/galleries/' + urlCountry.toLowerCase());
        }
        /*
        coordsSplit = String(coordinates).split(",");
        function toDegreesMinutesAndSeconds(coordinate) {
            var absolute = Math.abs(coordinate);
            var degrees = Math.floor(absolute);
            var minutesNotTruncated = (absolute - degrees) * 60;
            var minutes = Math.floor(minutesNotTruncated);
            var seconds = Math.floor((minutesNotTruncated - minutes) * 60);

            return degrees + "°" + minutes + "'" + seconds + '"';
        }

        function convertDMS(lat, lng) {
            var latitude = toDegreesMinutesAndSeconds(lat);
            var latitudeCardinal = lat >= 0 ? "N" : "S";

            var longitude = toDegreesMinutesAndSeconds(lng);
            var longitudeCardinal = lng >= 0 ? "E" : "W";

            return latitude + "" + latitudeCardinal + "\n" + longitude + "" + longitudeCardinal;
        }

        document.querySelector('.activePopUp .poppedup-latlong').append(convertDMS(coordsSplit[1], coordsSplit[0]));
        */
    });
    // Center the map on the coordinates of any clicked circle from the 'points' layer.

    // Change the cursor to a pointer when the mouse is over the 'locations' layer.
    map.on("mouseenter", "marker-points", () => {
        map.getCanvas().style.cursor = "pointer";
    });
    // Change it back to a pointer when it leaves.
    map.on("mouseleave", "marker-points", () => {
        map.getCanvas().style.cursor = "all-scroll";
    });

    map.on('click', (e) => {
      //console.log("clicked on...", e);
      if (aeClickIsGallery(e)) { aeGalleryClickFallback(e); return; }

      var features = map.queryRenderedFeatures(e.point, {
        layers: ["cf"]
      });
      var currentZoom = map.getZoom();
      const continentDetails = map.queryRenderedFeatures(e.point);
      const displayProperties = ['properties'];
      const displayFeatures = features.map((feat) => {
        const displayFeat = {};
        displayProperties.forEach((prop) => {
            displayFeat[prop] = feat[prop];
            //console.log("feat[prop]", map.queryRenderedFeatures(e.point));
        });
        var clickedContinent = displayFeat.properties.continent;
        var regionVariableName = clickedContinent.toLowerCase().replace(/[^a-z]/g, "");
        //console.log("clickedContinent", regionVariableName);
        //console.log("clickedContinent2", eval(regionVariableName));
        map.flyTo({
          center: eval(regionVariableName),
          essential: true,
          zoom: 2.6,
          speed: AE_FLY_SPEED,
          curve: 1.3
          });
      });
    });
}

//When map is loaded initialize with data
map.on("load", function(e) {

      const input = document.getElementById("From-3");
      input.addEventListener("input", function(event) {

        rangeYearFrom = document.getElementById("yearFrom").innerHTML;
        rangeYearTo = document.getElementById("yearTo").innerHTML;
        //console.log("From Slider moved");
        //console.log("Range Year", rangeYearFrom);
        //console.log("Range Year To", rangeYearTo);

        //map.setFilter('marker-points', ["any", ["all", ["in", ['get', 'years'], ["literal", [eachYearRangeX]]], ["in", ['get', 'years'], ["literal", [eachYearRangeX]]]]]);
        //map.setFilter('marker-points', ["any", ["all", ['>=', ['get', 'years'], rangeYearFrom], ['<=', ['get', 'years'], rangeYearTo]]]);

        const selectedYears = [];
        for (let y = rangeYearFrom; y <= rangeYearTo; y++) {
        selectedYears.push(String(y));
        }

       //console.log("Selected Years", selectedYears);

        /*map.setFilter('marker-points', [
            "any",
            ...selectedYears.map(year => [
              "in",
              String(year),
              ["split", ["get", "years"], ","]
            ])
          ]);*/

          mapLocations.features.forEach((feature) => {
            if (typeof feature.properties.years === "string") {
              try {
                feature.properties.years = JSON.parse(feature.properties.years);
              } catch (e) {
                console.warn("Could not parse years array for:", feature.properties.id);
              }
            }
          });

          aeApplyYearFilter(selectedYears);


        removeGalleriesFromSlider(rangeYearFrom, rangeYearTo);
        //console.log("Map Locations", mapLocations);
        //getGeoData();
        //addMapPoints();
    });

    const input2 = document.getElementById("To-3");
    input2.addEventListener("input", function(event) {

        rangeYearFrom = document.getElementById("yearFrom").innerHTML;
        rangeYearTo = document.getElementById("yearTo").innerHTML;

        const selectedYears = [];
        for (let y = rangeYearFrom; y <= rangeYearTo; y++) {
            selectedYears.push(String(y));
        }

        /*const mbfeatures = map.queryRenderedFeatures({ layers: ['marker-points'] });

        mbfeatures.forEach(f => {
            console.log(f.properties);  // See what's inside "years", and its format
        });
        */

          mapLocations.features.forEach((feature) => {
            if (typeof feature.properties.years === "string") {
              try {
                feature.properties.years = JSON.parse(feature.properties.years);
              } catch (e) {
                console.warn("Could not parse years array for:", feature.properties.id);
              }
            }
          });
          aeApplyYearFilter(selectedYears);

        //getGeoData();
        //map.setFilter('marker-points', ["any", ["all", ["in", ['get', 'years'], ["literal", [eachYearRangeY]]], ["in", ['get', 'years'], ["literal", [eachYearRangeY]]]]]);
        //map.setFilter('marker-points', ["any", ["all", ['>=', ['get', 'years'], rangeYearFrom], ['<=', ['get', 'years'], rangeYearTo]]]);
        removeGalleriesFromSlider(rangeYearFrom, rangeYearTo);
        //addMapPoints();
    });

    addMapPoints(true);
    map.addSource('cbs', { // country-boundaries-simplified
        'type': 'geojson',
        'data': 'https://d2ad6b4ur7yvpq.cloudfront.net/naturalearth-3.3.0/ne_50m_admin_0_countries.geojson'
    });
    map.addLayer({
        "id": "cf", // country-fills
        "type": "fill",
        "source": "cbs",
        "layout": {},
        "paint": {
            "fill-color": "#fff",
            "fill-opacity": 0
        }
    });
    map.addLayer({
        "id": "cb", // country borders
        "type": "line",
        "source": "cbs",
        "layout": {},
        "paint": {
            "line-color": "#535353",
            "line-width": 1
        }
    });
    map.addLayer({
        "id": "cfh", // country-fills-hover",
        "type": "fill",
        "source": "cbs",
        "layout": {},
        "paint": {
            "fill-color": "white",
            "fill-opacity": 0
        },
        "filter": ["==", "name", ""]
    });
    map.addLayer({
        "id": "cfh-line", // hovered country outline
        "type": "line",
        "source": "cbs",
        "layout": {},
        "paint": {
            "line-color": "#ffffff",
            "line-width": 1.2,
            "line-opacity": 0
        },
        "filter": ["==", "name", ""]
    });
    aeInitHoverExtras();

    map.on("click", "cfh", (e) => {
        /*console.log("Country clicked", e);
        console.log("Country features coords", e.lngLat);
        console.log("Country features desc", e.features[0].properties.name_long);*/
        console.log("Country clicked", e);

        const coordinates = e.lngLat;
        const description = e.features[0].properties.name_long;

        //find gallery from country name
        var foundCountryClick = "";
        mapLocations.features.forEach((mpLoc) => {
            if (mpLoc.properties.country == description) {
                foundCountryClick = mpLoc.properties.description;
            }
        });

        /*new mapboxgl.Popup({
            className: "activePopUp"
        }).setLngLat(coordinates).setHTML(foundCountryClick).addTo(map);
        const poppedupLatLong = document.getElementsByClassName("activePopUp");*/

        console.log("e.features[0]", e.features[0]);

        let urlCountry = "";

        if (e.features[0].properties.name) {
            urlCountry = e.features[0].properties.name;
        }

        if(urlCountry == "United Kingdom") {
            urlCountry = "uk";
        }
        if(urlCountry == "United States") {
            urlCountry = "usa";
        }
        if(urlCountry == "Costa Rica") {
            urlCountry = "costarica";
        }
        if(urlCountry == "Saint Lucia") {
            urlCountry = "saintlucia";
        }
        if(urlCountry == "Czech Rep.") {
            urlCountry = "czech";
        }
        if(urlCountry == "Czechia.") {
            urlCountry = "czech";
        }
        if(urlCountry == "Myanmar (Burma)") {
            urlCountry = "myanmar";
        }
        if(urlCountry == "Bosnia and Herz.") {
            urlCountry = "bosnia";
        }
        if(urlCountry == "N. Cyprus") {
            urlCountry = "cyprus";
        }

        aeFlyThenGo(e, '/galleries/' + urlCountry.toLowerCase());
    });

    document.querySelector('.mapboxgl-ctrl-zoom-out').addEventListener('mousedown', () =>{
        console.log("Minus clicked");
        map.flyTo({
            center: [10,3],
            zoom: initialZoomLevel,
            zoomOffset: 0,
            speed: AE_FLY_SPEED,
            curve: 1.3
        })
    });

    // When the user moves their mouse over the page, we look for features
    // at the mouse position (e.point) and within the states layer (states-fill).
    // If a feature is found, then we'll update the filter in the state-fills-hover
    // layer to only show that state, thus making a hover effect.
    map.on("mousemove", function(e) {
        //console.log("Zoom is", map.getZoom());
        var features = map.queryRenderedFeatures(e.point, {
            layers: ["cf"]
        });
        var currentZoom = map.getZoom();
        const continentDetails = map.queryRenderedFeatures(e.point);
        //console.log("HoverDetails", continentDetails);
        const displayProperties = ['properties']
        const displayFeatures = features.map((feat) => {
            const displayFeat = {};
            displayProperties.forEach((prop) => {
                displayFeat[prop] = feat[prop];
                //console.log("feat[prop]", map.queryRenderedFeatures(e.point));
            });
            var activeContinent = displayFeat.properties.continent;
            var subRegion = "";
            //console.log("activeContinent", activeContinent);
            if (activeContinent == "North America") {
                activeContinent = "Americas";
                subRegion = "Northern America";
            }
            if (activeContinent == "South America") {
                activeContinent = "Americas";
                subRegion = "Latin America and the Caribbean";
            }
            //console.log("replaced continent", activeContinent);
            var aeKey = activeContinent + "|" + subRegion;
            if (aeKey === aeLastContinentKey) return;
            aeLastContinentKey = aeKey;
            if (activeContinent != "") {
                //var filter_map = map.getFilter("Dynamic - Inactive Country Overlay");
                //console.log("current filter", JSON.stringify(filter_map));

                if (subRegion != "") {

                    //if south america, use countries
                    if (subRegion == "Latin America and the Caribbean") {

                        var new_Filter = [
                            "all",
                            [
                              "match",
                              ["get", "name"],
                              [
                                "Argentina",
                                "Bolivia",
                                "Perú",
                                "Brasil",
                                "Uruguay",
                                "Paraguay",
                                "Chile",
                                "Colombia",
                                "Ecuador",
                                "Venezuela",
                                "Suriname",
                                "Dominica",
                                "Curaçao",
                                "Guyane",
                                "Trinidad and Tobago",
                                "Guyana",
                              ],
                              false,
                              true
                            ]
                          ];

                    }
                    if (subRegion == "Northern America") {
                        /*var new_Filter = ["match", ["get", "subregion"],
                            [subRegion], false, true
                        ];*/
                        var new_Filter = [
                            "all",
                            [
                              "match",
                              ["get", "name"],
                              [
                                "United States",
                                "Canada",
                                "México",
                                "Jamaica",
                                "Cuba",
                                "Costa Rica",
                                "Haïti",
                                "Panama",
                                "República Dominicana",
                                "Guatemala",
                                "Puerto Rico",
                                "Honduras",
                                "El Salvador",
                                "Bahamas",
                                "Belize",
                                "Turks and Caicos Islands",
                                "Barbados",
                                "Nicaragua",
                                "Guadeloupe",
                                "Cayman Islands",
                                "Saint Lucia",
                                "Grenada",
                                "Saint Vincent and the Grenadines",
                                "Antigua and Barbuda",
                                "British Virgin Islands",
                                "Saint Kitts and Nevis",
                                "Martinique",
                                "U.S. Virgin Islands",
                                "Kalaallit Nunaat"
                              ],
                              false,
                              true
                            ]
                          ];
                    }
                    aeContinentFilter = new_Filter;
                } else {
                    var new_Filter = ["match", ["get", "region"],
                        [activeContinent], false, true
                    ];
                    aeContinentFilter = new_Filter;
                }
            }
            if (activeContinent != "") {
                //map.setPaintProperty('Dynamic - Inactive Country Overlay', 'fill-opacity-transition', {duration: 2000, delay: 100});
                //console.log("map.getStyle().layers", map.getStyle().layers);
                //map.setLayoutProperty("Dynamic - Inactive Country Overlay", 'visibility', 'visible');
                //map.setPaintProperty('Dynamic - Inactive Country Overlay', 'fill-opacity-transition', {duration: 0, delay: 0});
                aeShowContinentOverlay();
            } else {
                aeHideContinentOverlay();
            }
        });
        //force layer to be removed when no continent hovered
        //console.log("cd", continentDetails[0]);

        if(typeof continentDetails[0] !== "undefined") {
            if (continentDetails[0].sourceLayer) {
                if (continentDetails[0].sourceLayer == "water") {
                    //map.setLayoutProperty("Dynamic - Inactive Country Overlay", 'visibility', 'none');
                }
            }
        }
        if (true) { // hover now active at every zoom level
            if (features.length) {
                //console.log("fpn",  features[0].properties.name);
                var foundHover = false;
                const iterator = allCountryNames.values();
                for (const value of iterator) {

                    //console.log("now check years", value);
                    //console.log("nrangeYearFrom", rangeYearFrom);
                    //console.log("nrangeYearTo", rangeYearTo);

                    if (value == features[0].properties.name) {
                        //console.log("found", value + features[0].properties.name);
                        foundHover = true;
                    }

                    if (value == "Laos" && features[0].properties.name == "Lao PDR") {
                        foundHover = true;
                    }

                    if (value == "Bosnia" && features[0].properties.name == "Bosnia and Herz.") {
                        foundHover = true;
                    }
                }

                filterName = features[0].properties.name;
                //console.log("hovered country", filterName);
                if (filterName == "N. Cyprus") {
                    filterName = "Cyprus";
                    features[0].properties.name = "Cyprus";
                    foundHover = true;
                }

                if (foundHover) {
                    map.getCanvas().style.cursor = 'pointer';
                    if ((filterName == "N. Cyprus" || filterName == "Cyprus")) {
                        aeHoverCountry(["match", ['get', 'name'], ["Cyprus", "N. Cyprus"], true, false]);
                    } else {
                        aeHoverCountry(["==", "name", filterName]);
                    }
                } else if ((filterName == "Myanmar") || (filterName == "Myanmar (Burma)")) {
                    aeHoverCountry(["==", "name", "Myanmar"]);
                } else {
                    aeHoverCountry(["==", "name", ""]);
                    map.getCanvas().style.cursor = 'all-scroll';
                }
            } else {
                aeHoverCountry(["==", "name", ""]);
                map.getCanvas().style.cursor = 'all-scroll';
            }
        }
    });
    // Reset the state-fills-hover layer's filter when the mouse leaves the map
    map.on("mouseout", function() {
        map.getCanvas().style.cursor = 'all-scroll';
        aeHoverCountry(["==", "name", ""]);
    });
    map.on("click", function(e) {
        var features = map.queryRenderedFeatures(e.point, {
            layers: ["cf"]
        });
        /*if (features.length) {
            console.log("here", features[0].properties.name + e.point);
        }*/
    });
});
