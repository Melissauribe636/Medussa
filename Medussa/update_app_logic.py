import re

with open('app.js', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Add window.globalFilteredIds at the top
if 'window.globalFilteredIds' not in content:
    content = content.replace(
        "const parentToChildren = new Map(); // parentId -> [childSiteObject1, ...]",
        "const parentToChildren = new Map(); // parentId -> [childSiteObject1, ...]\nwindow.globalFilteredIds = null;"
    )

# 2. In handleSiteFilter, set globalFilteredIds
content = content.replace(
    "renderFocusView(nodesMap, lines, nodeRoles);",
    "window.globalFilteredIds = new Set(nodesMap.keys());\n    renderFocusView(nodesMap, lines, nodeRoles);"
)

# 3. In handleNameFilter, set globalFilteredIds for multiple matches
content = content.replace(
    "topologyLayer.clearLayers();\n    const bounds = L.latLngBounds();",
    "topologyLayer.clearLayers();\n    const bounds = L.latLngBounds();\n    window.globalFilteredIds = new Set(matches.map(s => s['Site ID']));"
)

# 4. In clear-filters, clear globalFilteredIds
content = content.replace(
    "document.getElementById('name-input').value = '';\n    // Hide focus legend items",
    "document.getElementById('name-input').value = '';\n    window.globalFilteredIds = null;\n    // Hide focus legend items"
)

# 5. In renderStatusView, use globalFilteredIds instead of searchVal
# Remove:
# const searchInput = document.getElementById('site-input');
# const searchVal = searchInput ? searchInput.value.toLowerCase().trim() : '';
# And:
# if (searchVal && !site['Site ID'].toLowerCase().includes(searchVal)) { return; }
content = re.sub(
    r"const searchInput = document.getElementById\('site-input'\);\s*const searchVal = searchInput \? searchInput.value.toLowerCase\(\).trim\(\) : '';",
    "",
    content
)

content = re.sub(
    r"if \(searchVal && !site\['Site ID'\].toLowerCase\(\).includes\(searchVal\)\) \{\s*return;\s*\}",
    "if (window.globalFilteredIds && !window.globalFilteredIds.has(site['Site ID'])) return;",
    content
)

# 6. Also update renderGeoView to respect globalFilteredIds
content = re.sub(
    r"const hasCoords = site\.Latitude && site\.Longitude",
    "if (window.globalFilteredIds && !window.globalFilteredIds.has(site['Site ID'])) return;\n        const hasCoords = site.Latitude && site.Longitude",
    content
)


with open('app.js', 'w', encoding='utf-8') as f:
    f.write(content)

print("Updated app.js successfully to sync global search logic")
