import re

with open('app.js', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Replace mainLayer initialization
content = content.replace(
    "const mainLayer = L.layerGroup().addTo(map);",
    "const topologyLayer = L.layerGroup().addTo(map);\nconst statusLayer = L.layerGroup();\nconst geoLayer = L.layerGroup();"
)

# 2. Replace mainLayer references in Topology functions
topology_funcs = ["renderDefaultView()", "function renderDefaultView()", "function handleNameFilter(query)", "function renderFocusView("]

# We'll just replace 'mainLayer' with 'topologyLayer' globally, then fix the ones in renderStatusView and renderGeoView
content = content.replace("mainLayer.", "topologyLayer.")

# 3. Fix statusLayer in renderStatusView
# Find renderStatusView function body and replace topologyLayer with statusLayer
def replace_in_func(content, func_name, new_layer_name):
    # This is a bit tricky, let's just do targeted string replaces inside the functions
    pass

# Actually, it's easier to just do string replacements on the specific lines:
# In renderStatusView:
content = content.replace("topologyLayer.clearLayers();\n\n    const showTotal = document.getElementById('chk-total').checked;", "statusLayer.clearLayers();\n\n    const showTotal = document.getElementById('chk-total').checked;")
content = content.replace("topologyLayer.addLayer(marker);\n            bounds.extend([site.Latitude, site.Longitude]);\n            hasMatches = true;", "statusLayer.addLayer(marker);\n            bounds.extend([site.Latitude, site.Longitude]);\n            hasMatches = true;")

# In renderGeoView:
content = content.replace("topologyLayer.clearLayers();\n\n\n    // ── User location marker (purple pulsing) ──", "geoLayer.clearLayers();\n\n\n    // ── User location marker (purple pulsing) ──")
content = content.replace("}).addTo(topologyLayer);", "}).addTo(geoLayer);")
content = content.replace("topologyLayer.addLayer(userMarker);", "geoLayer.addLayer(userMarker);")
content = content.replace("topologyLayer.addLayer(marker);\n\n    });", "geoLayer.addLayer(marker);\n\n    });")

# In Tab Geo listener (we will just remove the tab listeners entirely anyway)

# 4. Replace Tab Switching Logic
tab_logic_start = content.find("// Tab Switching Logic")
geo_tab_end = content.find("// Checkbox Logic")

if tab_logic_start != -1 and geo_tab_end != -1:
    new_logic = """// Layer Toggles Logic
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

"""
    content = content[:tab_logic_start] + new_logic + content[geo_tab_end:]

# 5. Remove currentMode references
content = content.replace("let currentMode = 'topology'; // 'topology' or 'status'", "")
content = content.replace("if (currentMode === 'status') renderStatusView();", "renderStatusView();")

# 6. TabGeo clear logic removal
# Wait, we replaced the whole block up to "// Checkbox Logic" so it's already gone.

with open('app.js', 'w', encoding='utf-8') as f:
    f.write(content)

print("Updated app.js successfully")
