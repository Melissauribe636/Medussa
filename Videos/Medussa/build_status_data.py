import pandas as pd
import json
import math
import os

excel_path = 'cmdb_site_export_20260324063843.xlsx'
output_path = 'status_data.js'

def main():
    print(f"Loading Excel file: {excel_path}...")
    try:
        df = pd.read_excel(excel_path, usecols=['Site ID*', 'Site Name*', 'Latitude', 'Longitude', 'Site Stage Label', 'Site Type Label'])
    except Exception as e:
        print(f"Error reading {excel_path}: {e}")
        return

    # Ensure mandatory columns exist
    mandatory = ['Site ID*', 'Longitude', 'Latitude']
    for col in mandatory:
        if col not in df.columns:
            print(f"Missing mandatory column: {col}")
            return
    
    # Filter out missing coordinates
    df['Latitude'] = pd.to_numeric(df['Latitude'], errors='coerce')
    df['Longitude'] = pd.to_numeric(df['Longitude'], errors='coerce')
    df = df.dropna(subset=['Longitude', 'Latitude'])
    
    # Clean strings
    df['Site ID'] = df['Site ID*'].astype(str).str.strip()
    df['Site Name'] = df['Site Name*'].fillna('').astype(str).str.strip()
    df['Status'] = df['Site Stage Label'].fillna('Unknown').astype(str).str.strip()
    df['Type'] = df['Site Type Label'].fillna('Unknown').astype(str).str.strip()
    
    # Drop duplicates
    df = df.drop_duplicates(subset=['Site ID'], keep='first')
    
    # Keep only what we need
    records = df[['Site ID', 'Site Name', 'Latitude', 'Longitude', 'Status', 'Type']].to_dict('records')
    
    # Clean NaNs
    for record in records:
        for k, v in record.items():
            if isinstance(v, float) and math.isnan(v):
                record[k] = None
                
    json_data = json.dumps(records)
    js_content = f"const statusData = {json_data};"
    
    with open(output_path, 'w', encoding='utf-8') as f:
        f.write(js_content)
        
    print(f"Successfully generated {output_path} with {len(records)} records.")

if __name__ == '__main__':
    main()
