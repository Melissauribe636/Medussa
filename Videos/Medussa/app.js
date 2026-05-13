// Error Handling
window.onerror = function(msg, url, lineNo, columnNo, error) {
    console.error(`Error: ${msg}\nScript: ${url}\nLine: ${lineNo}\nCol: ${columnNo}`, error);
    return false;
};

// Verify data is loaded
if (typeof siteData === 'undefined') {
    console.error("Site data was not loaded from data.js");
}
if (typeof statusData === 'undefined') {
    console.error("Status data was not loaded from status_data.js");
}

// NUEVO: Verificar última sincronización con el servidor
async function checkLastSync() {
    try {
        const res = await fetch('/last-sync');
        const data = await res.json();
        const el = document.getElementById('api-sync-time');
        if (el && data.time) {
            el.innerText = `API: ${data.time}`;
        }
    } catch (e) {
        console.warn("No se pudo obtener la última sincronización del servidor.");
    }
}
checkLastSync();

// Map Initialization - Using preferCanvas for massive performance boost
const map = L.map('map', { preferCanvas: true }).setView([4.570868, -74.297333], 6);

// Base Map Layer
L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
    subdomains: 'abcd',
    maxZoom: 20
}).addTo(map);

// Using standard Layer Groups
const topologyLayer = L.layerGroup().addTo(map);
const statusLayer = L.layerGroup();
const geoLayer = L.layerGroup();

// Colors — light orange for parents/ancestors, light blue for children/descendants
const colorParent = '#fb923c'; // Light orange
const colorChild = '#60a5fa'; // Light blue

let localSiteData = typeof siteData !== 'undefined' ? siteData : [];
let localStatusData = typeof statusData !== 'undefined' ? statusData : [];

// Data Lookups
const siteMap = new Map(); // siteId -> siteObject
const parentToChildren = new Map(); // parentId -> [childSiteObject1, ...]
const siteNameMap = new Map();
const coordToSites = new Map();
window.globalFilteredIds = null;

function processData() {
    siteMap.clear();
    parentToChildren.clear();
    siteNameMap.clear();
    coordToSites.clear();

    localSiteData.forEach(site => {
        const sId = site['Site ID'];
        siteMap.set(sId, site);

        const pId = site['Parent Site'];
        if (pId) {
            if (!parentToChildren.has(pId)) {
                parentToChildren.set(pId, []);
            }
            parentToChildren.get(pId).push(site);
        }

        if (site.Latitude != null && site.Longitude != null) {
            const key = `${site.Latitude.toFixed(5)},${site.Longitude.toFixed(5)}`;
            if (!coordToSites.has(key)) coordToSites.set(key, []);
            coordToSites.get(key).push(site['Site ID']);
        }
    });

    if (localStatusData) {
        localStatusData.forEach(s => {
            if (s['Site ID'] && s['Site Name']) siteNameMap.set(s['Site ID'], s['Site Name']);
        });
    }
}

// Initial processing
processData();

// Helper: get all site IDs sharing the same coordinates as a given site
function getCoLocatedIds(site) {
    if (site.Latitude == null || site.Longitude == null) return [];
    const key = `${site.Latitude.toFixed(5)},${site.Longitude.toFixed(5)}`;
    return (coordToSites.get(key) || []).filter(id => id !== site['Site ID']);
}

// Helper: return the Netco ID (contains '-') for the default-view label.
// Priority: own ID with '-' > co-located ID with '-' > own ID
function getNetcoLabel(site) {
    const sId = site['Site ID'];
    const sName = site['Site Name'] || siteNameMap.get(sId) || '';
    let label = sId;
    if (!sId.includes('-')) {
        const netcoCoId = getCoLocatedIds(site).find(id => id.includes('-'));
        if (netcoCoId) label = netcoCoId;
    }
    return sName ? `${label} - ${sName}` : label;
}

function populateNameDatalist() {
    const nameOptionsList = document.getElementById('name-options');
    if (nameOptionsList) {
        nameOptionsList.innerHTML = ''; // Clear existing
        const frag = document.createDocumentFragment();
        // Get unique names sorted A-Z (ignore duplicate names from different IDs)
        const uniqueNames = [...new Set(Array.from(siteNameMap.values()))]
            .filter(Boolean)
            .sort((a, b) => a.localeCompare(b));
        uniqueNames.forEach(name => {
            const opt = document.createElement('option');
            opt.value = name;
            frag.appendChild(opt);
        });
        nameOptionsList.appendChild(frag);
    }
}
populateNameDatalist();

// Create Pin Icon HTML (Only used for filtered focus mode)
function createIconHtml(isParent) {
    const color = isParent ? colorParent : colorChild;
    const style = `
        background-color: ${color};
        width: 1rem;
        height: 1rem;
        display: block;
        left: -0.5rem;
        top: -0.5rem;
        position: relative;
        border-radius: 2rem 2rem 0;
        transform: rotate(45deg);
        border: 1.5px solid #FFFFFF;
        box-shadow: 0 2px 4px rgba(0,0,0,0.3);
    `;
    return `<span style="${style}"></span>`;
}

// Draw a single node — role: 'focused' | 'ancestor' | 'descendant'
function createFocusMarker(site, role = 'descendant') {
    const sId = site['Site ID'];
    const siteName = siteNameMap.get(sId) || '';
    const nameDisplay = siteName ? `<span style="color:#475569;font-size:11px;font-weight:500;"> — ${siteName}</span>` : '';
    const statusItem = localStatusData && localStatusData.find(s => s['Site ID'] === sId);
    const hasTicket = !!statusItem;
    const isDAS = site.IsDAS;

    let marker;
    let icon;

    // Co-located siblings for the popup
    const coIds = getCoLocatedIds(site);
    const coHtml = coIds.length > 0
        ? `<hr style="border:none;border-top:1px solid #e2e8f0;margin:8px 0;"/>
           <b style="color:#7c3aed;">📌 Co-ubicados (${coIds.length}):</b><br/>
           <span style="font-size:12px;color:#1e293b;">${coIds.map(id => {
            const n = siteNameMap.get(id);
            return n ? `${id} <em>(${n})</em>` : id;
        }).join('<br/>')}</span>`
        : '';

    if (role === 'focused') {
        let ringStyle = '';
        let dotStyle = '';
        if (isDAS) {
            ringStyle = 'background: rgba(147, 51, 234, 0.45);';
            dotStyle = 'background: #9333ea; box-shadow: 0 2px 8px rgba(147, 51, 234, 0.6);';
        } else if (hasTicket) {
            ringStyle = 'background: rgba(239, 68, 68, 0.45); animation: site-pulse 1.8s ease-out infinite;';
            dotStyle = 'background: #ef4444; box-shadow: 0 2px 8px rgba(239, 68, 68, 0.6);';
        }
        icon = L.divIcon({
            className: '',
            iconAnchor: [11, 11],
            popupAnchor: [0, -18],
            html: `<div class="focused-marker"><div class="focused-marker-ring" style="${ringStyle}"></div><div class="focused-marker-dot" style="${dotStyle}"></div></div>`
        });
        marker = L.marker([site.Latitude, site.Longitude], { icon });

        // Permanent label for search focus
        marker.bindTooltip(`<strong>⭐ ${sId}</strong>${siteName ? ` — ${siteName}` : ''}`, {
            permanent: true, direction: 'top', offset: [0, -18],
            className: isDAS ? 'focused-site-label-das' : 'focused-site-label'
        });

        // Search Popup with Backlog Info
        let backlogHtml = '';
        if (statusItem) {
            const color = statusItem.AlarmColor === 'Rojo' ? '#ef4444' : (statusItem.AlarmColor === 'Naranja' ? '#f97316' : (statusItem.AlarmColor === 'Amarillo' ? '#eab308' : '#94a3b8'));
            backlogHtml = `
                <div style="margin-top:10px; padding-top:10px; border-top: 1.5px dashed #e2e8f0;">
                    <p style="color:${color}; font-weight:800; font-size:12px; margin-bottom:5px; text-transform:uppercase;">⚠️ Falla Activa (Backlog)</p>
                    <div style="display:grid; grid-template-columns: auto 1fr; gap:4px 8px; font-size:12px;">
                        <b style="color:#64748b;">Ticket:</b> <code>${statusItem['Ticket ID'] || 'N/A'}</code>
                        <b style="color:#64748b;">Alarma:</b> <span style="font-weight:600;">${statusItem.AlarmName || 'N/A'}</span>
                        <b style="color:#64748b;">Impacto:</b> <span style="font-weight:700; color:${color};">${statusItem.Status || 'N/A'}</span>
                    </div>
                </div>`;
        }

        let typeBadgeHtml = '';
        if (statusItem && (statusItem.TicketType === 'CM' || statusItem.TicketType === 'M')) {
            typeBadgeHtml = `<span style="background: #e0e7ff; color: #3730a3; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; margin-left: 8px; vertical-align: middle;">${statusItem.TicketType}</span>`;
        }

        marker.bindPopup(`
            <div style="font-family:Inter;min-width:220px;max-width:300px; user-select: text;">
                <div style="display:flex; justify-content:space-between; align-items:start; margin-bottom:8px;">
                    <div>
                        <p style="color:#f59e0b;font-weight:800;font-size:14px;margin:0;display:flex;align-items:center;">⭐ Sitio Buscado${typeBadgeHtml}</p>
                        ${siteName ? `<p style="color:#0f172a;font-size:14px;font-weight:700;margin:2px 0 0 0;">${siteName}</p>` : ''}
                    </div>
                    <div style="background:#f1f5f9; padding:2px 6px; border-radius:4px; font-size:10px; font-weight:700; color:#475569;">${sId}</div>
                </div>
                <div style="display:grid; grid-template-columns: auto 1fr; gap:4px 8px; font-size:12px; color:#1e293b;">
                    <b style="color:#64748b;">Parent:</b> ${site['Parent Site'] || '— (Raíz)'}
                    <b style="color:#64748b;">Transporte:</b> ${site['Transport Type'] || 'Desconocido'}
                    <b style="color:#64748b;">Proveedor:</b> ${site['Proveedor'] || 'N/A'}
                    <b style="color:#64748b;">Coords:</b> ${site.Latitude.toFixed(4)}, ${site.Longitude.toFixed(4)}
                </div>
                ${coHtml}
                ${backlogHtml}
            </div>`, { maxWidth: 320 });
    } else {
        let color = role === 'ancestor' ? colorParent : colorChild;
        if (hasTicket) {
            const isDASStatus = statusItem.IsDAS === true || (statusItem['Site Name'] && statusItem['Site Name'].toUpperCase().includes('DAS')) || (statusItem['Site ID'] && statusItem['Site ID'].toUpperCase().includes('DAS'));
            if (isDASStatus) color = '#9333ea';
            else if (statusItem.AlarmColor === 'Rojo') color = '#ef4444';
            else if (statusItem.AlarmColor === 'Naranja') color = '#f97316';
            else if (statusItem.AlarmColor === 'Amarillo') color = '#eab308';
            else color = '#94a3b8';
        }
        const sz = role === 'ancestor' ? '1.2rem' : '1.0rem';
        const pinStyle = `background-color:${color};width:${sz};height:${sz};display:block;left:-0.5rem;top:-0.5rem;position:relative;border-radius:2rem 2rem 0;transform:rotate(45deg);border:1.5px solid #fff;box-shadow:0 2px 4px rgba(0,0,0,0.3);`;
        icon = L.divIcon({
            className: 'custom-pin',
            iconAnchor: [0, 12],
            popupAnchor: [0, -20],
            html: `<span style="${pinStyle}"></span>`
        });
        marker = L.marker([site.Latitude, site.Longitude], { icon });

        // Permanent labels for hierarchy during search
        marker.bindTooltip(`<strong>${sId}</strong>${nameDisplay}`, { 
            permanent: true, direction: 'top', offset: [0, -10], className: 'permanent-label' 
        });

        const roleLabel = role === 'ancestor' ? '🔺 Ancestro' : '🔵 Descendiente';
        marker.bindPopup(`
            <div style="font-family:Inter;min-width:200px;max-width:270px;">
                <p style="color:${color};font-weight:800;font-size:13px;margin:0 0 4px 0;">${roleLabel}</p>
                ${siteName ? `<p style="color:#0f172a;font-size:13px;font-weight:700;margin:0 0 6px 0;">${siteName}</p>` : ''}
                <b>Site ID:</b> ${sId}<br/>
                <b>Parent:</b> ${site['Parent Site'] || '— (Raíz)'}<br/>
                <b>Transporte:</b> ${site['Transport Type'] || 'Desconocido'}<br/>
                <b>Proveedor:</b> ${site['Proveedor'] || 'N/A'}<br/>
                ${coHtml}
            </div>`, { maxWidth: 290 });
        marker.on('mouseover', function () { this.openPopup(); });
        marker.on('mouseout', function () { this.closePopup(); });
    }
    return marker;
}

// Create custom Canvas Marker for extreme performance with explicit text
const TextMarker = L.CircleMarker.extend({
    _updatePath: function () {
        // Render base circle first
        L.CircleMarker.prototype._updatePath.call(this);

        // Render text label directly on canvas (0 DOM elements!)
        const renderer = this._renderer;
        if (!renderer || !renderer._ctx) return;

        const ctx = renderer._ctx;
        const p = this._point;

        // Guard: _point may be null/undefined during zoom transitions
        if (!p) return;

        // Isolate canvas state so our changes don't leak into Leaflet's renderer
        ctx.save();
        ctx.fillStyle = '#1e293b';
        ctx.font = 'bold 10px Inter, sans-serif';
        ctx.fillText(this.options.textLabel, p.x + 6, p.y + 3);
        ctx.restore();
    }
});

// Render Default View — canvas polylines + TextMarkers (no polylineDecorator for zoom stability)
function renderDefaultView() {
    topologyLayer.clearLayers();

    // Draw relationship lines first so markers render on top
    localSiteData.forEach(site => {
        const parentId = site['Parent Site'];
        if (parentId && siteMap.has(parentId)) {
            const parentSite = siteMap.get(parentId);
            L.polyline([
                [parentSite.Latitude, parentSite.Longitude],
                [site.Latitude, site.Longitude]
            ], {
                color: '#6b7280',
                weight: 1.5,
                opacity: 0.5,
                interactive: false
            }).addTo(topologyLayer);
        }
    });

    // Draw all site points as canvas TextMarkers — label shows Netco ID (with '-')
    localSiteData.forEach(site => {
        const isParent = site['Is Parent'];
        const isDAS = site.IsDAS;
        const sId = site['Site ID'];
        const siteName = siteNameMap.get(sId) || '';
        
        // Determine color: Priority DAS > Status Color > Parent/Child
        const statusItem = localStatusData && localStatusData.find(s => s['Site ID'] === sId);
        let fillColor = isParent ? colorParent : colorChild;
        
        if (statusItem) {
            const isDASStatus = statusItem.IsDAS === true || (statusItem['Site Name'] && statusItem['Site Name'].toUpperCase().includes('DAS')) || (statusItem['Site ID'] && statusItem['Site ID'].toUpperCase().includes('DAS'));
            if (isDASStatus) fillColor = '#9333ea';
            else if (statusItem.AlarmColor === 'Rojo') fillColor = '#ef4444';
            else if (statusItem.AlarmColor === 'Naranja') fillColor = '#f97316';
            else if (statusItem.AlarmColor === 'Amarillo') fillColor = '#eab308';
            else fillColor = '#94a3b8';
        } else if (isDAS) {
            fillColor = '#9333ea';
        }
        
        const marker = new TextMarker([site.Latitude, site.Longitude], {
            radius: isParent || isDAS ? 4.5 : 3.5,
            color: '#FFFFFF',
            weight: 1,
            fillColor: fillColor,
            fillOpacity: 1,
            textLabel: "" // Se oculta el texto permanente en el mapa
        });

        // Rich hover tooltip — same info as the focused popup
        const roleLabel = isDAS ? '📡 Sitio DAS' : (isParent ? '🔺 Parent Site' : '🔵 Site');
        const roleColor = isDAS ? '#9333ea' : (isParent ? colorParent : colorChild);
        marker.bindTooltip(`
            <div style="font-family:Inter;min-width:200px;max-width:270px;">
                <p style="color:${roleColor};font-weight:800;font-size:13px;margin:0 0 4px 0;">${roleLabel}</p>
                ${siteName ? `<p style="color:#0f172a;font-size:13px;font-weight:700;margin:0 0 6px 0;">${siteName}</p>` : ''}
                <b>Site ID:</b> ${sId}<br/>
                <b>Parent:</b> ${site['Parent Site'] || '— (Raíz)'}<br/>
                <b>Transporte:</b> ${site['Transport Type'] || 'Desconocido'}<br/>
                <b>Proveedor:</b> ${site['Proveedor'] || 'N/A'}<br/>
                <b>Coords:</b> ${site.Latitude.toFixed(4)}, ${site.Longitude.toFixed(4)}
            </div>`, { direction: 'top', className: 'permanent-label', sticky: false, offset: [0, -6] });

        topologyLayer.addLayer(marker);
    });

    map.setView([4.570868, -74.297333], 6);
}

// Combined focused marker for multiple IDs sharing the same coordinates
function createGroupedFocusMarker(sites) {
    const hasDAS = sites.some(s => s.IsDAS);
    const ringStyle = hasDAS ? 'background: rgba(147, 51, 234, 0.45);' : '';
    const dotStyle = hasDAS ? 'background: #9333ea; box-shadow: 0 2px 8px rgba(147, 51, 234, 0.6);' : '';

    const icon = L.divIcon({
        className: '',
        iconAnchor: [11, 11],
        popupAnchor: [0, -18],
        html: `<div class="focused-marker"><div class="focused-marker-ring" style="${ringStyle}"></div><div class="focused-marker-dot" style="${dotStyle}"></div></div>`
    });

    const marker = L.marker([sites[0].Latitude, sites[0].Longitude], { icon });
    const ids = sites.map(s => s['Site ID']);

    // Tooltip: show all IDs
    const tooltipIds = ids.join(' / ');
    const firstName = siteNameMap.get(ids[0]) || '';
    const labelClass = hasDAS ? 'focused-site-label-das' : 'focused-site-label';
    marker.bindTooltip(
        `<strong>⭐ ${tooltipIds}</strong>${firstName ? ` — ${firstName}` : ''}`,
        { permanent: true, direction: 'top', offset: [0, -18], className: labelClass }
    );

    // Popup: all IDs with names
    const idsHtml = ids.map(id => {
        const n = siteNameMap.get(id) || '';
        return `<div style="padding:3px 0;border-bottom:1px solid #f1f5f9;"><b>${id}</b>${n ? ` <span style="color:#64748b;font-size:11px;">— ${n}</span>` : ''}</div>`;
    }).join('');

    let typeBadgeHtml = '';
    sites.forEach(s => {
        const sId = s['Site ID'];
        const statusItem = localStatusData && localStatusData.find(st => st['Site ID'] === sId);
        if (statusItem && (statusItem.TicketType === 'CM' || statusItem.TicketType === 'M') && !typeBadgeHtml.includes(statusItem.TicketType)) {
            typeBadgeHtml += `<span style="background: #e0e7ff; color: #3730a3; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; margin-left: 8px; vertical-align: middle;">${statusItem.TicketType}</span>`;
        }
    });

    const coIds = getCoLocatedIds(sites[0]);
    marker.bindPopup(`
        <div style="font-family:Inter;min-width:220px;max-width:300px;">
            <p style="color:#f59e0b;font-weight:800;font-size:14px;margin:0 0 6px 0;display:flex;align-items:center;">⭐ Sitio Buscado${typeBadgeHtml}</p>
            ${firstName ? `<p style="color:#0f172a;font-size:13px;font-weight:700;margin:0 0 8px 0;">${firstName}</p>` : ''}
            <div style="background:#fffbeb;border-radius:8px;padding:8px 10px;margin-bottom:8px;">
                <b style="font-size:12px;color:#92400e;">📌 IDs en esta ubicación (${ids.length}):</b>
                <div style="margin-top:4px;">${idsHtml}</div>
            </div>
            <b>Parent:</b> ${sites[0]['Parent Site'] || '— (Raíz)'}<br/>
            <b>Transporte:</b> ${sites[0]['Transport Type'] || 'Desconocido'}<br/>
            <b>Proveedor:</b> ${sites[0]['Proveedor'] || 'N/A'}<br/>
            <b>Coords:</b> ${sites[0].Latitude.toFixed(4)}, ${sites[0].Longitude.toFixed(4)}
        </div>`, { maxWidth: 320 });

    return marker;
}

// Render Focus View — role-aware coloring, groups co-located focused nodes into one marker
function renderFocusView(nodesToDraw, linesToDraw, focusedSiteId = null, nodeRoles = new Map(), allFocusedIds = []) {
    topologyLayer.clearLayers();

    const bounds = L.latLngBounds();
    let hasValidPoints = false;
    let focusedMarker = null;

    // Draw lines first (so markers render on top)
    linesToDraw.forEach(pair => {
        // Direction: parent (pair.to) → child (pair.from)
        const parentToChildPath = [pair.to, pair.from];
        const isAncestor = pair.lineType === 'ancestor';
        const lineColor = isAncestor ? '#f97316' : '#3b82f6';
        const dashArray = isAncestor ? '8, 5' : null; // dashed for ancestor chain, solid for descendants

        const line = L.polyline(parentToChildPath, {
            color: lineColor,
            weight: isAncestor ? 2.5 : 3,
            opacity: isAncestor ? 0.75 : 0.9,
            dashArray: dashArray
        });

        const transportLabel = pair.transport || 'Desconocido';
        const dirLabel = isAncestor ? '⬆️ Hacia el Padre' : '⬇️ Hacia el Hijo';
        line.bindTooltip(`
            <div style="font-family:Inter;text-align:left;min-width:160px;">
                <div style="font-weight:700;font-size:13px;margin-bottom:4px;color:${lineColor};">${dirLabel}</div>
                <div style="font-size:12px;color:#1e293b;">
                    🔺 <b>${pair.parentId}</b><br/>
                    &nbsp;&nbsp;&nbsp;↓<br/>
                    🔵 <b>${pair.childId}</b>
                </div>
                <div style="margin-top:5px;padding:3px 6px;background:#f1f5f9;border-radius:4px;font-size:11px;color:#4f46e5;font-weight:600;">
                    📡 ${transportLabel}
                </div>
            </div>`, { sticky: true, className: 'permanent-label' });

        topologyLayer.addLayer(line);

        // Arrow at midpoint (shows direction without hover)
        const midArrow = L.polylineDecorator(line, {
            patterns: [{
                offset: '50%', repeat: 0,
                symbol: L.Symbol.arrowHead({
                    pixelSize: 10, polygon: true,
                    pathOptions: { color: lineColor, fillOpacity: 0.85, weight: 0 }
                })
            }]
        });
        topologyLayer.addLayer(midArrow);

        // Arrow tip at child end (100%)
        const tipArrow = L.polylineDecorator(line, {
            patterns: [{
                offset: '100%', repeat: 0,
                symbol: L.Symbol.arrowHead({
                    pixelSize: 14, polygon: true,
                    pathOptions: { color: lineColor, fillOpacity: 1, weight: 0 }
                })
            }]
        });
        topologyLayer.addLayer(tipArrow);
    });

    // Sort so focused sites render last (on top)
    const sorted = [...nodesToDraw].sort((a, b) =>
        (nodeRoles.get(a['Site ID']) === 'focused' ? 1 : 0) -
        (nodeRoles.get(b['Site ID']) === 'focused' ? 1 : 0)
    );

    // Group focused nodes by coordinate to render ONE combined marker per location
    const focusedByCoord = new Map();
    sorted.forEach(site => {
        if (nodeRoles.get(site['Site ID']) === 'focused') {
            const key = `${site.Latitude.toFixed(5)},${site.Longitude.toFixed(5)}`;
            if (!focusedByCoord.has(key)) focusedByCoord.set(key, []);
            focusedByCoord.get(key).push(site);
        }
    });

    const renderedFocusedCoords = new Set();
    sorted.forEach(site => {

        const sId = site['Site ID'];
        const role = nodeRoles.get(sId) || (site['Is Parent'] ? 'ancestor' : 'descendant');

        if (role === 'focused') {
            const coordKey = `${site.Latitude.toFixed(5)},${site.Longitude.toFixed(5)}`;
            if (renderedFocusedCoords.has(coordKey)) return; // already drawn
            renderedFocusedCoords.add(coordKey);

            const sitesHere = focusedByCoord.get(coordKey);
            const marker = sitesHere.length > 1
                ? createGroupedFocusMarker(sitesHere)
                : createFocusMarker(site, 'focused');

            focusedMarker = marker;
            topologyLayer.addLayer(marker);
        } else {
            const marker = createFocusMarker(site, role);
            topologyLayer.addLayer(marker);
        }

        bounds.extend([site.Latitude, site.Longitude]);
        hasValidPoints = true;
    });

    if (hasValidPoints) {
        map.fitBounds(bounds, { padding: [120, 120], maxZoom: 15 }, () => {
            if (focusedMarker) focusedMarker.openPopup();
        });
        if (focusedMarker) setTimeout(() => focusedMarker.openPopup(), 600);
    }
}

// ── Layer Toggles ──
['chk-layer-topology', 'chk-layer-status', 'chk-layer-geo'].forEach(id => {
    document.getElementById(id).addEventListener('change', (e) => {
        const layerId = id.replace('chk-layer-', '');
        const section = document.getElementById(layerId + '-controls');
        if (section) section.style.display = e.target.checked ? 'block' : 'none';

        if (id === 'chk-layer-topology') {
            if (e.target.checked) map.addLayer(topologyLayer);
            else map.removeLayer(topologyLayer);
        } else if (id === 'chk-layer-status') {
            if (e.target.checked) {
                map.addLayer(statusLayer);
                renderStatusView();
            } else map.removeLayer(statusLayer);
        } else if (id === 'chk-layer-geo') {
            if (e.target.checked) map.addLayer(geoLayer);
            else map.removeLayer(geoLayer);
        }
    });
});

// Ensure clear buttons work
document.getElementById('clear-filters').addEventListener('click', () => {
    // 1. Clear text inputs
    document.getElementById('site-input').value = '';
    document.getElementById('name-input').value = '';
    const cmInput = document.getElementById('cm-input');
    if (cmInput) cmInput.value = '';
    const geoInput = document.getElementById('geo-address-input');
    if (geoInput) geoInput.value = '';
    
    // 2. Reset Checkboxes to default (checked)
    document.querySelectorAll('.filter-group input[type="checkbox"]').forEach(cb => {
        cb.checked = true;
    });

    // 3. Reset global states
    window.globalFilteredIds = null;
    userGeoLat = null;
    userGeoLon = null;
    
    // 4. Clear and reset layers
    geoLayer.clearLayers();
    topologyLayer.clearLayers();
    statusLayer.clearLayers();
    
    // 5. Hide focus/geo UI elements
    document.getElementById('legend-focused').style.display = 'none';
    document.getElementById('legend-ancestor').style.display = 'none';
    document.getElementById('legend-descendant').style.display = 'none';
    
    const geoRadius = document.getElementById('geo-radius-group');
    if (geoRadius) geoRadius.style.display = 'none';
    const geoLegend = document.getElementById('geo-legend');
    if (geoLegend) geoLegend.style.display = 'none';
    const geoStatus = document.getElementById('geo-status');
    if (geoStatus) geoStatus.style.display = 'none';

    // 6. Restore map views and refresh dynamic data
    renderDefaultView();
    renderStatusView(true); // true to skip re-fitting bounds if not needed, but here we want to reset
    
    // 7. Reset map view to national level
    map.setView([4.5709, -74.2973], 6);
});

document.getElementById('btn-search-site').addEventListener('click', () => {
    const val = document.getElementById('site-input').value.trim();
    if (!val) { alert('Por favor ingresa un Site ID!'); return; }
    document.getElementById('name-input').value = '';
    handleSiteFilter(val);
    if (document.getElementById('chk-layer-status').checked) renderStatusView();
});
document.getElementById('site-input').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') document.getElementById('btn-search-site').click();
});

// Name search listeners
document.getElementById('btn-search-name').addEventListener('click', () => {
    const val = document.getElementById('name-input').value.trim();
    if (!val) { alert('Por favor ingresa un nombre de sitio!'); return; }
    document.getElementById('site-input').value = '';
    handleNameFilter(val);
});
document.getElementById('name-input').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') document.getElementById('btn-search-name').click();
});

// CM search listeners
document.getElementById('btn-search-cm').addEventListener('click', () => {
    const val = document.getElementById('cm-input').value.trim();
    if (!val) { alert('Por favor ingresa un CM!'); return; }
    document.getElementById('site-input').value = '';
    document.getElementById('name-input').value = '';
    handleCmFilter(val);
});
document.getElementById('cm-input').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') document.getElementById('btn-search-cm').click();
});

function handleCmFilter(query) {
    const q = query.toLowerCase().trim();
    
    // 1. Search in localStatusData (Backlog) by Ticket ID or cm
    let statusMatches = [];
    if (typeof localStatusData !== 'undefined' && localStatusData) {
        statusMatches = localStatusData.filter(s => 
            (s['Ticket ID'] || '').toLowerCase().includes(q) || 
            (s['cm'] || '').toLowerCase().includes(q)
        );
    }
    
    // 2. Search in localSiteData (Topology) by cm
    const topologyMatches = localSiteData.filter(site => 
        (site.cm || '').toLowerCase().includes(q)
    );
    
    // Combine unique Site IDs
    const combinedSiteIds = new Set([
        ...statusMatches.map(s => s['Site ID']),
        ...topologyMatches.map(s => s['Site ID'])
    ]);
    
    const finalMatches = localSiteData.filter(site => combinedSiteIds.has(site['Site ID']));

    if (finalMatches.length === 0) {
        alert(`No se encontraron registros con CM/Ticket: "${query}"`);
        return;
    }

    if (finalMatches.length === 1) {
        handleSiteFilter(finalMatches[0]['Site ID']);
        return;
    }

    topologyLayer.clearLayers();
    const bounds = L.latLngBounds();
    window.globalFilteredIds = new Set(matches.map(s => s['Site ID']));

    matches.forEach(site => {
        const marker = createFocusMarker(site, 'descendant');
        marker.on('click', () => {
            document.getElementById('site-input').value = site['Site ID'];
            handleSiteFilter(site['Site ID']);
        });
        topologyLayer.addLayer(marker);
        bounds.extend([site.Latitude, site.Longitude]);
    });

    map.fitBounds(bounds, { padding: [80, 80], maxZoom: 14 });
    document.getElementById('legend-focused').style.display = 'flex';
}
function handleNameFilter(query) {
    const q = query.toLowerCase().trim();
    const matches = localSiteData.filter(site => {
        const name = (siteNameMap.get(site['Site ID']) || '').toLowerCase();
        return name.includes(q) || site['Site ID'].toLowerCase().includes(q);
    });

    if (matches.length === 0) {
        alert(`No se encontraron sitios con nombre: "${query}"`);
        return;
    }

    // Single match → full tree search
    if (matches.length === 1) {
        handleSiteFilter(matches[0]['Site ID']);
        return;
    }

    // Multiple matches → show all on map; clicking one triggers full tree
    topologyLayer.clearLayers();
    const bounds = L.latLngBounds();
    window.globalFilteredIds = new Set(matches.map(s => s['Site ID']));

    matches.forEach(site => {
        const marker = createFocusMarker(site, 'descendant');
        // Clicking a result opens the full tree for that site
        marker.on('click', () => {
            document.getElementById('site-input').value = site['Site ID'];
            handleSiteFilter(site['Site ID']);
        });
        topologyLayer.addLayer(marker);
        bounds.extend([site.Latitude, site.Longitude]);
    });

    map.fitBounds(bounds, { padding: [80, 80], maxZoom: 14 });

    // Show legend
    document.getElementById('legend-focused').style.display = 'flex';
    document.getElementById('legend-ancestor').style.display = 'none';
    document.getElementById('legend-descendant').style.display = 'none';
}

// Recursive function to grab all descendants
function getDescendants(nodeId, nodesMap, lines) {
    if (!parentToChildren.has(nodeId)) return;

    // Get coords for the current parent if it exists in our data
    const parentSite = siteMap.get(nodeId);
    const parentCoords = parentSite ? [parentSite.Latitude, parentSite.Longitude] : null;

    parentToChildren.get(nodeId).forEach(child => {
        const childId = child['Site ID'];
        // Prevent infinite loops if there's a circular reference in the data
        if (!nodesMap.has(childId)) {
            nodesMap.set(childId, child);

            if (parentCoords) {
                lines.push({
                    from: [child.Latitude, child.Longitude],
                    to: parentCoords,
                    childId: childId,
                    parentId: nodeId,
                    transport: child['Transport Type']
                });
            }

            // Recurse deeper (Child becomes Parent)
            getDescendants(childId, nodesMap, lines);
        }
    });
}

// Recursive function to grab all ancestors
function getAncestors(nodeId, nodesMap, lines) {
    const site = siteMap.get(nodeId);
    if (!site) return;

    const parentId = site['Parent Site'];
    if (parentId && siteMap.has(parentId)) {
        // Prevent infinite loop
        if (!nodesMap.has(parentId)) {
            const parentSite = siteMap.get(parentId);
            nodesMap.set(parentId, parentSite);

            lines.push({
                from: [site.Latitude, site.Longitude],
                to: [parentSite.Latitude, parentSite.Longitude],
                childId: nodeId,
                parentId: parentId,
                transport: site['Transport Type']
            });

            // Recurse higher
            getAncestors(parentId, nodesMap, lines);
        }
    }
}

function handleSiteFilter(siteId) {
    // Case-insensitive lookup: find the real key in siteMap
    const inputLower = siteId.toLowerCase();
    const realKey = [...siteMap.keys()].find(k => k.toLowerCase() === inputLower) || siteId;

    const focusedSite = siteMap.get(realKey);
    if (!focusedSite) {
        alert(`No se encontró el Site ID: ${siteId}`);
        return;
    }
    siteId = realKey; // use the canonical ID from here on

    // Include all co-located IDs (same coordinates) as focused
    const coIds = getCoLocatedIds(focusedSite);
    const allFocusedIds = [siteId, ...coIds.filter(id => siteMap.has(id))];

    const nodesMap = new Map();
    const nodeRoles = new Map();

    // Mark ALL co-located IDs as focused
    allFocusedIds.forEach(id => {
        const s = siteMap.get(id);
        if (s) {
            nodesMap.set(id, s);
            nodeRoles.set(id, 'focused');
        }
    });

    const allAncestorLines = [];
    const allDescendantLines = [];
    let totalAncestors = 0;
    let totalDescendants = 0;

    // Run tree traversal for EACH focused ID
    allFocusedIds.forEach(id => {
        const s = siteMap.get(id);
        if (!s) return;

        // Ancestors chain UP
        const ancestorsMap = new Map();
        const ancestorLines = [];
        getAncestors(id, ancestorsMap, ancestorLines);
        ancestorsMap.forEach((v, k) => {
            if (!nodeRoles.has(k)) {
                nodesMap.set(k, v);
                nodeRoles.set(k, 'ancestor');
                totalAncestors++;
            }
        });
        allAncestorLines.push(...ancestorLines.map(l => ({ ...l, lineType: 'ancestor' })));

        // Descendants tree DOWN — pre-seed with all focused IDs to avoid cross-linking
        const descendantsMap = new Map(allFocusedIds.map(fid => [fid, siteMap.get(fid)]).filter(([, v]) => v));
        const descendantLines = [];
        getDescendants(id, descendantsMap, descendantLines);
        descendantsMap.forEach((v, k) => {
            if (!allFocusedIds.includes(k) && !nodeRoles.has(k)) {
                nodesMap.set(k, v);
                nodeRoles.set(k, 'descendant');
                totalDescendants++;
            }
        });
        allDescendantLines.push(...descendantLines.map(l => ({ ...l, lineType: 'descendant' })));
    });

    const allLines = [...allAncestorLines, ...allDescendantLines];

    window.globalFilteredIds = new Set(nodesMap.keys());

    renderFocusView(Array.from(nodesMap.values()), allLines, siteId, nodeRoles, allFocusedIds);

    // Show focus legend items
    document.getElementById('legend-focused').style.display = 'flex';
    document.getElementById('legend-ancestor').style.display = totalAncestors > 0 ? 'flex' : 'none';
    document.getElementById('legend-descendant').style.display = totalDescendants > 0 ? 'flex' : 'none';
}



// Initialize map on empty load
renderDefaultView();

// Handle Side Panel Toggle
const panel = document.getElementById('controls-panel');
const toggleBtn = document.getElementById('toggle-panel-btn');
const closeBtn = document.getElementById('close-panel-btn');

if (toggleBtn && panel) {
    toggleBtn.addEventListener('click', () => {
        panel.classList.remove('panel-hidden');
    });
}

if (closeBtn && panel) {
    closeBtn.addEventListener('click', () => {
        panel.classList.add('panel-hidden');
    });
}

// --- Status Map Logic ---

function renderStatusView(isBackground = false) {
    statusLayer.clearLayers();

    const showPerformance = document.getElementById('chk-performance').checked;
    const showTotal = document.getElementById('chk-total').checked;
    const showParcial = document.getElementById('chk-parcial').checked;
    const showOtros = document.getElementById('chk-otros').checked;
    const showDas = document.getElementById('chk-das').checked;
    const showEsco = document.getElementById('chk-esco').checked;
    const showComercial = document.getElementById('chk-comercial').checked;

    const searchVal = document.getElementById('site-input').value.trim();
    const nameSearchVal = document.getElementById('name-input').value.trim();

    // Draw all points based on localStatusData
    if (localStatusData) {
        let hasMatches = false;
        const bounds = L.latLngBounds();

        let countPerformance = 0;
        let countTotal = 0;
        let countParcial = 0;
        let countOtros = 0;
        let countDAS = 0;
        let countEsco = 0;
        let countComercial = 0;
        let countTotalCom = 0;
        let countParcialCom = 0;
        const muniCounts = {};
        const escoDetail = {};
        const comercialDetail = {};
        const escoProvidersList = ['CABAN', 'HYBRICO', 'GOLDEN', 'TOWER3', 'TOWER_SITES'];

        localStatusData.forEach(site => {
            // Filtrar por ID de Sitio
            if (window.globalFilteredIds) {
                const sIdUpper = (site['Site ID'] || '').toUpperCase();
                const found = Array.from(window.globalFilteredIds).some(id => id.toUpperCase() === sIdUpper);
                if (!found) return;
            }
            const status = site.Status;
            const isDAS = site.IsDAS === true || (site['Site Name'] && site['Site Name'].toUpperCase().includes('INDOOR')) || (site['Site ID'] && site['Site ID'].toUpperCase().includes('INDOOR'));
            const alarmNameUpper = (site.AlarmName || '').toUpperCase();
            
            // Priority-based mutual exclusivity for Provider Category
            const isPerformance = alarmNameUpper.includes('3G') || alarmNameUpper.includes('4G') || alarmNameUpper.includes('5G');
            
            const escoProvidersList = ['CABAN', 'HYBRICO', 'GOLDEN', 'TOWER3', 'TOWER_SITES'];
            const p = (site.Proveedor || "").toUpperCase().trim();
            const isEscoPotential = escoProvidersList.includes(p);
            
            let isEsco = false;
            let isComercial = false;
            let isPerfCat = false;

            if (isPerformance) isPerfCat = true;
            else if (isEscoPotential) isEsco = true;
            else isComercial = true;

            let isDasCategory = !isDAS && site.AlarmColor === 'Rojo';
            let isTotal = !isDAS && site.AlarmColor === 'Naranja';
            let isParcial = !isDAS && site.AlarmColor === 'Amarillo';
            let isOtros = !isDAS && site.AlarmColor === 'Gris';

            // Filter logic (para checkboxes)
            // 1. Afectación Row
            let passAfectacion = true;
            if (isPerfCat) { if (!showPerformance) passAfectacion = false; }
            else if (isDAS) { if (!showDas) passAfectacion = false; }
            else if (isDasCategory) { if (!showOtros) passAfectacion = false; }
            else if (isTotal) { if (!showTotal) passAfectacion = false; }
            else if (isParcial) { if (!showParcial) passAfectacion = false; }
            else { if (!showOtros) passAfectacion = false; }
            
            if (!passAfectacion) return;

            // 2. Provider Row
            if (isEsco && !showEsco) return;
            if (isComercial && !showComercial) return;

            // ═══════════════════════════════════════════════════════════════
            // COUNTERS - Only for sites that pass ALL filters
            // ═══════════════════════════════════════════════════════════════
            if (isPerfCat) countPerformance++;
            else if (isEsco) countEsco++;
            else if (isComercial && (isTotal || isParcial)) {
                countComercial++;
                if (isTotal) countTotalCom++;
                if (isParcial) countParcialCom++;
            }
            
            if (isDAS) countDAS++;
            else if (isDasCategory) countOtros++;
            else if (isTotal) countTotal++;
            else if (isParcial) countParcial++;
            else countOtros++;

            // Provider Breakdown (Dynamic)
            if (!isPerfCat) {
                if (isEsco) {
                    escoDetail[p] = (escoDetail[p] || 0) + 1;
                } else if (isComercial && (isTotal || isParcial)) {
                    const name = p || 'OTROS';
                    comercialDetail[name] = (comercialDetail[name] || 0) + 1;
                }
            }

            // Municipio count (Solo si pasa los filtros básicos de la capa)
            const muni = site.Ciudad && site.Ciudad !== 'nan' ? site.Ciudad : 'Desconocido';
            muniCounts[muni] = (muniCounts[muni] || 0) + 1;

            // ══ Solo renderizar en el mapa si tiene coordenadas válidas ══
            if (window.globalFilteredIds && !window.globalFilteredIds.has(site['Site ID'])) return;
            const hasCoords = site.Latitude && site.Longitude && site.Latitude !== 0 && site.Longitude !== 0;
            if (!hasCoords) return;

            let color;
            if (isPerfCat) color = '#eab308'; // Amarillo para Performance
            else if (isDAS) color = '#9333ea'; // Morado para Indoor
            else if (isTotal) color = '#ef4444'; // Rojo para Totales
            else if (isParcial) color = '#f97316'; // Naranja para Parciales
            else color = '#94a3b8'; // Gris para Otros

            // Instantiate our custom TextMarker (match Topology sizing/labels)
            const topologySite = siteMap.get(site['Site ID']) || site;
            const isParent = topologySite['Is Parent'];

            const marker = new TextMarker([site.Latitude, site.Longitude], {
                radius: (isParent || isDAS) ? 4.5 : 3.5,
                color: '#FFFFFF',
                weight: 1,
                fillColor: color,
                fillOpacity: 1,
                textLabel: (searchVal || nameSearchVal || (document.getElementById('cm-input') && document.getElementById('cm-input').value.trim())) ? site['Site ID'] : "" 
            });

            const popupContent = `
                <div style="font-family: Inter; min-width: 220px; user-select: text;">
                    <div style="border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; margin-bottom: 8px;">
                        <strong style="font-size: 14px; color: #1e293b;">${site['Site ID']}</strong><br/>
                        <span style="color: #64748b; font-size: 12px;">${site['Site Name'] || ''}</span>
                        <div style="background:#f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 4px 8px; margin-top: 4px;">
                            <span style="font-weight: 700; font-size: 11px; color: ${isEsco ? '#4f46e5' : '#0891b2'};">${isEsco ? '👷 CATEGORÍA: ESCO' : '💼 CATEGORÍA: COMERCIAL'}</span>
                        </div>
                    </div>
                    <div style="display: flex; flex-direction: column; gap: 6px; font-size: 12px;">
                        <div><b style="color: #475569;">🎫 Ticket ID:</b> <code style="background: #f1f5f9; padding: 2px 4px; border-radius: 4px;">${site['Ticket ID'] || 'N/A'}</code></div>
                        <div><b style="color: #475569;">🚨 Alarma:</b> <span style="color: ${color}; font-weight: 600;">${site.AlarmName || 'N/A'}</span></div>
                        <div><b style="color: #475569;">⚠️ Impacto:</b> <span style="color: ${color}; font-weight: 600;">${status}</span></div>
                        <div><b style="color: #475569;">🏢 Tipo:</b> ${site.Type || 'N/A'}</div>
                        <div><b style="color: #475569;">👷 Proveedor:</b> ${site.Proveedor || 'N/A'}</div>
                        <div><b style="color: #475569;">📍 Ciudad:</b> ${site.Ciudad || 'N/A'}</div>
                    </div>
                </div>
            `;

            marker.bindPopup(popupContent, { maxWidth: 320 });
            
            // Tooltip simple solo al pasar el cursor
            marker.bindTooltip(`<b>${site['Site ID']}</b>${site['Site Name'] ? ' - ' + site['Site Name'] : ''}`, {
                direction: 'top',
                offset: [0, -5]
            });

            statusLayer.addLayer(marker);
            bounds.extend([site.Latitude, site.Longitude]);
            hasMatches = true;
        });

        // Render Summary UI
        const totalFallas = countTotal + countParcial + countOtros + countDAS + countPerformance;
        const sinCoords = localStatusData.filter(s => !s.Latitude || !s.Longitude || s.Latitude === 0 || s.Longitude === 0).length;
        const conCoords = localStatusData.length - sinCoords;
        
        const escoDetailHtml = Object.entries(escoDetail)
            .map(([name, count]) => `<div style="display:flex; justify-content:space-between; font-size:10px; padding: 2px 0;"><span>${name}</span> <b>${count}</b></div>`)
            .join('');

        const tigoCount = comercialDetail['TIGO'] || 0;
        const coltelCount = comercialDetail['COLTEL'] || 0;

        const comercialDetailHtml = `
            <div style="display:flex; justify-content:space-between; font-size:10px; padding: 2px 0; border-bottom: 1px dashed #dbeafe; margin-bottom: 4px; color:#ef4444;"><span>TOTALES</span> <b>${countTotalCom}</b></div>
            <div style="display:flex; justify-content:space-between; font-size:10px; padding: 2px 0; border-bottom: 1px dashed #dbeafe; margin-bottom: 4px; color:#f97316;"><span>PARCIALES</span> <b>${countParcialCom}</b></div>
            <div style="display:flex; justify-content:space-between; font-size:10px; padding: 2px 0;"><span>TIGO</span> <b>${tigoCount}</b></div>
            <div style="display:flex; justify-content:space-between; font-size:10px; padding: 2px 0;"><span>COLTEL</span> <b>${coltelCount}</b></div>
        `;

        const totalCritico = countTotal + countParcial;

        document.getElementById('summary-totals').innerHTML = `
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px;">
                <div style="background:#f3e8ff; padding: 6px; border-radius: 10px; border: 1px solid #e9d5ff; text-align:center;">
                    <div style="font-size: 9px; color: #9333ea; font-weight: 800; text-transform: uppercase;">🏗️ ESCO</div>
                    <div style="font-size: 16px; font-weight: 800; color: #1e293b;">${countEsco}</div>
                </div>
                <div style="background:#eff6ff; padding: 6px; border-radius: 10px; border: 1px solid #dbeafe; text-align:center;">
                    <div style="font-size: 9px; color: #3b82f6; font-weight: 800; text-transform: uppercase;">🏢 COMERCIAL</div>
                    <div style="font-size: 16px; font-weight: 800; color: #1e293b;">${countComercial}</div>
                </div>
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px;">
                <div style="padding: 6px; background:#fdfaff; border-radius: 8px; font-size: 10px; border: 1px solid #f3e8ff;">
                    ${escoDetailHtml || '<span style="font-size:9px; color:#94a3b8;">—</span>'}
                </div>
                <div style="padding: 6px; background:#f0f9ff; border-radius: 8px; font-size: 10px; border: 1px solid #e0f2fe;">
                    ${comercialDetailHtml || '<span style="font-size:9px; color:#94a3b8;">—</span>'}
                </div>
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 5px; font-size: 12px; border-top: 1px dashed #e2e8f0; padding-top: 8px;">
                <div style="color:#eab308;">🟡 Perf: <b>${countPerformance}</b></div>
                <div style="color:#9333ea;">💜 Indoor: <b>${countDAS}</b></div>
                <div style="color:#ef4444;">🔴 Totales: <b>${countTotal}</b></div>
                <div style="color:#f97316;">🟠 Parciales: <b>${countParcial}</b></div>
                <div style="color:#94a3b8;">⚪ Otros: <b>${countOtros}</b></div>
            </div>
            <hr style="border:none; border-top:1px solid #f1f5f9; margin: 8px 0;" />
            <div style="display:flex; justify-content:space-between; font-size:11px; color:#64748b;">
                <span>📍 En mapa: ${conCoords}</span>
                <span>❓ Sin ubicación: ${sinCoords}</span>
            </div>
        `;

        const sortedMunis = Object.entries(muniCounts).sort((a, b) => b[1] - a[1]);
        const muniHtml = sortedMunis.map(m => `
            <div style="display:flex; justify-content:space-between; margin-bottom:4px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px;">
                <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:180px;" title="${m[0]}">${m[0]}</span>
                <span style="font-weight:700; background:#e2e8f0; color:#475569; padding: 2px 6px; border-radius: 10px; font-size:10px;">${m[1]}</span>
            </div>
        `).join('');
        document.getElementById('summary-municipios').innerHTML = muniHtml || '<i style="color:#94a3b8">No hay datos</i>';

        // Solo ajustar la vista si NO es una actualización en segundo plano
        if (!isBackground) {
            if (hasMatches && (searchVal || nameSearchVal)) {
                map.fitBounds(bounds, { padding: [80, 80], maxZoom: 14 });
            } else if (!searchVal && !nameSearchVal) {
                map.setView([4.570868, -74.297333], 6);
            } else if (!hasMatches && (searchVal || nameSearchVal)) {
                // No alertar en background para no interrumpir al usuario
                alert(`No se encontraron tickets activos para el criterio de búsqueda.`);
            }
        }
    } else {
        console.warn("statusData is not defined.");
    }
}


// Layer Toggles Logic
const chkLayerTopology = document.getElementById('chk-layer-topology');
const chkLayerStatus = document.getElementById('chk-layer-status');
const chkLayerGeo = document.getElementById('chk-layer-geo');

const topControls = document.getElementById('topology-controls');
const statusControls = document.getElementById('status-controls');
const geoControls = document.getElementById('geo-controls');

function updateLayers() {
    // Topology Layer
    if (chkLayerTopology.checked) {
        if (!map.hasLayer(topologyLayer)) map.addLayer(topologyLayer);
        topControls.style.display = 'block';
    } else {
        if (map.hasLayer(topologyLayer)) map.removeLayer(topologyLayer);
        topControls.style.display = 'none';
    }

    // Status Layer
    if (chkLayerStatus.checked) {
        if (!map.hasLayer(statusLayer)) {
            map.addLayer(statusLayer);
            renderStatusView(); // Refresh data
        }
        statusControls.style.display = 'block';
    } else {
        if (map.hasLayer(statusLayer)) map.removeLayer(statusLayer);
        statusControls.style.display = 'none';
    }

    // Geo Layer
    if (chkLayerGeo.checked) {
        if (!map.hasLayer(geoLayer)) map.addLayer(geoLayer);
        geoControls.style.display = 'block';
    } else {
        if (map.hasLayer(geoLayer)) map.removeLayer(geoLayer);
        geoControls.style.display = 'none';
    }
}

chkLayerTopology.addEventListener('change', updateLayers);
chkLayerStatus.addEventListener('change', updateLayers);
chkLayerGeo.addEventListener('change', updateLayers);

// Initialize layers based on default checked states
updateLayers();

// Checkbox Logic
document.getElementById('chk-performance').addEventListener('change', () => { renderStatusView(); });
document.getElementById('chk-total').addEventListener('change', () => { renderStatusView(); });
document.getElementById('chk-parcial').addEventListener('change', () => { renderStatusView(); });
document.getElementById('chk-otros').addEventListener('change', () => { renderStatusView(); });
document.getElementById('chk-das').addEventListener('change', () => { renderStatusView(); });
document.getElementById('chk-esco').addEventListener('change', () => { renderStatusView(); });
document.getElementById('chk-comercial').addEventListener('change', () => { renderStatusView(); });




// ═══════════════════════════════════════════════════════
// GEO TAB — Filtrar sitios por geolocalización del usuario
// ═══════════════════════════════════════════════════════

let userGeoLat = null;
let userGeoLon = null;

// Haversine: distance in km between two lat/lon points
function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2
        + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180)
        * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Group sites by location (rounded to 5 decimal places to handle float precision)
function buildGeoGroups(sites) {
    const groups = new Map(); // "lat,lon" -> { name, ids, lat, lon, status, type }
    sites.forEach(site => {
        const lat = site.Latitude;
        const lon = site.Longitude;
        if (lat == null || lon == null) return;
        const key = `${lat.toFixed(5)},${lon.toFixed(5)}`;
        if (!groups.has(key)) {
            // Find if this site has a ticket in localStatusData
            const statusRec = (typeof localStatusData !== 'undefined' && localStatusData) ? localStatusData.find(s => 
                s['Site ID'] === site['Site ID'] || 
                (Math.abs(s.Latitude - lat) < 0.0001 && Math.abs(s.Longitude - lon) < 0.0001)
            ) : null;

            const name = siteNameMap.get(site['Site ID']) || site['Site Name'] || '';
            const fullName = name ? `${site['Site ID']} - ${name}` : site['Site ID'];

            groups.set(key, {
                name: fullName || 'Sin nombre',
                ids: [],
                lat,
                lon,
                status: statusRec ? statusRec.Status : '',
                alarm: statusRec ? statusRec.AlarmName : '',
                ticketId: statusRec ? statusRec['Ticket ID'] : '',
                alarmColor: statusRec ? statusRec.AlarmColor : '',
                type: site['Transport Type'] || (statusRec ? statusRec.Type : ''),
                proveedor: site['Proveedor'] || (statusRec ? statusRec.Proveedor : ''),
                hasTicket: !!statusRec,
                isDAS: site.IsDAS || (statusRec ? statusRec.IsDAS : false) || 
                       (site['Site ID'] && site['Site ID'].toUpperCase().includes('DAS')) || 
                       (name && name.toUpperCase().includes('DAS'))
            });
        }
        const g = groups.get(key);
        const id = site['Site ID'];
        if (id && !g.ids.includes(id)) g.ids.push(id);
        
        // Si cualquier sitio del grupo es DAS, marcar el grupo como DAS
        if (site.IsDAS || (id && id.toUpperCase().includes('DAS'))) g.isDAS = true;
    });
    return Array.from(groups.values());
}

// Render geo view: user pin + radius circle + grouped site markers
function renderGeoView(userLat, userLon, radiusKm) {
    try {
        geoLayer.clearLayers();


    // ── User location marker (purple pulsing) ──
    const userIcon = L.divIcon({
        className: '',
        iconAnchor: [11, 11],
        html: `<div class="user-location-marker"><div class="user-location-ring"></div><div class="user-location-dot"></div></div>`
    });
    const userMarker = L.marker([userLat, userLon], { icon: userIcon });
    userMarker.bindTooltip('📍 <strong>Tu ubicación</strong>', {
        permanent: true, direction: 'top', offset: [0, -18], className: 'permanent-label'
    });
    geoLayer.addLayer(userMarker);

    // ── Radius circle ──
    L.circle([userLat, userLon], {
        radius: radiusKm * 1000,
        color: '#8b5cf6',
        weight: 1.5,
        opacity: 0.5,
        fillColor: '#8b5cf6',
        fillOpacity: 0.06,
        interactive: false
    }).addTo(topologyLayer);

    // ── Use localSiteData to search among ALL topology sites ──
    const sourceData = localSiteData;

    // ── Filter by radius ──
    const nearby = sourceData.filter(site =>
        site.Latitude != null && site.Longitude != null &&
        haversineKm(userLat, userLon, site.Latitude, site.Longitude) <= radiusKm
    );

    // ── Draw Topology Lines for nearby sites ──
    nearby.forEach(site => {
        const parentId = site['Parent Site'];
        if (parentId && siteMap.has(parentId)) {
            const parentSite = siteMap.get(parentId);
            // Draw line even if parent is outside radius? User said "dentro del radio". 
            // Usually we show the connection if the site itself is the focus.
            L.polyline([
                [parentSite.Latitude, parentSite.Longitude],
                [site.Latitude, site.Longitude]
            ], {
                color: '#64748b',
                weight: 1.5,
                opacity: 0.5,
                dashArray: '5, 5'
            }).addTo(geoLayer);
        }
    });

    // ── Group by location ──
    const groups = buildGeoGroups(nearby);

    // ── Render one marker per unique location ──
    groups.forEach(group => {
        const hasMultiple = group.ids.length > 1;
        // Determinación de color según AlarmColor o DAS
        let color = '#94a3b8'; // Default: Gris
        if (group.isDAS) {
            color = '#9333ea'; // Morado para Indoor
        } else if (group.hasTicket) {
            const alarmUpper = (group.alarm || '').toUpperCase();
            if (alarmUpper.includes('3G') || alarmUpper.includes('4G') || alarmUpper.includes('5G')) {
                color = '#eab308'; // Performance: Amarillo
            } else if (group.alarmColor === 'Naranja') {
                color = '#ef4444'; // Totales: Rojo
            } else if (group.alarmColor === 'Amarillo') {
                color = '#f97316'; // Parciales: Naranja
            } else {
                color = '#94a3b8'; // Otros: Gris
            }
        }

        const marker = L.circleMarker([group.lat, group.lon], {
            radius: hasMultiple ? 9 : 7,
            fillColor: color,
            color: '#fff',
            weight: 2,
            fillOpacity: 1
        });

        const idsHtml = group.ids.length > 0
            ? group.ids.join(', ')
            : 'N/A';

        const ticketLine = group.hasTicket
            ? `<div style="background:#fef2f2;border-left:4px solid ${color};border-radius:4px;padding:6px 10px;margin-bottom:6px;">
                 <b style="font-size:11px;color:${color};">⚠️ FALLA ACTIVA:</b><br/>
                 <span style="font-size:12px;color:#1e293b;"><b>Alarma:</b> ${group.alarm}</span><br/>
                 <span style="font-size:11px;color:#64748b;"><b>Ticket:</b> ${group.ticketId}</span>
               </div>`
            : '';

        const statusLine = group.status
            ? `<br/><span style="color:#64748b;"><b>Estado:</b> ${group.status}</span>`
            : '';
        const typeLine = group.type
            ? `<br/><span style="color:#64748b;"><b>Tipo:</b> ${group.type}</span>`
            : '';

        marker.bindPopup(`
            <div style="font-family:Inter;min-width:200px;max-width:280px;">
                <p style="font-weight:800;font-size:14px;margin:0 0 6px 0;color:#0e7490;">${group.name}</p>
                ${ticketLine}
                <div style="background:#f0fdf4;border-radius:8px;padding:8px 10px;margin-bottom:6px;">
                    <b style="font-size:12px;color:#065f46;">IDs (${group.ids.length}):</b><br/>
                    <span style="font-size:12px;color:#1e293b;word-break:break-all;">${idsHtml}</span>
                </div>
                ${statusLine}${typeLine}
                <br/><span style="color:#64748b;"><b>Proveedor:</b> ${group.proveedor || 'N/A'}</span>
                <hr style="border:none;border-top:1px solid #e2e8f0;margin:8px 0;"/>
                <small style="color:#94a3b8;">📍 ${group.lat.toFixed(5)}, ${group.lon.toFixed(5)}</small>
            </div>
        `, { maxWidth: 300 });

        // Add permanent label (Site ID - Name)
        marker.bindTooltip(group.name, {
            permanent: true,
            direction: 'top',
            offset: [0, -10],
            className: 'permanent-label'
        });

        geoLayer.addLayer(marker);

    });

    // ── Update status badge ──
    const badge = document.getElementById('geo-status');
    badge.style.display = 'block';
    badge.innerHTML = groups.length > 0
        ? `✅ <strong>${groups.length}</strong> sitio(s) encontrado(s) dentro de <strong>${radiusKm} km</strong><br/><small>${nearby.length} registro(s) agrupados</small>`
        : `⚠️ Sin sitios en el radio de <strong>${radiusKm} km</strong>. Intenta aumentar el radio.`;

    // ── Fit map to radius ──
    map.fitBounds(
        L.latLng(userLat, userLon).toBounds(radiusKm * 1000 * 2),
        { padding: [40, 40] }
    );
    } catch (err) {
        console.error("Error in renderGeoView:", err);
        alert("Error al renderizar la vista Geo: " + err.message);
    }
}


// ── Event: Obtener ubicación ──
document.getElementById('btn-get-location').addEventListener('click', () => {
    const badge = document.getElementById('geo-status');
    badge.style.display = 'block';
    badge.textContent = '⏳ Obteniendo ubicación...';

    if (!navigator.geolocation) {
        badge.textContent = '❌ Tu navegador no soporta geolocalización.';
        return;
    }

    navigator.geolocation.getCurrentPosition(
        (pos) => {
            userGeoLat = pos.coords.latitude;
            userGeoLon = pos.coords.longitude;
            // Show radius controls
            document.getElementById('geo-radius-group').style.display = 'block';
            document.getElementById('geo-legend').style.display = 'block';
            const radius = parseInt(document.getElementById('radius-slider').value, 10);
            renderGeoView(userGeoLat, userGeoLon, radius);
        },
        (err) => {
            badge.style.display = 'block';
            badge.textContent = `❌ Error: ${err.message}. Verifica los permisos de ubicación.`;
        },
        { enableHighAccuracy: true, timeout: 10000 }
    );
});

// ── Event: Cambiar radio (slider) ──
document.getElementById('radius-slider').addEventListener('input', (e) => {
    const km = parseInt(e.target.value, 10);
    document.getElementById('radius-value').textContent = `${km} km`;
    if (userGeoLat !== null && userGeoLon !== null) {
        renderGeoView(userGeoLat, userGeoLon, km);
    }
});

// ── Event: Buscar por dirección ──
const btnGeoSearch = document.getElementById('btn-geo-search');
if (btnGeoSearch) {
    btnGeoSearch.addEventListener('click', async () => {
        const address = document.getElementById('geo-address-input').value.trim();
        if (!address) {
            alert("Por favor ingresa una dirección o ciudad.");
            return;
        }

        const badge = document.getElementById('geo-status');
        badge.style.display = 'block';
        badge.textContent = '⏳ Buscando coordenadas...';

        try {
            let data = [];
            try {
                const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}`);
                data = await response.json();
            } catch (nominatimErr) {
                console.warn("Nominatim failed, trying Photon fallback...", nominatimErr);
                const response = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(address)}`);
                const photonData = await response.json();
                if (photonData && photonData.features) {
                    data = photonData.features.map(f => ({
                        lat: f.geometry.coordinates[1],
                        lon: f.geometry.coordinates[0],
                        display_name: f.properties.name + ", " + (f.properties.city || f.properties.country || "")
                    }));
                }
            }

            if (data && data.length > 0) {

                userGeoLat = parseFloat(data[0].lat);
                userGeoLon = parseFloat(data[0].lon);

                // Mostrar controles de radio
                document.getElementById('geo-radius-group').style.display = 'block';
                document.getElementById('geo-legend').style.display = 'block';
                const radius = parseInt(document.getElementById('radius-slider').value, 10);

                // Renderizar vista
                if (!isNaN(userGeoLat) && !isNaN(userGeoLon)) {
                    renderGeoView(userGeoLat, userGeoLon, radius);
                    // Actualizar badge con el nombre corto encontrado
                    badge.innerHTML = `📍 Encontrado: <strong>${data[0].display_name.split(',')[0]}</strong>`;
                } else {
                    badge.innerHTML = `❌ Coordenadas inválidas para: "${address}"`;
                }
            } else {
                badge.innerHTML = `❌ No se encontraron resultados para: "${address}"`;
            }
        } catch (err) {
            badge.style.display = 'block';
            badge.textContent = `❌ Error en la búsqueda: ${err.message}`;
        }
    });

    document.getElementById('geo-address-input').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') btnGeoSearch.click();
    });
}


// ═══════════════════════════════════════════════════════
// REFRESH LOGIC — Actualización automática de datos
// ═══════════════════════════════════════════════════════

let refreshTimer = null;
let refreshProgressInterval = null;
let lastRefreshTime = new Date();

async function fetchDataFile(url, varName) {
    const isLocal = location.protocol === 'file:';
    const MAX_RETRIES = 5;
    const TIMEOUT_MS = 15000;
    
    // Fallback para protocolo file:// (CORS bloquea fetch() local en Chrome/Edge)
    if (isLocal) {
        return new Promise((resolve, reject) => {
            console.log(`Cargando ${url} vía script tag (Protocolo Local)...`);
            const script = document.createElement('script');
            script.src = `${url}?t=${Date.now()}`;
            script.onload = () => {
                const data = window[varName];
                if (data) {
                    console.log(`[OK] ${varName} cargado (Local). Registros: ${data.length}`);
                    document.body.removeChild(script);
                    resolve(data);
                } else {
                    document.body.removeChild(script);
                    reject(new Error(`Variable ${varName} no encontrada tras cargar script.`));
                }
            };
            script.onerror = (e) => {
                document.body.removeChild(script);
                reject(new Error(`Error al cargar el script local ${url}`));
            };
            document.body.appendChild(script);
        });
    }

    // Lógica original para Servidores Web (HTTP/HTTPS) con reintentos automáticos
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
            if (attempt > 1) {
                const apiText = document.getElementById('api-status-text');
                const apiStatus = document.getElementById('api-status');
                const apiDot = document.getElementById('api-status-dot');
                if (apiText) {
                    apiText.innerText = 'Reconectando...';
                    apiText.style.color = '#b45309';
                }
                if (apiStatus) {
                    apiStatus.style.background = 'rgba(245, 158, 11, 0.1)';
                    apiStatus.style.borderColor = 'rgba(245, 158, 11, 0.2)';
                }
                if (apiDot) apiDot.style.background = '#f59e0b';
            }

            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);
            
            const response = await fetch(`${url}?t=${Date.now()}`, {
                cache: 'no-store',
                signal: controller.signal
            });
            clearTimeout(timeoutId);
            
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            const text = await response.text();
            
            // Extraer array del archivo JS (Ej: "var siteData = [...];")
            const start = text.indexOf('[');
            const end = text.lastIndexOf(']');
            
            if (start !== -1 && end !== -1) {
                const jsonStr = text.substring(start, end + 1);
                const data = JSON.parse(jsonStr);
                return data;
            }
            throw new Error('Formato de datos inválido en respuesta JSON');
        } catch (err) {
            console.warn(`[Intento ${attempt}/${MAX_RETRIES}] Error cargando ${url}:`, err.message);
            if (attempt === MAX_RETRIES) {
                console.error(`[ERROR FINAL] Todos los intentos fallaron para ${url}`);
                throw err;
            }
            // Retardo controlado antes de reintentar
            await new Promise(r => setTimeout(r, 2000 * attempt));
        }
    }
    return null;
}

async function performRefresh() {
    const statusText = document.getElementById('refresh-status-text');
    const backlogBadge = document.getElementById('backlog-status-badge');
    const apiStatus = document.getElementById('api-status');
    const apiDot = document.getElementById('api-status-dot');
    const apiText = document.getElementById('api-status-text');
    const refreshBtn = document.getElementById('btn-actualizar');
    const refreshIcon = refreshBtn ? refreshBtn.querySelector('.refresh-icon') : null;

    try {
        if (refreshIcon) refreshIcon.classList.add('rotating');
        if (statusText) statusText.textContent = "Obteniendo API...";
        
        // --- NUEVO: Sincronización Real con la API vía server.py ---
        const syncTimeSpan = document.getElementById('api-sync-time');
        try {
            const syncRes = await fetch('/sync');
            const syncData = await syncRes.json();
            if (syncData.status === 'success' && syncTimeSpan) {
                syncTimeSpan.innerText = `API: ${syncData.time}`;
            }
        } catch (e) {
            console.warn("No se pudo sincronizar con la API vía servidor (server.py no detectado).");
        }
        // -----------------------------------------------------------

        if (statusText) statusText.textContent = "Sincronizando Archivos...";
        
        if (apiStatus) apiStatus.style.background = 'rgba(59, 130, 246, 0.1)';
        if (apiStatus) apiStatus.style.borderColor = 'rgba(59, 130, 246, 0.2)';
        if (apiDot) apiDot.style.background = '#3b82f6';
        if (apiText) {
            apiText.innerText = 'Actualizando...';
            apiText.style.color = '#1e40af';
        }

        if (backlogBadge) {
            backlogBadge.textContent = "Sincronizando";
            backlogBadge.className = "status-badge status-syncing";
        }
        
        const [newSites, newStatus] = await Promise.all([
            fetchDataFile('data.js', 'siteData'),
            fetchDataFile('status_data.js', 'statusData')
        ]);

        let updated = false;

        // Validar si la respuesta es exitosa
        if (!newSites || !newStatus) {
            throw new Error("No se pudo obtener respuesta de los archivos de datos.");
        }

        if (newStatus && Array.isArray(newStatus)) {
            localStatusData = newStatus;
            renderStatusView(true);
            updated = true;
        }

        if (newSites && Array.isArray(newSites)) {
            localSiteData = newSites;
            
            // Rebuild lookups
            siteMap.clear();
            siteNameMap.clear();
            parentToChildren.clear();
            coordToSites.clear();

            localSiteData.forEach(site => {
                const sId = site['Site ID'];
                if (!sId) return;

                siteMap.set(sId, site);
                siteNameMap.set(sId, site['Site Name'] || sId);
                
                const pId = site['Parent Site'];
                if (pId) {
                    if (!parentToChildren.has(pId)) parentToChildren.set(pId, []);
                    parentToChildren.get(pId).push(site);
                }

                if (site.Latitude != null && site.Longitude != null) {
                    const key = `${site.Latitude.toFixed(5)},${site.Longitude.toFixed(5)}`;
                    if (!coordToSites.has(key)) coordToSites.set(key, []);
                    coordToSites.get(key).push(site['Site ID']);
                }
            });

            populateNameDatalist();
            
            if (chkLayerTopology.checked) {
                const siteVal = document.getElementById('site-input').value.trim();
                const nameVal = document.getElementById('name-input').value.trim();
                if (siteVal) handleSiteFilter(siteVal);
                else if (nameVal) handleNameFilter(nameVal);
                else renderDefaultView();
            }
            updated = true;
        }

        // Actualizar Geo si es necesario
        if (chkLayerGeo.checked && userGeoLat !== null && userGeoLon !== null) {
            const radius = parseInt(document.getElementById('radius-slider').value, 10);
            renderGeoView(userGeoLat, userGeoLon, radius);
        }
        
        if (updated) {
            lastRefreshTime = new Date();
            updateRefreshUI();
            if (statusText) statusText.textContent = "Sincronizado";
            if (apiStatus) apiStatus.style.background = 'rgba(16, 185, 129, 0.1)';
            if (apiStatus) apiStatus.style.borderColor = 'rgba(16, 185, 129, 0.2)';
            if (apiDot) apiDot.style.background = '#10b981';
            if (apiText) {
                apiText.innerText = 'Conectado';
                apiText.style.color = '#065f46';
            }
            if (backlogBadge) {
                backlogBadge.textContent = "Sincronizado";
                backlogBadge.className = "status-badge status-black";
            }
        } else {
            if (statusText) statusText.textContent = "Sin cambios";
            if (apiStatus) apiStatus.style.background = 'rgba(16, 185, 129, 0.1)';
            if (apiStatus) apiStatus.style.borderColor = 'rgba(16, 185, 129, 0.2)';
            if (apiDot) apiDot.style.background = '#10b981';
            if (apiText) {
                apiText.innerText = 'Conectado';
                apiText.style.color = '#065f46';
            }
            if (backlogBadge) {
                backlogBadge.textContent = "Sin cambios";
                backlogBadge.className = "status-badge status-online";
            }
        }

    } catch (err) {
        console.error("Error durante el refresco:", err);
        if (statusText) statusText.textContent = "Error al sincronizar";
        if (apiStatus) apiStatus.style.background = 'rgba(239, 68, 68, 0.1)';
        if (apiStatus) apiStatus.style.borderColor = 'rgba(239, 68, 68, 0.2)';
        if (apiDot) apiDot.style.background = '#ef4444';
        if (apiText) {
            apiText.innerText = 'Sin conexión';
            apiText.style.color = '#991b1b';
        }
        if (backlogBadge) {
            backlogBadge.textContent = "Error";
            backlogBadge.className = "status-badge status-error";
        }
    } finally {
        if (refreshBtn) refreshBtn.disabled = false;
        if (refreshIcon) refreshIcon.classList.remove('rotating');
        
        setTimeout(() => {
            if (statusText && (statusText.textContent === "Sincronizado" || statusText.textContent === "Sin cambios")) {
                statusText.textContent = "Actualización";
            }
            if (backlogBadge && (backlogBadge.textContent === "Sincronizado" || backlogBadge.textContent === "Sin cambios")) {
                backlogBadge.textContent = "En línea";
                backlogBadge.className = "status-badge status-black";
            }
        }, 3000);
    }
}

function updateRefreshUI() {
    const timeSpan = document.getElementById('last-update-time');
    const timeStr = lastRefreshTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    timeSpan.textContent = `Última: ${timeStr}`;
}

function startAutoRefresh() {
    stopAutoRefresh();
    const interval = parseInt(document.getElementById('refresh-interval').value, 10);
    const progressContainer = document.getElementById('refresh-progress-container');
    const progressBar = document.getElementById('refresh-progress-bar');
    
    progressContainer.style.display = 'block';
    
    let elapsed = 0;
    const step = 1000; // 1 second
    
    function tick() {
        if (!document.getElementById('chk-auto-refresh').checked) return;
        
        elapsed += step;
        const percent = Math.min((elapsed / interval) * 100, 100);
        progressBar.style.width = `${percent}%`;
        
        if (elapsed >= interval) {
            elapsed = 0;
            progressBar.style.width = '0%';
            // Usamos performRefresh y esperamos a que termine para seguir contando
            performRefresh().then(() => {
                refreshProgressInterval = setTimeout(tick, step);
            });
        } else {
            refreshProgressInterval = setTimeout(tick, step);
        }
    }
    
    refreshProgressInterval = setTimeout(tick, step);
}

function stopAutoRefresh() {
    if (refreshProgressInterval) clearTimeout(refreshProgressInterval);
    document.getElementById('refresh-progress-container').style.display = 'none';
    document.getElementById('refresh-progress-bar').style.width = '0%';
}

// Persistence and Initialization
window.addEventListener('load', () => {
    // Actualización de fecha/hora en header
    setInterval(() => {
        const dt = document.getElementById('header-datetime');
        if (dt) {
            const now = new Date();
            dt.textContent = now.toLocaleDateString() + ' ' + now.toLocaleTimeString();
        }
    }, 1000);

    // Verificar protocolo
    if (location.protocol === 'file:') {
        const warning = document.createElement('div');
        warning.style.cssText = "position:fixed; top:10px; right:10px; background:#fef2f2; border:1px solid #ef4444; color:#991b1b; padding:12px; border-radius:8px; font-size:12px; z-index:9999; box-shadow:0 10px 15px -3px rgba(0,0,0,0.1); max-width:300px;";
        warning.innerHTML = `<strong>⚠️ Protocolo Local Detectado</strong><br>El navegador bloquea el auto-refresco en archivos locales (CORS). <br><br>Para que funcione, abre este proyecto usando un servidor local (ej: Live Server en VS Code o "python -m http.server").`;
        document.body.appendChild(warning);
        setTimeout(() => warning.style.opacity = "0.7", 10000);
    }

    let savedAuto = localStorage.getItem('medussa_auto_refresh');
    if (savedAuto === null) {
        savedAuto = true; // Habilitar por defecto la primera vez
        localStorage.setItem('medussa_auto_refresh', true);
    } else {
        savedAuto = savedAuto === 'true';
    }
    const savedInterval = localStorage.getItem('medussa_refresh_interval');
    
    if (savedInterval) {
        document.getElementById('refresh-interval').value = savedInterval;
    }
    
    if (savedAuto) {
        document.getElementById('chk-auto-refresh').checked = true;
        performRefresh();
        startAutoRefresh();
    }
    
    updateRefreshUI();
    renderDefaultView();
    renderStatusView(true); // Populate summary from start
});

document.getElementById('btn-actualizar').addEventListener('click', performRefresh);

document.getElementById('chk-auto-refresh').addEventListener('change', (e) => {
    localStorage.setItem('medussa_auto_refresh', e.target.checked);
    if (e.target.checked) {
        performRefresh();
        startAutoRefresh();
    }
    else stopAutoRefresh();
});

document.getElementById('refresh-interval').addEventListener('change', (e) => {
    localStorage.setItem('medussa_refresh_interval', e.target.value);
    if (document.getElementById('chk-auto-refresh').checked) startAutoRefresh();
});


// ── Filtros de Backlog: Re-renderizar al cambiar ──
['chk-total', 'chk-parcial', 'chk-otros', 'chk-das', 'chk-esco', 'chk-comercial'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
        el.addEventListener('change', () => {
            if (document.getElementById('chk-layer-status').checked) {
                renderStatusView();
            }
        });
    }
});
