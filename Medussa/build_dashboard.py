import pandas as pd
import json
import numpy as np
import os

excel_path = 'site_noc.xlsx'
output_path = 'data.js'

def main():
    print(f"Loading Excel file: {excel_path}...")
    # Load specific columns to save memory and time
    try:
        df = pd.read_excel(excel_path, usecols=['Site ID', 'Parent Site', 'Latitude', 'Longitude', 'Transport Type'])
    except Exception as e:
        print(f"Error reading {excel_path}: {e}")
        return

    # Ensure mandatory columns exist
    mandatory = ['Site ID', 'Longitude', 'Latitude']
    for col in mandatory:
        if col not in df.columns:
            raise Exception(f"Missing mandatory column: {col}")
    
    # Filter out rows with missing coordinates
    initial_len = len(df)
    df['Latitude'] = pd.to_numeric(df['Latitude'], errors='coerce')
    df['Longitude'] = pd.to_numeric(df['Longitude'], errors='coerce')
    df = df.dropna(subset=['Longitude', 'Latitude'])
    print(f"Dropped {initial_len - len(df)} rows due to missing or invalid coordinates.")
    
    # Clean strings
    df['Site ID'] = df['Site ID'].astype(str).str.strip()
    df['Parent Site'] = df['Parent Site'].fillna('').astype(str).str.strip()
    df['Transport Type'] = df['Transport Type'].fillna('Unknown').astype(str).str.strip()
    # Replace empty strings in parent site with None
    df.loc[df['Parent Site'] == '', 'Parent Site'] = None
    df.loc[df['Parent Site'] == 'nan', 'Parent Site'] = None
    
    # Make 'Site ID' the primary key (drop duplicates)
    before_dedup = len(df)
    df = df.drop_duplicates(subset=['Site ID'], keep='first')
    print(f"Dropped {before_dedup - len(df)} duplicate rows based on Site ID as primary key.")
    
    # Identify which nodes are parents
    parent_sites = set(df[df['Parent Site'].notna()]['Parent Site'].unique())
    # A site is a parent if its ID is in the set of parent_sites
    df['Is Parent'] = df['Site ID'].isin(parent_sites)

    # Convert dataframe to a list of dicts
    records = df.to_dict('records')
    
    # Replace NaN with None to avoid JSON errors
    # Actually we already handled Parent Site. Wait, we should clean up any nan.
    import math
    for record in records:
        for k, v in record.items():
            if isinstance(v, float) and math.isnan(v):
                record[k] = None
    
    # Write to a javascript file as a constant variable
    json_data = json.dumps(records)
    js_content = f"const siteData = {json_data};"
    
    with open(output_path, 'w', encoding='utf-8') as f:
        f.write(js_content)
        
    print(f"Successfully generated {output_path} with {len(records)} records.")

if __name__ == '__main__':
    main()
