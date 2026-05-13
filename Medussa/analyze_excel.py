import pandas as pd
import json

file_path = 'c:\\Users\\mwx1480408\\Desktop\\Medina\\cmdb_site_export_20260324063843.xlsx'

try:
    df = pd.read_excel(file_path)
    info = {
        "columns": df.columns.tolist(),
        "total_rows": len(df),
        "null_longitude": int(df['Longitude'].isnull().sum()) if 'Longitude' in df.columns else None,
        "null_latitude": int(df['Latitude'].isnull().sum()) if 'Latitude' in df.columns else None,
        "null_parent": int(df['Parent Site'].isnull().sum()) if 'Parent Site' in df.columns else None,
        "sample": df.head(3).fillna("").to_dict('records')
    }
    with open('c:\\Users\\mwx1480408\\Desktop\\Medina\\excel_info.json', 'w', encoding='utf-8') as f:
        json.dump(info, f, indent=4)
except Exception as e:
    with open('c:\\Users\\mwx1480408\\Desktop\\Medina\\excel_info.json', 'w', encoding='utf-8') as f:
        json.dump({"error": str(e)}, f)
