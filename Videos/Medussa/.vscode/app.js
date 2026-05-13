// Verify data is loaded
if (typeof siteData === 'undefined') {
    alert("Data failed to load! Ensure data.js was generated correctly.");
}

// Map Initialization - Using preferCanvas for massive performance boost
const map = L.map('map', { preferCanvas: true }).setView([4.570868, -74.297333], 6);

// Base Map Layer
L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
    subdomains: 'abcd',
    maxZoom: 20
}).addTo(map);

// Using standard Layer Groups
const mainLayer = L.layerGroup().addTo(map);

// Colors — light orange for parents/ancestors, light blue for children/descendants
const colorParent = '#fb923c'; // Light orange
const colorChild = '#60a5fa'; // Light blue

// Data Lookups
const siteMap = new Map(); // siteId -> siteObject
const parentToChildren = new Map(); // parentId -> [childSiteObject1, ...]

siteData.forEach(site => {
    const sId = site['Site ID'];
    siteMap.set(sId, site);

    const pId = site['Parent Site'];
    if (pId) {
        if (!parentToChildren.has(pId)) {
            parentToChildren.set(pId, []);
        }
        parentToChildren.get(pId).push(site);
    }
});

// Site Name lookup: siteId -> siteName (from statusData)
const siteNameMap = new Map();
if (typeof statusData !== 'undefined') {
    statusData.forEach(s => {
        if (s['Site ID'] && s['Site Name']) siteNameMap.set(s['Site ID'], s['Site Name']);
    });
}

// Co-location lookup: "lat,lon" -> [siteId, ...]
const coordToSites = new Map();
siteData.forEach(site => {
    if (site.Latitude == null || site.Longitude == null) return;
    const key = `${site.Latitude.toFixed(5)},${site.Longitude.toFixed(5)}`;
    if (!coordToSites.has(key)) coordToSites.set(key, []);
    coordToSites.get(key).push(site['Site ID']);
});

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
    if (sId.includes('-')) return sId;
    const netcoCoId = getCoLocatedIds(site).find(id => id.includes('-'));
    return netcoCoId || sId;
}

// Populate Datalists for UX

// Populate Site Name datalist — one entry per unique name (deduplicated)
const nameOptionsList = document.getElementById('name-options');
if (nameOptionsList) {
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
    let icon;

    if (role === 'focused') {
        icon = L.divIcon({
            className: '',
            iconAnchor: [11, 11],
            popupAnchor: [0, -18],
            html: `<div class="focused-marker"><div class="focused-marker-ring"></div><div class="focused-marker-dot"></div></div>`
        });
    } else {
        const color = role === 'ancestor' ? colorParent : colorChild;
        const sz = role === 'ancestor' ? '1.1rem' : '0.95rem';
        const pinStyle = `background-color:${color};width:${sz};height:${sz};display:block;left:-0.5rem;top:-0.5rem;position:relative;border-radius:2rem 2rem 0;transform:rotate(45deg);border:1.5px solid #fff;box-shadow:0 2px 4px rgba(0,0,0,0.3);`;
        icon = L.divIcon({
            className: 'custom-pin',
            iconAnchor: [0, 12],
            popupAnchor: [0, -20],
            html: `<span style="${pinStyle}"></span>`
        });
    }

    const marker = L.marker([site.Latitude, site.Longitude], { icon });
    const sId = site['Site ID'];
    const siteName = siteNameMap.get(sId) || '';
    const nameDisplay = siteName ? `<span style="color:#475569;font-size:11px;font-weight:500;"> — ${siteName}</span>` : '';

    // Co-located siblings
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
        const labelName = siteName ? ` — ${siteName}` : '';
        marker.bindTooltip(`<strong>⭐ ${sId}</strong>${labelName}`, {
            permanent: true, direction: 'top', offset: [0, -18],
            className: 'focused-site-label'
        });
        marker.bindPopup(`
            <div style="font-family:Inter;min-width:210px;max-width:290px;">
                <p style="color:#f59e0b;font-weight:800;font-size:14px;margin:0 0 4px 0;">⭐ Sitio Buscado</p>
                ${siteName ? `<p style="color:#0f172a;font-size:13px;font-weight:700;margin:0 0 8px 0;">${siteName}</p>` : ''}
                <b>Site ID:</b> ${sId}<br/>
                <b>Parent:</b> ${site['Parent Site'] || '— (Raíz)'}<br/>
                <b>Transporte:</b> ${site['Transport Type'] || 'Desconocido'}<br/>
                <b>Coords:</b> ${site.Latitude.toFixed(4)}, ${site.Longitude.toFixed(4)}
                ${coHtml}
            </div>`, { maxWidth: 300 });
    } else {
        marker.bindTooltip(
            `<strong>${sId}</strong>${nameDisplay}`,
            { permanent: true, direction: 'top', offset: [0, -10], className: 'permanent-label' }
        );
        // Rich popup on hover — full site info for ancestor/descendant nodes
        const roleLabel = role === 'ancestor' ? '🔺 Ancestro' : '🔵 Descendiente';
        const roleColor = role === 'ancestor' ? colorParent : colorChild;
        marker.bindPopup(`
            <div style="font-family:Inter;min-width:200px;max-width:270px;">
                <p style="color:${roleColor};font-weight:800;font-size:13px;margin:0 0 4px 0;">${roleLabel}</p>
                ${siteName ? `<p style="color:#0f172a;font-size:13px;font-weight:700;margin:0 0 6px 0;">${siteName}</p>` : ''}
                <b>Site ID:</b> ${sId}<br/>
                <b>Parent:</b> ${site['Parent Site'] || '— (Raíz)'}<br/>
                <b>Transporte:</b> ${site['Transport Type'] || 'Desconocido'}<br/>
                <b>Coords:</b> ${site.Latitude.toFixed(4)}, ${site.Longitude.toFixed(4)}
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
    mainLayer.clearLayers();

    // Draw relationship lines first so markers render on top
    // NOTE: polylineDecorator is NOT used here — it conflicts with preferCanvas:true on zoom with large datasets
    siteData.forEach(site => {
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
            }).addTo(mainLayer);
        }
    });

    // Draw all site points as canvas TextMarkers — label shows Netco ID (with '-')
    siteData.forEach(site => {
        const isParent = site['Is Parent'];
        const sId = site['Site ID'];
        const siteName = siteNameMap.get(sId) || '';
        const marker = new TextMarker([site.Latitude, site.Longitude], {
            radius: isParent ? 4.5 : 3.5,
            color: '#FFFFFF',
            weight: 1,
            fillColor: isParent ? colorParent : colorChild,
            fillOpacity: 1,
            textLabel: getNetcoLabel(site)  // Netco ID preferred (contains '-')
        });

        // Rich hover tooltip — same info as the focused popup
        const roleLabel = isParent ? '🔺 Parent Site' : '🔵 Site';
        marker.bindTooltip(`
            <div style="font-family:Inter;min-width:200px;max-width:270px;">
                <p style="color:${isParent ? colorParent : colorChild};font-weight:800;font-size:13px;margin:0 0 4px 0;">${roleLabel}</p>
                ${siteName ? `<p style="color:#0f172a;font-size:13px;font-weight:700;margin:0 0 6px 0;">${siteName}</p>` : ''}
                <b>Site ID:</b> ${sId}<br/>
                <b>Parent:</b> ${site['Parent Site'] || '— (Raíz)'}<br/>
                <b>Transporte:</b> ${site['Transport Type'] || 'Desconocido'}<br/>
                <b>Coords:</b> ${site.Latitude.toFixed(4)}, ${site.Longitude.toFixed(4)}
            </div>`, { direction: 'top', className: 'permanent-label', sticky: false, offset: [0, -6] });

        mainLayer.addLayer(marker);
    });

    map.setView([4.570868, -74.297333], 6);
}

// Combined focused marker for multiple IDs sharing the same coordinates
function createGroupedFocusMarker(sites) {
    const icon = L.divIcon({
        className: '',
        iconAnchor: [11, 11],
        popupAnchor: [0, -18],
        html: `<div class="focused-marker"><div class="focused-marker-ring"></div><div class="focused-marker-dot"></div></div>`
    });

    const marker = L.marker([sites[0].Latitude, sites[0].Longitude], { icon });
    const ids = sites.map(s => s['Site ID']);

    // Tooltip: show all IDs
    const tooltipIds = ids.join(' / ');
    const firstName = siteNameMap.get(ids[0]) || '';
    marker.bindTooltip(
        `<strong>⭐ ${tooltipIds}</strong>${firstName ? ` — ${firstName}` : ''}`,
        { permanent: true, direction: 'top', offset: [0, -18], className: 'focused-site-label' }
    );

    // Popup: all IDs with names
    const idsHtml = ids.map(id => {
        const n = siteNameMap.get(id) || '';
        return `<div style="padding:3px 0;border-bottom:1px solid #f1f5f9;"><b>${id}</b>${n ? ` <span style="color:#64748b;font-size:11px;">— ${n}</span>` : ''}</div>`;
    }).join('');

    const coIds = getCoLocatedIds(sites[0]);
    marker.bindPopup(`
        <div style="font-family:Inter;min-width:220px;max-width:300px;">
            <p style="color:#f59e0b;font-weight:800;font-size:14px;margin:0 0 6px 0;">⭐ Sitio Buscado</p>
            ${firstName ? `<p style="color:#0f172a;font-size:13px;font-weight:700;margin:0 0 8px 0;">${firstName}</p>` : ''}
            <div style="background:#fffbeb;border-radius:8px;padding:8px 10px;margin-bottom:8px;">
                <b style="font-size:12px;color:#92400e;">📌 IDs en esta ubicación (${ids.length}):</b>
                <div style="margin-top:4px;">${idsHtml}</div>
            </div>
            <b>Parent:</b> ${sites[0]['Parent Site'] || '— (Raíz)'}<br/>
            <b>Transporte:</b> ${sites[0]['Transport Type'] || 'Desconocido'}<br/>
            <b>Coords:</b> ${sites[0].Latitude.toFixed(4)}, ${sites[0].Longitude.toFixed(4)}
        </div>`, { maxWidth: 320 });

    return marker;
}

// Render Focus View — role-aware coloring, groups co-located focused nodes into one marker
function renderFocusView(nodesToDraw, linesToDraw, focusedSiteId = null, nodeRoles = new Map(), allFocusedIds = []) {
    mainLayer.clearLayers();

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

        mainLayer.addLayer(line);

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
        mainLayer.addLayer(midArrow);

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
        mainLayer.addLayer(tipArrow);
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
        const role = nodeRoles.get(site['Site ID']) || (site['Is Parent'] ? 'ancestor' : 'descendant');

        if (role === 'focused') {
            const coordKey = `${site.Latitude.toFixed(5)},${site.Longitude.toFixed(5)}`;
            if (renderedFocusedCoords.has(coordKey)) return; // already drawn
            renderedFocusedCoords.add(coordKey);

            const sitesHere = focusedByCoord.get(coordKey);
            const marker = sitesHere.length > 1
                ? createGroupedFocusMarker(sitesHere)
                : createFocusMarker(site, 'focused');

            focusedMarker = marker;
            mainLayer.addLayer(marker);
        } else {
            const marker = createFocusMarker(site, role);
            mainLayer.addLayer(marker);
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

// Ensure clear buttons work
document.getElementById('clear-filters').addEventListener('click', () => {
    document.getElementById('site-input').value = '';
    document.getElementById('name-input').value = '';
    // Hide focus legend items
    document.getElementById('legend-focused').style.display = 'none';
    document.getElementById('legend-ancestor').style.display = 'none';
    document.getElementById('legend-descendant').style.display = 'none';
    renderDefaultView();
});

document.getElementById('btn-search-site').addEventListener('click', () => {
    const val = document.getElementById('site-input').value.trim();
    if (!val) { alert('Por favor ingresa un Site ID!'); return; }
    document.getElementById('name-input').value = '';
    handleSiteFilter(val);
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

// Search by site name (partial, case-insensitive)
function handleNameFilter(query) {
    const q = query.toLowerCase().trim();
    const matches = siteData.filter(site => {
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
    mainLayer.clearLayers();
    const bounds = L.latLngBounds();

    matches.forEach(site => {
        const marker = createFocusMarker(site, 'descendant');
        // Clicking a result opens the full tree for that site
        marker.on('click', () => {
            document.getElementById('site-input').value = site['Site ID'];
            handleSiteFilter(site['Site ID']);
        });
        mainLayer.addLayer(marker);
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

toggleBtn.addEventListener('click', () => {
    panel.classList.remove('panel-hidden');
});

closeBtn.addEventListener('click', () => {
    panel.classList.add('panel-hidden');
});

// --- Status Map Logic ---

let currentMode = 'topology'; // 'topology' or 'status'

function renderStatusView() {
    mainLayer.clearLayers();

    const showOperativa = document.getElementById('chk-operativa').checked;
    const showApagado = document.getElementById('chk-apagado').checked;
    const showOtros = document.getElementById('chk-otros').checked;

    // Draw all points based on statusData
    if (typeof statusData !== 'undefined') {
        statusData.forEach(site => {
            const status = site.Status;

            let color = '#94a3b8'; // Grey (Otros)
            let isOperativa = false;
            let isApagado = false;
            let isOtros = false;

            if (status.toLowerCase() === 'operativa') {
                color = '#22c55e'; // Green
                isOperativa = true;
            } else if (status.toLowerCase() === 'apagado') {
                color = '#ef4444'; // Red
                isApagado = true;
            } else {
                isOtros = true;
            }

            // Filter logic
            if (isOperativa && !showOperativa) return;
            if (isApagado && !showApagado) return;
            if (isOtros && !showOtros) return;

            // Instantiate our custom TextMarker
            const marker = new TextMarker([site.Latitude, site.Longitude], {
                radius: 4,
                color: '#FFFFFF',
                weight: 1,
                fillColor: color,
                fillOpacity: 1,
                textLabel: site['Site ID']
            });

            // Add simple tooltip for hover (status mode)
            marker.bindTooltip(`
                <div style="font-family: Inter;">
                    <strong>${site['Site ID']}</strong><br/>
                    ${site['Site Name'] || ''}<br/>
                    <span style="color:${color}; font-weight:bold;">Estado: ${status}</span><br/>
                    Tipo: ${site.Type}
                </div>
            `, {
                direction: 'top',
                offset: [0, -5],
                className: 'permanent-label'
            });

            mainLayer.addLayer(marker);
        });
    } else {
        console.warn("statusData is not defined.");
    }

    map.setView([4.570868, -74.297333], 6);
}

// Tab Switching Logic
const tabTopology = document.getElementById('tab-topology');
const tabStatus = document.getElementById('tab-status');
const tabGeo = document.getElementById('tab-geo');
const topControls = document.getElementById('topology-controls');
const statusControls = document.getElementById('status-controls');
const geoControls = document.getElementById('geo-controls');

tabTopology.addEventListener('click', () => {
    currentMode = 'topology';
    tabTopology.classList.add('active');
    tabStatus.classList.remove('active');
    tabGeo.classList.remove('active');
    topControls.style.display = 'block';
    statusControls.style.display = 'none';
    geoControls.style.display = 'none';
    renderDefaultView();
});

tabStatus.addEventListener('click', () => {
    currentMode = 'status';
    tabStatus.classList.add('active');
    tabTopology.classList.remove('active');
    tabGeo.classList.remove('active');
    statusControls.style.display = 'block';
    topControls.style.display = 'none';
    geoControls.style.display = 'none';
    renderStatusView();
});

tabGeo.addEventListener('click', () => {
    currentMode = 'geo';
    tabGeo.classList.add('active');
    tabTopology.classList.remove('active');
    tabStatus.classList.remove('active');
    geoControls.style.display = 'block';
    topControls.style.display = 'none';
    statusControls.style.display = 'none';
    mainLayer.clearLayers();
    map.setView([4.570868, -74.297333], 6);
});

// Checkbox Logic
document.getElementById('chk-operativa').addEventListener('change', () => { if (currentMode === 'status') renderStatusView(); });
document.getElementById('chk-apagado').addEventListener('change', () => { if (currentMode === 'status') renderStatusView(); });
document.getElementById('chk-otros').addEventListener('change', () => { if (currentMode === 'status') renderStatusView(); });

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
            groups.set(key, {
                name: site['Site Name'] || site['Site ID'] || 'Sin nombre',
                ids: [],
                lat,
                lon,
                status: site.Status || '',
                type: site.Type || ''
            });
        }
        const g = groups.get(key);
        const id = site['Site ID'];
        if (id && !g.ids.includes(id)) g.ids.push(id);
    });
    return Array.from(groups.values());
}

// Render geo view: user pin + radius circle + grouped site markers
function renderGeoView(userLat, userLon, radiusKm) {
    mainLayer.clearLayers();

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
    mainLayer.addLayer(userMarker);

    // ── Radius circle ──
    L.circle([userLat, userLon], {
        radius: radiusKm * 1000,
        color: '#8b5cf6',
        weight: 1.5,
        opacity: 0.5,
        fillColor: '#8b5cf6',
        fillOpacity: 0.06,
        interactive: false
    }).addTo(mainLayer);

    // ── Choose data source (statusData has Site Name; fallback to siteData) ──
    const sourceData = (typeof statusData !== 'undefined' && statusData.length > 0)
        ? statusData
        : siteData;

    // ── Filter by radius ──
    const nearby = sourceData.filter(site =>
        site.Latitude != null && site.Longitude != null &&
        haversineKm(userLat, userLon, site.Latitude, site.Longitude) <= radiusKm
    );

    // ── Group by location ──
    const groups = buildGeoGroups(nearby);

    // ── Render one marker per unique location ──
    groups.forEach(group => {
        const hasMultiple = group.ids.length > 1;
        const marker = L.circleMarker([group.lat, group.lon], {
            radius: hasMultiple ? 9 : 7,
            fillColor: '#06b6d4',
            color: '#fff',
            weight: 2,
            fillOpacity: 1
        });

        const idsHtml = group.ids.length > 0
            ? group.ids.join(', ')
            : 'N/A';

        const statusLine = group.status
            ? `<br/><span style="color:#64748b;"><b>Estado:</b> ${group.status}</span>`
            : '';
        const typeLine = group.type
            ? `<br/><span style="color:#64748b;"><b>Tipo:</b> ${group.type}</span>`
            : '';

        marker.bindPopup(`
            <div style="font-family:Inter;min-width:200px;max-width:280px;">
                <p style="font-weight:800;font-size:14px;margin:0 0 6px 0;color:#0e7490;">${group.name}</p>
                <div style="background:#f0fdf4;border-radius:8px;padding:8px 10px;margin-bottom:6px;">
                    <b style="font-size:12px;color:#065f46;">IDs (${group.ids.length}):</b><br/>
                    <span style="font-size:12px;color:#1e293b;word-break:break-all;">${idsHtml}</span>
                </div>
                ${statusLine}${typeLine}
                <hr style="border:none;border-top:1px solid #e2e8f0;margin:8px 0;"/>
                <small style="color:#94a3b8;">📍 ${group.lat.toFixed(5)}, ${group.lon.toFixed(5)}</small>
            </div>
        `, { maxWidth: 300 });

        mainLayer.addLayer(marker);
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

