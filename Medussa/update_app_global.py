import re

with open('app.js', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Update status search input reference in renderStatusView
content = content.replace(
    "const searchInput = document.getElementById('status-site-input');",
    "const searchInput = document.getElementById('site-input');"
)

# 2. Update btn-search-site to also trigger renderStatusView if status layer is active
site_search_btn_str = """document.getElementById('btn-search-site').addEventListener('click', () => {
    const val = document.getElementById('site-input').value.trim();
    if (!val) { alert('Por favor ingresa un Site ID!'); return; }
    document.getElementById('name-input').value = '';
    handleSiteFilter(val);
});"""
site_search_btn_new = """document.getElementById('btn-search-site').addEventListener('click', () => {
    const val = document.getElementById('site-input').value.trim();
    if (!val) { alert('Por favor ingresa un Site ID!'); return; }
    document.getElementById('name-input').value = '';
    handleSiteFilter(val);
    if (document.getElementById('chk-layer-status').checked) renderStatusView();
});"""
content = content.replace(site_search_btn_str, site_search_btn_new)

# 3. Update clear-filters to clear status layer search too
clear_btn_str = """document.getElementById('clear-filters').addEventListener('click', () => {
    document.getElementById('site-input').value = '';
    document.getElementById('name-input').value = '';
    // Hide focus legend items
    document.getElementById('legend-focused').style.display = 'none';
    document.getElementById('legend-ancestor').style.display = 'none';
    document.getElementById('legend-descendant').style.display = 'none';
    renderDefaultView();
});"""
clear_btn_new = """document.getElementById('clear-filters').addEventListener('click', () => {
    document.getElementById('site-input').value = '';
    document.getElementById('name-input').value = '';
    // Hide focus legend items
    document.getElementById('legend-focused').style.display = 'none';
    document.getElementById('legend-ancestor').style.display = 'none';
    document.getElementById('legend-descendant').style.display = 'none';
    renderDefaultView();
    if (document.getElementById('chk-layer-status').checked) renderStatusView();
});"""
content = content.replace(clear_btn_str, clear_btn_new)

# 4. Remove the old status search logic from app.js entirely to avoid null errors
status_search_logic = """// Status Search Logic
const btnStatusSearch = document.getElementById('btn-status-search');
if (btnStatusSearch) {
    btnStatusSearch.addEventListener('click', () => { renderStatusView(); });
    document.getElementById('status-site-input').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') btnStatusSearch.click();
    });
    document.getElementById('btn-status-clear').addEventListener('click', () => {
        document.getElementById('status-site-input').value = '';
        renderStatusView();
    });
}"""
content = content.replace(status_search_logic, "")

with open('app.js', 'w', encoding='utf-8') as f:
    f.write(content)

print("Updated app.js successfully for global search")
